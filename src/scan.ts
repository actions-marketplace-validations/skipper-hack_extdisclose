import { existsSync, readFileSync } from 'node:fs';
import { posix, resolve } from 'node:path';
import picomatch from 'picomatch';
import pkg from '../package.json' with { type: 'json' };
import {
  CATEGORIES,
  CERTIFICATIONS,
  downgrade,
  findCategory,
  maxConfidence,
  type Category,
  type Confidence,
  type Finding,
} from './categories.js';
import { scanCode, scanHtml, type CodeScanResult } from './code.js';
import { loadExtension } from './load.js';
import { manifestFindings, parseManifest, type ManifestInfo } from './manifest.js';
import { SDKS } from './rules/sdks.js';

export interface Override {
  /** Matched against a finding's id or detail (substring). */
  match: string;
  categories?: string[];
  offDevice?: boolean;
  ignore?: boolean;
  reason?: string;
}

export interface Config {
  ignore?: string[];
  overrides?: Override[];
  /** Your current dashboard answers: category names, or [] / "none" for "I do not collect any user data". */
  declared?: string[] | 'none';
}

export interface ScanOptions {
  ignore?: string[];
  deep?: boolean;
  config?: Config;
}

export type CategoryStatus = 'tick' | 'review' | 'none';

export interface CategoryResult {
  category: Category;
  status: CategoryStatus;
  confidence: Confidence | null;
  findings: string[];
}

export interface DomainResult {
  domain: string;
  vendor: string | null;
  findings: string[];
}

export interface ScanResult {
  schemaVersion: 1;
  tool: { name: string; version: string };
  generatedAt: string;
  input: string;
  manifest: ManifestInfo;
  summary: {
    filesTotal: number;
    filesScanned: number;
    findings: number;
    tick: Category[];
    review: Category[];
    /** Off-device findings with no category yet: decide what they send. */
    uncategorizedOffDevice: number;
    noDataSuggested: boolean;
  };
  categories: CategoryResult[];
  findings: Finding[];
  domains: DomainResult[];
  remoteCode: CodeScanResult['remoteCode'];
  certifications: readonly string[];
  skipped: { file: string; reason: string }[];
  drift: { declared: Category[]; undeclared: Category[]; unused: Category[] } | null;
}

const CODE_EXT = /\.(m|c)?[jt]sx?$/;
const DEFAULT_IGNORE = [
  '**/*.test.*',
  '**/*.spec.*',
  '**/__tests__/**',
  '**/test/**',
  '**/tests/**',
  '**/*.d.ts',
  '**/*.map',
  // Build tooling that never ships in the extension.
  '**/*.config.{js,mjs,cjs,ts,mts,cts}',
  '**/{make,gulpfile,Gruntfile,Jakefile}.{js,mjs,cjs,ts}',
];
const MAX_SIZE = 2 * 1024 * 1024;

export function loadConfig(path: string): Config {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (e) {
    throw new Error(`Cannot read config ${path}: ${(e as Error).message}`, { cause: e });
  }
}

/** Config next to the extension, if present. */
export function findConfig(input: string): string | undefined {
  const p = resolve(input, 'extdisclose.config.json');
  return existsSync(p) ? p : undefined;
}

export function scan(input: string, opts: ScanOptions = {}): ScanResult {
  const config = opts.config ?? {};
  const ext = loadExtension(input);
  const { info, text } = parseManifest(ext);
  const isIgnored = picomatch([...DEFAULT_IGNORE, ...(config.ignore ?? []), ...(opts.ignore ?? [])], {
    dot: true,
  });

  const csFiles = new Set(info.contentScripts.flatMap((c) => c.js.map((j) => posix.normalize(ext.root + j))));
  // "inject/index.js" → "inject/index", so src/inject/index.ts matches but src/ui/index.ts does not.
  const csStems = info.contentScripts.flatMap((c) =>
    c.js.map((j) => posix.normalize(j).replace(/\.[^./]+$/, '')),
  );
  // shortcut: in source repos the manifest names built files, so match on file stem or a "content" path; a bundler-aware map would be exact.
  const isContentScript = (f: string) =>
    csFiles.has(f) ||
    csStems.some((s) => ('/' + f.replace(/\.[^./]+$/, '')).endsWith('/' + s)) ||
    /content[-_]?scripts?|(^|\/)content(\/|\.)/i.test(f);

  const findings: Finding[] = manifestFindings(info, text);
  const remoteCode: CodeScanResult['remoteCode'] = [];
  const skipped: ScanResult['skipped'] = [];
  let scanned = 0;

  for (const f of ext.files) {
    const isHtml = /\.html?$/i.test(f.path);
    if (!CODE_EXT.test(f.path) && !isHtml) continue;
    if (isIgnored(f.path)) continue;
    let src: string;
    try {
      src = f.read();
    } catch (e) {
      skipped.push({ file: f.path, reason: (e as Error).message });
      continue;
    }
    if (!opts.deep && f.size > MAX_SIZE && src.length / (src.split('\n').length || 1) > 500) {
      skipped.push({ file: f.path, reason: 'minified and over 2 MB (use --deep)' });
      continue;
    }
    try {
      const r = isHtml
        ? scanHtml(src, f.path)
        : scanCode(src, { file: f.path, contentScript: isContentScript(f.path) });
      findings.push(...r.findings);
      remoteCode.push(...r.remoteCode);
      scanned++;
    } catch (e) {
      skipped.push({ file: f.path, reason: (e as Error).message });
    }
  }

  link(findings);
  applyOverrides(findings, config.overrides ?? []);
  const kept = findings.filter((f) => !(f as Finding & { ignored?: boolean }).ignored);

  const categories: CategoryResult[] = CATEGORIES.map((category) => {
    const hits = kept.filter((f) => f.offDevice && f.categories.includes(category));
    const confidence = hits.reduce<Confidence | null>(
      (c, f) => (c ? maxConfidence(c, f.confidence) : f.confidence),
      null,
    );
    const status: CategoryStatus = !confidence ? 'none' : confidence === 'low' ? 'review' : 'tick';
    return { category, status, confidence, findings: hits.map((f) => f.id) };
  });

  const domainMap = new Map<string, string[]>();
  for (const f of kept)
    if (f.offDevice && f.domain) domainMap.set(f.domain, [...(domainMap.get(f.domain) ?? []), f.id]);
  const domains: DomainResult[] = [...domainMap].map(([domain, ids]) => ({
    domain,
    vendor: SDKS.find((s) => s.domains.some((d) => domain === d || domain.endsWith('.' + d)))?.vendor ?? null,
    findings: ids,
  }));

  const tick = categories.filter((c) => c.status === 'tick').map((c) => c.category);
  const review = categories.filter((c) => c.status === 'review').map((c) => c.category);
  const uncategorizedOffDevice = kept.filter((f) => f.offDevice && f.categories.length === 0).length;

  return {
    schemaVersion: 1,
    tool: { name: 'extdisclose', version: pkg.version },
    generatedAt: new Date().toISOString(),
    input,
    manifest: info,
    summary: {
      filesTotal: ext.files.length,
      filesScanned: scanned,
      findings: kept.length,
      tick,
      review,
      uncategorizedOffDevice,
      noDataSuggested: tick.length === 0 && review.length === 0 && uncategorizedOffDevice === 0,
    },
    categories,
    findings: kept,
    domains,
    remoteCode,
    certifications: CERTIFICATIONS,
    skipped,
    drift: config.declared === undefined ? null : drift(config.declared, tick, review),
  };
}

/**
 * Decide offDevice for reads. Data that never leaves the device is not collection.
 * - A file that both reads sensitive data and has a network/SDK sink: linked, high confidence.
 * - Sinks exist elsewhere in the extension: the data may still be forwarded (messaging), so one step lower.
 * - No sinks at all: on-device only, low.
 */
function link(findings: Finding[]) {
  const isSink = (f: Finding) => f.offDevice && (f.kind === 'network' || f.kind === 'sdk');
  const isRead = (f: Finding) => !f.offDevice && f.categories.length > 0 && f.kind !== 'network';
  const known = (f: Finding) => !!f.domain && f.domain !== '(dynamic)';
  // Known remote hosts are strong evidence; runtime-built URLs and storage.sync are weak.
  const strongSinks = findings.some((f) => isSink(f) && known(f));
  const hasSinks = strongSinks || findings.some((f) => f.offDevice && (isSink(f) || f.kind === 'storage'));

  const byFile = new Map<string, Finding[]>();
  for (const f of findings) byFile.set(f.file, [...(byFile.get(f.file) ?? []), f]);
  const linked = new Set<Finding>();

  for (const [, list] of byFile) {
    const sinks = list.filter(isSink);
    const reads = list.filter((f) => isRead(f) && f.kind !== 'permission');
    if (!sinks.length || !reads.length) continue;
    const readCats = [...new Set(reads.flatMap((r) => r.categories))];
    const dests = [...new Set(sinks.map((s) => s.domain ?? '(dynamic)'))].join(', ');
    const level: Confidence = sinks.some(known) ? 'high' : 'medium';
    for (const s of sinks.filter((x) => !x.detail.endsWith('(may include)'))) {
      s.categories = [...new Set([...s.categories, ...readCats])];
      s.confidence = maxConfidence(s.confidence, level);
      s.explanation += ` This file also reads ${readCats.join(', ')}, which may be sent here.`;
    }
    for (const r of reads) {
      r.offDevice = true;
      r.confidence = level;
      r.explanation += ` The same file sends data to ${dests}.`;
      linked.add(r);
    }
  }

  // Page text read anywhere + an AI endpoint: the usual "summarize this page" flow goes through messaging.
  const readsPageText = findings.some(
    (f) => f.kind !== 'permission' && isRead(f) && f.categories.includes('Website content'),
  );
  for (const f of findings)
    if (
      readsPageText &&
      f.kind === 'sdk' &&
      SDKS.some((s) => s.kind === 'ai' && f.detail.startsWith(s.name))
    ) {
      f.confidence = 'high';
      f.explanation +=
        ' The extension also reads page text, so page content likely goes to this AI provider.';
    }

  for (const f of findings) {
    if (linked.has(f) || !isRead(f)) continue;
    if (hasSinks) {
      f.offDevice = true;
      f.confidence = strongSinks ? downgrade(f.confidence) : 'low';
      f.explanation += ' The extension sends data off the device elsewhere, so this may be forwarded. Check.';
    } else {
      f.confidence = 'low';
      f.explanation +=
        ' On-device only: nothing in the code sends it anywhere, so this is likely not collection.';
    }
  }
}

function applyOverrides(findings: Finding[], overrides: Override[]) {
  for (const o of overrides) {
    for (const f of findings) {
      if (!(f.id.includes(o.match) || f.detail.includes(o.match))) continue;
      if (o.ignore) (f as Finding & { ignored?: boolean }).ignored = true;
      if (o.categories)
        f.categories = o.categories.map((c) => findCategory(c)).filter((c): c is Category => !!c);
      if (o.offDevice !== undefined) f.offDevice = o.offDevice;
      f.explanation += ` [Override${o.reason ? `: ${o.reason}` : ''}]`;
    }
  }
}

function drift(declaredRaw: string[] | 'none', tick: Category[], review: Category[]) {
  const declared =
    declaredRaw === 'none' ? [] : declaredRaw.map((c) => findCategory(c)).filter((c): c is Category => !!c);
  return {
    declared,
    undeclared: tick.filter((c) => !declared.includes(c)),
    unused: declared.filter((c) => !tick.includes(c) && !review.includes(c)),
  };
}
