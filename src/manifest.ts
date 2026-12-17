import type { Finding } from './categories.js';
import { BROAD_HOSTS, PERMISSIONS } from './rules/permissions.js';
import { stripJsonComments, type LoadedExtension } from './load.js';

export interface ManifestInfo {
  path: string;
  name: string;
  description: string;
  version: string;
  manifestVersion: number;
  permissions: string[];
  optionalPermissions: string[];
  hostPermissions: string[];
  contentScripts: { matches: string[]; js: string[] }[];
  background: unknown;
  externallyConnectable: unknown;
  webAccessibleResources: unknown;
  oauth2: unknown;
  hasKey: boolean;
}

const isHost = (p: string) => p === '<all_urls>' || p.includes('://');

export function lineOf(text: string, needle: string): number {
  const i = text.indexOf(needle);
  return i < 0 ? 1 : text.slice(0, i).split('\n').length;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export function parseManifest(ext: LoadedExtension): { info: ManifestInfo; text: string } {
  const path = ext.root + 'manifest.json';
  const text = ext.files.find((f) => f.path === path)!.read();
  const m: any = JSON.parse(stripJsonComments(text));
  const arr = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);
  const perms = arr(m.permissions);
  const optional = arr(m.optional_permissions);
  // MV2 puts host patterns in permissions; MV3 has host_permissions.
  const hosts = [...arr(m.host_permissions), ...perms.filter(isHost), ...arr(m.optional_host_permissions)];

  const msg = (s: unknown): string => {
    const str = typeof s === 'string' ? s : '';
    const key = /^__MSG_(\w+)__$/.exec(str)?.[1];
    if (!key || !m.default_locale) return str;
    const file = ext.files.find((f) => f.path === `${ext.root}_locales/${m.default_locale}/messages.json`);
    try {
      const messages = JSON.parse(stripJsonComments(file?.read() ?? '{}'));
      const hit = Object.entries(messages).find(([k]) => k.toLowerCase() === key.toLowerCase());
      return (hit?.[1] as any)?.message ?? str;
    } catch {
      return str;
    }
  };

  return {
    text,
    info: {
      path,
      name: msg(m.name) || 'This extension',
      description: msg(m.description),
      version: String(m.version ?? ''),
      manifestVersion: m.manifest_version,
      permissions: perms.filter((p) => !isHost(p)),
      optionalPermissions: optional,
      hostPermissions: [...new Set(hosts)],
      contentScripts: (Array.isArray(m.content_scripts) ? m.content_scripts : []).map((c: any) => ({
        matches: arr(c?.matches),
        js: arr(c?.js),
      })),
      background: m.background,
      externallyConnectable: m.externally_connectable,
      webAccessibleResources: m.web_accessible_resources,
      oauth2: m.oauth2,
      hasKey: typeof m.key === 'string',
    },
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/** Findings that come from the manifest alone. offDevice is decided later, once the code is scanned. */
export function manifestFindings(info: ManifestInfo, text: string): Finding[] {
  const out: Finding[] = [];
  const add = (key: string, detail: string, extra = '', optional = false) => {
    const rule = PERMISSIONS[key];
    if (!rule || rule.categories.length === 0) return;
    out.push({
      id: `permission:${detail}`,
      kind: 'permission',
      detail,
      file: info.path,
      line: lineOf(text, `"${detail.replace(/ \(.*\)$/, '')}"`),
      categories: [...rule.categories],
      confidence: optional && rule.confidence === 'high' ? 'medium' : rule.confidence,
      offDevice: false,
      explanation: rule.explanation + extra,
    });
  };
  for (const p of info.permissions) add(p, p);
  for (const p of info.optionalPermissions)
    add(p, `${p} (optional)`, ' Optional: only granted if the user agrees.', true);

  const broad = info.hostPermissions.filter((h) => BROAD_HOSTS.has(h) || /^(\*|https?):\/\/\*\//.test(h));
  if (broad.length) add('<all_urls>', broad[0], broad.length > 1 ? ` (${broad.join(', ')})` : '');

  const allSites = info.contentScripts.find((c) =>
    c.matches.some((h) => BROAD_HOSTS.has(h) || /^(\*|https?):\/\/\*\//.test(h)),
  );
  if (allSites) {
    out.push({
      id: 'permission:content_scripts',
      kind: 'permission',
      detail: `content_scripts on ${allSites.matches.join(', ')}`,
      file: info.path,
      line: lineOf(text, '"content_scripts"'),
      categories: ['Website content'],
      confidence: 'medium',
      offDevice: false,
      explanation: 'A content script runs on every site and can read page content.',
    });
  }
  if (info.oauth2) add('oauth2', 'oauth2');
  return out;
}
