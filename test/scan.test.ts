import { describe, expect, it } from 'vitest';
import { join } from 'node:path';
import { scan } from '../src/scan.js';

const fx = (name: string) => join(__dirname, 'fixtures', name);
const status = (r: ReturnType<typeof scan>, c: string) => r.categories.find((x) => x.category === c)?.status;

describe('fixtures', () => {
  it('no-data extension suggests the "no user data" box', () => {
    const r = scan(fx('no-data-extension'));
    expect(r.summary.noDataSuggested).toBe(true);
    expect(r.summary.tick).toEqual([]);
    expect(r.findings.every((f) => !f.offDevice)).toBe(true);
  });

  it('analytics extension ticks User activity and links tabs.query to GA', () => {
    const r = scan(fx('analytics-extension'));
    expect(r.summary.tick).toContain('User activity');
    expect(r.summary.tick).toContain('Web history');
    expect(r.domains.map((d) => d.domain)).toEqual(
      expect.arrayContaining(['www.google-analytics.com', 'eu.i.posthog.com']),
    );
    const tabs = r.findings.find((f) => f.detail === 'chrome.tabs.query')!;
    expect(tabs.confidence).toBe('high');
    expect(r.findings.some((f) => f.kind === 'storage' && f.offDevice)).toBe(true);
  });

  it('cookie reader ticks Authentication information', () => {
    const r = scan(fx('cookie-reader'));
    expect(status(r, 'Authentication information')).toBe('tick');
    expect(r.domains[0]!.domain).toBe('collector.example.net');
  });

  it('AI summarizer flags Website content going to OpenAI with high confidence', () => {
    const r = scan(fx('ai-summarizer'));
    const ai = r.findings.find((f) => f.kind === 'sdk' && f.detail.startsWith('OpenAI'))!;
    expect(ai.confidence).toBe('high');
    expect(status(r, 'Website content')).toBe('tick');
  });

  it('keylogger-like extension flags keystroke capture and password reads', () => {
    const r = scan(fx('keylogger-like'));
    const key = r.findings.find((f) => f.detail === 'keydown listener')!;
    expect(key.explanation).toMatch(/keystroke capture/i);
    expect(key.confidence).toBe('high');
    expect(status(r, 'Authentication information')).toBe('tick');
  });

  it('MV2 legacy: host permissions, history, geolocation, remote script, i18n name', () => {
    const r = scan(fx('mv2-legacy'));
    expect(r.manifest.name).toBe('History Stats');
    expect(r.manifest.hostPermissions).toEqual(['http://*/*', 'https://*/*']);
    expect(r.summary.tick).toEqual(expect.arrayContaining(['Web history', 'Location', 'User activity']));
    expect(r.remoteCode.some((x) => x.detail.includes('googletagmanager'))).toBe(true);
  });
});

describe('config', () => {
  it('override marks storage.sync as not user data', () => {
    const r = scan(fx('analytics-extension'), {
      config: { overrides: [{ match: 'chrome.storage.sync', offDevice: false, reason: 'settings only' }] },
    });
    expect(r.summary.uncategorizedOffDevice).toBe(0);
  });

  it('override can ignore a finding', () => {
    const r = scan(fx('cookie-reader'), { config: { overrides: [{ match: 'cookies', ignore: true }] } });
    expect(r.findings.some((f) => f.detail.includes('cookies'))).toBe(false);
  });

  it('ignore glob skips files', () => {
    const r = scan(fx('cookie-reader'), { ignore: ['background.js'] });
    expect(r.summary.filesScanned).toBe(0);
  });

  it('drift: undeclared categories are reported', () => {
    const r = scan(fx('cookie-reader'), { config: { declared: ['Authentication information'] } });
    expect(r.drift!.undeclared).toEqual(['Personally identifiable information']);
  });

  it('drift: "none" declared on a no-data extension is clean', () => {
    const r = scan(fx('no-data-extension'), { config: { declared: 'none' } });
    expect(r.drift!.undeclared).toEqual([]);
  });
});

describe('false-positive regressions (found on real extensions)', () => {
  it('source repo: only the manifest folder is scanned, build configs skipped', () => {
    const r = scan(fx('source-repo'));
    expect(r.findings.some((f) => f.file.startsWith('tasks/') || f.file.includes('vite.config'))).toBe(false);
  });
  it('content scripts match by path stem, not by bare file name', () => {
    const r = scan(fx('source-repo'));
    const keys = r.findings.filter((f) => f.detail === 'keydown listener').map((f) => f.file);
    expect(keys).toEqual(['src/inject/index.ts']);
  });
  it('localhost sockets stay on the device', () => {
    const r = scan(fx('source-repo'));
    expect(r.findings.find((f) => f.detail.includes('localhost'))!.offDevice).toBe(false);
    expect(r.summary.noDataSuggested).toBe(true);
  });
});
