import { parse } from '@babel/parser';
import _traverse, { type NodePath } from '@babel/traverse';
import type * as t from '@babel/types';
import type { Category, Confidence, Finding } from './categories.js';
import { PERMISSIONS } from './rules/permissions.js';
import { sdkByDomain, sdkByGlobal, sdkByModule, type SdkRule } from './rules/sdks.js';

// @babel/traverse ships CommonJS; its default export lands on .default under ESM.
const traverse = ((_traverse as unknown as { default?: typeof _traverse }).default ??
  _traverse) as typeof _traverse;

export interface CodeScanResult {
  findings: Finding[];
  /** Remote code signals (importScripts / script src from a remote URL, eval, new Function). */
  remoteCode: { file: string; line: number; detail: string }[];
}

const HTTP_METHODS = /^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)$/i;
const KEY_EVENTS = new Set(['keydown', 'keypress', 'keyup']);
const PAGE_TEXT_PROPS = new Set(['innerText', 'textContent', 'innerHTML', 'outerHTML']);
const INPUTISH = /input|field|password|passwd|pwd|email|textarea|form/i;
const PASSWORDISH = /pass(word)?|pwd/i;

/** "chrome.cookies.getAll" for a member chain, "" when the chain has a computed or call part. */
function chain(node: t.Node | null | undefined): string {
  if (!node) return '';
  if (node.type === 'Identifier') return node.name;
  if (node.type === 'ThisExpression') return 'this';
  if (node.type === 'MemberExpression' || node.type === 'OptionalMemberExpression') {
    const obj = chain(node.object);
    const prop = node.computed
      ? node.property.type === 'StringLiteral'
        ? node.property.value
        : ''
      : (node.property as t.Identifier).name;
    return obj && prop ? `${obj}.${prop}` : '';
  }
  return '';
}

/** Best-effort static URL: literals, template prefixes, "a" + b, and const identifiers in scope. */
function staticUrl(path: NodePath | undefined, depth = 0): string | undefined {
  if (!path?.node || depth > 3) return undefined;
  const n = path.node;
  // chrome.runtime.getURL(...) points at a packaged file.
  if (n.type === 'CallExpression' && /(^|\.)(runtime|extension)\.getURL$/.test(chain(n.callee)))
    return 'chrome-extension://';
  if (n.type === 'StringLiteral') return n.value;
  if (n.type === 'TemplateLiteral') {
    const head = n.quasis[0]?.value.cooked ?? '';
    // `${BASE}/path`: the host is in the first expression.
    return head === '' && n.expressions.length
      ? staticUrl((path.get('expressions') as NodePath[])[0], depth + 1)
      : head;
  }
  if (n.type === 'BinaryExpression' && n.operator === '+')
    return staticUrl(path.get('left') as NodePath, depth + 1);
  if (n.type === 'NewExpression' && chain(n.callee) === 'URL') {
    const args = path.get('arguments') as NodePath[];
    // new URL(path, base): the base carries the host.
    return staticUrl(args[1] ?? args[0], depth + 1) ?? staticUrl(args[0], depth + 1);
  }
  if (n.type === 'Identifier') {
    const binding = path.scope?.getBinding(n.name);
    const decl = binding?.path;
    if (binding?.constant && decl?.isVariableDeclarator())
      return staticUrl(decl.get('init') as NodePath, depth + 1);
  }
  return undefined;
}

/** Dev servers and loopback addresses: traffic stays on the machine. */
export const isLocalHost = (h: string) =>
  h === 'localhost' || h.endsWith('.localhost') || /^127\./.test(h) || h === '[::1]' || h === '0.0.0.0';

/** Hostname for absolute http(s)/ws(s) URLs; "" for relative or extension-internal URLs. */
export function hostOf(url: string): string {
  if (!/^(https?|wss?):\/\//i.test(url)) return '';
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return '';
  }
}

export interface FileContext {
  file: string;
  /** True for files the manifest injects into web pages. DOM reads only count there. */
  contentScript: boolean;
}

export function scanCode(source: string, ctx: FileContext): CodeScanResult {
  const findings: Finding[] = [];
  const remoteCode: CodeScanResult['remoteCode'] = [];
  const seen = new Set<string>();
  let readsTabUrl = false;
  const ts = /\.tsx?$/.test(ctx.file);

  let ast: t.File;
  try {
    ast = parse(source, {
      sourceType: 'unambiguous',
      errorRecovery: true,
      allowReturnOutsideFunction: true,
      allowAwaitOutsideFunction: true,
      allowImportExportEverywhere: true,
      plugins: ts ? ['typescript', ...(ctx.file.endsWith('x') ? (['jsx'] as const) : [])] : ['jsx'],
    });
  } catch (e) {
    throw new Error(`parse error: ${(e as Error).message}`, { cause: e });
  }

  const add = (
    kind: Finding['kind'],
    detail: string,
    node: t.Node,
    categories: Category[],
    confidence: Confidence,
    offDevice: boolean,
    explanation: string,
    domain?: string,
    dedupKey = `${kind}:${detail}`,
  ) => {
    const line = node.loc?.start.line ?? 1;
    const key = `${dedupKey}:${line}`;
    if (seen.has(key)) return;
    seen.add(key);
    findings.push({
      id: `${kind}:${detail}@${ctx.file}:${line}`,
      kind,
      detail,
      file: ctx.file,
      line,
      categories,
      confidence,
      offDevice,
      explanation,
      ...(domain !== undefined ? { domain } : {}),
    });
  };

  const sdk = (rule: SdkRule, how: string, node: t.Node, domain?: string) => {
    const d = domain ?? rule.domains[0];
    add(
      'sdk',
      `${rule.name} (${how})`,
      node,
      [...rule.categories],
      rule.confidence,
      true,
      rule.explanation,
      d,
      `sdk:${rule.id}`,
    );
    if (rule.maybe?.length)
      add(
        'sdk',
        `${rule.name} (may include)`,
        node,
        [...rule.maybe],
        'low',
        true,
        `${rule.name} can also send this, depending on how it is configured.`,
        d,
        `sdk:${rule.id}:maybe`,
      );
  };

  const network = (sink: string, node: t.Node, urlPath: NodePath | undefined) => {
    const url = staticUrl(urlPath);
    if (url !== undefined && !/^(https?|wss?):\/\//i.test(url) && !url.startsWith('//')) {
      // Relative or chrome-extension:// URL: loads the extension's own files.
      add(
        'network',
        `${sink} ${url || '(relative URL)'}`,
        node,
        [],
        'low',
        false,
        'Loads a file packaged with the extension; nothing leaves the device.',
      );
      return;
    }
    const host = url !== undefined ? hostOf(url.startsWith('//') ? 'https:' + url : url) : '';
    if (host && isLocalHost(host)) {
      add(
        'network',
        `${sink} → ${host}`,
        node,
        [],
        'low',
        false,
        'Talks to a server on this machine (usually a dev server); nothing leaves the device.',
      );
      return;
    }
    const rule = host ? sdkByDomain(host) : undefined;
    if (rule) return sdk(rule, `${sink} to ${host}`, node, host);
    add(
      'network',
      `${sink} → ${host || '(dynamic URL)'}`,
      node,
      [],
      host ? 'medium' : 'low',
      true,
      host
        ? `Sends a request to ${host}. Check what the request contains.`
        : 'Sends a request to a URL built at runtime. Check where it goes and what it contains.',
      host || '(dynamic)',
    );
  };

  const apiFinding = (name: string, node: t.Node) => {
    const [root, ns, method] = name.split('.');
    if (root !== 'chrome' && root !== 'browser') return;
    if (ns === 'storage') {
      if (method === 'sync')
        add(
          'storage',
          'chrome.storage.sync',
          node,
          [],
          'medium',
          true,
          'chrome.storage.sync copies stored data to the user’s Google account. If it holds user data, tick that category; if it only holds settings, mark it as not user data in the config.',
        );
      else if (method === 'local' || method === 'session')
        add('storage', `chrome.storage.${method}`, node, [], 'low', false, 'Stored on this device only.');
      return;
    }
    if (ns === 'identity' && method === 'getProfileUserInfo')
      return add(
        'api',
        name,
        node,
        ['Personally identifiable information'],
        'high',
        false,
        'Reads the signed-in Google account email and ID.',
      );
    if (
      ns === 'tabs' &&
      !['query', 'get', 'getCurrent', 'onUpdated', 'captureVisibleTab'].includes(method ?? '')
    )
      return;
    if (ns === 'tabs' && method === 'captureVisibleTab')
      return add(
        'api',
        name,
        node,
        ['Website content'],
        'high',
        false,
        'Takes a screenshot of the visible page.',
      );
    if (ns === 'scripting' && method !== 'executeScript') return;
    const rule = PERMISSIONS[ns ?? ''];
    if (!rule || rule.categories.length === 0) return;
    add(
      'api',
      `chrome.${ns}.${method ?? ''}`.replace(/\.$/, ''),
      node,
      [...rule.categories],
      rule.confidence,
      false,
      rule.explanation,
    );
  };

  const visitors: Parameters<typeof traverse>[1] = {
    ImportDeclaration(p) {
      const rule = sdkByModule(p.node.source.value);
      if (rule) sdk(rule, `import "${p.node.source.value}"`, p.node);
    },
    CallExpression(p) {
      const { node } = p;
      const callee = chain(node.callee);
      const args = p.get('arguments') as NodePath[];
      const last = callee.split('.').pop() ?? '';

      if (
        (callee === 'require' || node.callee.type === 'Import') &&
        node.arguments[0]?.type === 'StringLiteral'
      ) {
        const rule = sdkByModule(node.arguments[0].value);
        if (rule) sdk(rule, `import "${node.arguments[0].value}"`, node);
        return;
      }
      if (/^((window|self|globalThis)\.)?fetch$/.test(callee)) return network('fetch', node, args[0]);
      if (callee === 'navigator.sendBeacon') return network('sendBeacon', node, args[0]);
      if (
        last === 'open' &&
        node.arguments[0]?.type === 'StringLiteral' &&
        HTTP_METHODS.test(node.arguments[0].value)
      )
        return network('XMLHttpRequest', node, args[1]);
      if (callee === 'importScripts' || callee === 'self.importScripts') {
        for (const a of args) {
          const url = staticUrl(a);
          if (url && hostOf(url)) {
            remoteCode.push({
              file: ctx.file,
              line: node.loc?.start.line ?? 1,
              detail: `importScripts("${url}")`,
            });
            network('importScripts', node, a);
          }
        }
        return;
      }
      if (callee === 'eval' || callee === 'window.eval')
        remoteCode.push({ file: ctx.file, line: node.loc?.start.line ?? 1, detail: 'eval()' });
      if (/^navigator\.geolocation\.(getCurrentPosition|watchPosition)$/.test(callee))
        return add('api', callee, node, ['Location'], 'high', false, 'Reads the device location.');

      if (callee.startsWith('chrome.') || callee.startsWith('browser.')) return apiFinding(callee, node);

      const head = callee.split('.')[0];
      const g = head ? sdkByGlobal(head) : undefined;
      if (g && !p.scope?.hasBinding(head!)) sdk(g, `global ${head}`, node);

      if (ctx.contentScript && last === 'addEventListener' && node.arguments[0]?.type === 'StringLiteral') {
        const ev = node.arguments[0].value;
        if (KEY_EVENTS.has(ev))
          add(
            'dom',
            `${ev} listener`,
            node,
            ['User activity'],
            'high',
            false,
            'Possible keystroke capture: a content script listens to key presses on web pages.',
          );
        else if (ev === 'submit')
          add(
            'dom',
            'form submit listener',
            node,
            ['Website content', 'Personally identifiable information'],
            'medium',
            false,
            'Listens to form submissions on web pages, which can include names, emails or other entered data.',
          );
      }
      if (ctx.contentScript && /(^|\.)getSelection$/.test(callee))
        add(
          'dom',
          'getSelection()',
          node,
          ['Website content'],
          'medium',
          false,
          'Reads the text the user selected on the page.',
        );
    },
    NewExpression(p) {
      const callee = chain(p.node.callee);
      const args = p.get('arguments') as NodePath[];
      if (callee === 'WebSocket' || callee === 'EventSource') network(callee, p.node, args[0]);
      if (callee === 'Function')
        remoteCode.push({ file: ctx.file, line: p.node.loc?.start.line ?? 1, detail: 'new Function()' });
    },
    AssignmentExpression(p) {
      const left = p.node.left;
      if (left.type !== 'MemberExpression' || left.computed || left.property.type !== 'Identifier') return;
      const prop = left.property.name;
      if (prop === 'src') {
        const url = staticUrl(p.get('right') as NodePath);
        if (url && hostOf(url)) network('src', p.node, p.get('right') as NodePath);
      }
      if (ctx.contentScript && (prop === 'onkeydown' || prop === 'onkeypress' || prop === 'onkeyup'))
        add(
          'dom',
          `${prop} handler`,
          p.node,
          ['User activity'],
          'high',
          false,
          'Possible keystroke capture: a content script handles key presses on web pages.',
        );
    },
    MemberExpression(p) {
      if (p.parentPath.isAssignmentExpression({ left: p.node })) return; // writes are not reads
      const pn = p.node.property;
      if (!p.node.computed && pn.type === 'Identifier' && /^(url|pendingUrl|title)$/.test(pn.name))
        readsTabUrl = true;
      const name = chain(p.node);
      if (name === 'document.cookie')
        return add(
          'dom',
          'document.cookie',
          p.node,
          ['Authentication information'],
          ctx.contentScript ? 'high' : 'low',
          false,
          'Reads the page’s cookies, which often hold session tokens.',
        );
      if (!ctx.contentScript || p.node.computed || p.node.property.type !== 'Identifier') return;
      const prop = p.node.property.name;
      if (PAGE_TEXT_PROPS.has(prop) && /^document\b/.test(name))
        add(
          'dom',
          name,
          p.node,
          ['Website content'],
          'medium',
          false,
          'Reads the text or HTML of the web page.',
        );
      else if (prop === 'value') {
        const obj = p.node.object;
        const objName = obj.type === 'Identifier' ? obj.name : chain(obj);
        const fromQuery =
          obj.type === 'CallExpression' && /querySelector|getElementById/.test(chain(obj.callee));
        if (INPUTISH.test(objName) || fromQuery) {
          const pw =
            PASSWORDISH.test(objName) ||
            (fromQuery &&
              obj.type === 'CallExpression' &&
              obj.arguments[0]?.type === 'StringLiteral' &&
              PASSWORDISH.test(obj.arguments[0].value));
          add(
            'dom',
            `${objName || 'element'}.value`,
            p.node,
            pw ? ['Authentication information'] : ['Website content', 'Personally identifiable information'],
            pw ? 'high' : 'medium',
            false,
            pw
              ? 'Reads a password field on the page.'
              : 'Reads what the user typed into a form field on the page.',
          );
        }
      }
    },
    Identifier(p) {
      // Bare SDK globals used outside calls, e.g. `window.dataLayer = …; Sentry.init(...)` is caught above.
      if (!p.isReferencedIdentifier()) return;
      const g = sdkByGlobal(p.node.name);
      if (g && !p.scope?.hasBinding(p.node.name) && p.parentPath.isMemberExpression({ object: p.node }))
        sdk(g, `global ${p.node.name}`, p.node);
    },
    StringLiteral(p) {
      // Known SDK endpoints anywhere in the code (bundled SDKs, config objects).
      const v = p.node.value;
      if (v.length > 300 || !/[a-z0-9-]\.[a-z]{2,}/i.test(v)) return;
      const host = hostOf(v) || (/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(v) ? v.toLowerCase() : '');
      const rule = host ? sdkByDomain(host) : undefined;
      if (rule) sdk(rule, `endpoint ${host}`, p.node, host);
    },
  };
  try {
    traverse(ast, visitors);
  } catch {
    // Scope building throws on some recovered code (duplicate let/const). Retry without scope: no const-URL resolution.
    findings.length = 0;
    remoteCode.length = 0;
    seen.clear();
    traverse(ast, { ...visitors, noScope: true });
  }
  // tabs.query/get only expose history when the code reads tab.url / pendingUrl / title.
  if (!readsTabUrl)
    for (let i = findings.length - 1; i >= 0; i--)
      if (/^chrome\.tabs\.(query|get|getCurrent)$/.test(findings[i]!.detail)) findings.splice(i, 1);

  return { findings, remoteCode };
}

/** Remote <script src> in extension HTML pages. */
export function scanHtml(source: string, file: string): CodeScanResult {
  const findings: Finding[] = [];
  const remoteCode: CodeScanResult['remoteCode'] = [];
  for (const m of source.matchAll(/<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/gi)) {
    const host = hostOf(m[1]!.startsWith('//') ? 'https:' + m[1] : m[1]!);
    if (!host) continue;
    const line = source.slice(0, m.index).split('\n').length;
    remoteCode.push({ file, line, detail: `<script src="${m[1]}">` });
    const rule = sdkByDomain(host);
    findings.push({
      id: `network:script ${host}@${file}:${line}`,
      kind: rule ? 'sdk' : 'network',
      detail: rule ? `${rule.name} (script from ${host})` : `<script src> → ${host}`,
      file,
      line,
      categories: rule ? [...rule.categories] : [],
      confidence: rule ? rule.confidence : 'medium',
      offDevice: true,
      explanation: rule
        ? rule.explanation
        : `Loads a script from ${host}. Remote code is not allowed in Manifest V3.`,
      domain: host,
    });
  }
  return { findings, remoteCode };
}
