import { describe, expect, it } from 'vitest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { PERMISSIONS } from '../src/rules/permissions.js';
import { SDKS } from '../src/rules/sdks.js';
import { scanCode } from '../src/code.js';
import { scan } from '../src/scan.js';
import type { Category } from '../src/categories.js';

const ext = (manifest: object, files: Record<string, string> = {}) => {
  const dir = mkdtempSync(join(tmpdir(), 'xd-rule-'));
  writeFileSync(
    join(dir, 'manifest.json'),
    JSON.stringify({ manifest_version: 3, name: 'T', version: '1', ...manifest }),
  );
  for (const [f, s] of Object.entries(files)) writeFileSync(join(dir, f), s);
  return scan(dir);
};
const permFinding = (perm: string) => {
  const host = perm === '<all_urls>';
  const r = ext(
    perm === 'oauth2'
      ? { oauth2: { client_id: 'x' } }
      : host
        ? { host_permissions: [perm] }
        : { permissions: [perm] },
  );
  return r.findings.find((f) => f.kind === 'permission');
};

const WH = 'Web history',
  WC = 'Website content',
  AUTH = 'Authentication information',
  PII = 'Personally identifiable information';

describe('permission map matches the brief', () => {
  const brief: [string, Category[], string?][] = [
    ['history', [WH]],
    ['topSites', [WH]],
    ['sessions', [WH]],
    ['tabs', [WH, WC]],
    ['webNavigation', [WH, WC]],
    ['<all_urls>', [WH, WC]],
    ['cookies', [AUTH, PII]],
    ['identity', [AUTH, PII]],
    ['identity.email', [AUTH, PII]],
    ['oauth2', [AUTH, PII]],
    ['geolocation', ['Location']],
    ['clipboardRead', [WC], 'medium'],
    ['webRequest', [WH], 'medium'],
    ['declarativeNetRequest', [WH], 'medium'],
    ['declarativeNetRequestFeedback', [WH], 'medium'],
    ['declarativeNetRequestWithHostAccess', [WH], 'medium'],
    ['scripting', [WC], 'medium'],
  ];
  it.each(brief)('%s → %j', (perm, cats, conf) => {
    expect(PERMISSIONS[perm]!.categories.sort()).toEqual([...cats].sort());
    if (conf) expect(PERMISSIONS[perm]!.confidence).toBe(conf);
  });
  it('storage has no category on its own', () => expect(PERMISSIONS.storage!.categories).toEqual([]));
  it('management, downloads, bookmarks, debugger, capture, proxy, nativeMessaging are mapped with an explanation', () => {
    for (const p of [
      'management',
      'downloads',
      'bookmarks',
      'debugger',
      'desktopCapture',
      'tabCapture',
      'pageCapture',
      'proxy',
      'nativeMessaging',
    ]) {
      expect(PERMISSIONS[p]!.categories.length, p).toBeGreaterThan(0);
      expect(PERMISSIONS[p]!.explanation.length, p).toBeGreaterThan(10);
    }
  });
});

describe('every permission rule: match and non-match', () => {
  const mapped = Object.entries(PERMISSIONS).filter(([, r]) => r.categories.length);
  it.each(mapped)('%s produces a finding with its categories', (perm, rule) => {
    expect(permFinding(perm)?.categories).toEqual(rule.categories);
  });
  it.each(['alarms', 'contextMenus', 'notifications', 'storage', 'https://api.example.com/*'])(
    '%s produces no finding',
    (perm) => {
      expect(ext({ permissions: [perm] }).findings.filter((f) => f.kind === 'permission')).toEqual([]);
    },
  );
});

describe('every SDK rule: match and non-match', () => {
  const sdkHits = (src: string) =>
    scanCode(src, { file: 'x.js', contentScript: false }).findings.filter((f) => f.kind === 'sdk');
  for (const s of SDKS) {
    describe(s.name, () => {
      it.each(s.modules)('import %s', (m) => {
        const mod = m.endsWith('/') ? m + 'browser' : m;
        expect(sdkHits(`import x from '${mod}'`)[0]?.detail).toContain(s.name);
      });
      it.each(s.domains)('endpoint %s', (d) => {
        expect(sdkHits(`fetch('https://${d}/v1/x')`)[0]?.detail).toContain(s.name);
      });
      it.each(s.globals)('global %s', (g) => {
        expect(sdkHits(`${g}.init({})`)[0]?.detail).toContain(s.name);
      });
      it('lookalikes do not match', () => {
        expect(
          sdkHits(
            `fetch('https://not${s.domains[0]}/x'); import y from 'my-${s.modules[0]!.replace(/\/$/, '')}-fork'`,
          ),
        ).toEqual([]);
      });
    });
  }
});

describe('tabs.query/get count only when tab URLs or titles are read', () => {
  const run = (src: string) =>
    scanCode(src, { file: 'x.js', contentScript: false }).findings.map((f) => f.detail);
  it('reads tab.url', () =>
    expect(run(`const [t] = await chrome.tabs.query({}); t.url`)).toEqual(['chrome.tabs.query']));
  it('only uses tab.id', () =>
    expect(run(`const [t] = await chrome.tabs.query({}); chrome.tabs.remove(t.id)`)).toEqual([]));
});

describe('policy', () => {
  it('names runtime-built destinations as a placeholder, never "(dynamic)"', async () => {
    const { policyMd } = await import('../src/report/policy.js');
    const r = ext(
      { permissions: ['history'], background: { service_worker: 'bg.js' } },
      {
        'bg.js': `chrome.history.search({}, (h) => fetch(url, { body: JSON.stringify(h) }))`,
      },
    );
    const md = policyMd(r);
    expect(md).not.toContain('(dynamic)');
    expect(md).toContain('[Other servers your extension sends data to]');
  });
});
