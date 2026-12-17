import { describe, expect, it } from 'vitest';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { scan } from '../src/scan.js';
import { reportMd, storeAnswersMd } from '../src/report/report.js';
import { policyHtml, policyMd, LIMITED_USE } from '../src/report/policy.js';

const fx = (name: string) => join(__dirname, 'fixtures', name);

describe('reports', () => {
  it('report.md has the checklist, disclaimer and certifications', () => {
    const md = reportMd(scan(fx('cookie-reader')));
    expect(md).toMatch(
      /## Tick these in the Privacy tab\n\n- \[x\] \*\*Personally identifiable information\*\*/,
    );
    expect(md).toContain('not a guarantee');
    expect(md).toContain('creditworthiness');
    expect(md).toContain('`background.js:4`');
  });

  it('no-data extension: policy says no data, still needs a URL', () => {
    const r = scan(fx('no-data-extension'));
    expect(reportMd(r)).toContain('I do not collect any user data');
    expect(policyMd(r)).toContain('does not collect any user data');
    expect(storeAnswersMd(r)).toContain('Not needed');
  });

  it('policy names third parties, fills placeholders, includes Limited Use, escapes HTML', () => {
    const r = scan(fx('ai-summarizer'));
    const md = policyMd(r, { name: 'Ada <Labs>', email: 'ada@example.com' });
    expect(md).toContain('OpenAI, L.L.C.');
    expect(md).toContain('ada@example.com');
    expect(md).toContain(LIMITED_USE);
    const html = policyHtml(r, { name: 'Ada <Labs>' });
    expect(html).toContain('Ada &lt;Labs&gt;');
    expect(html).not.toMatch(/<link|<script|https?:\/\/(?!www\.w3)/);
  });

  it('store answers flag remote code', () => {
    expect(storeAnswersMd(scan(fx('mv2-legacy')))).toContain('googletagmanager.com');
  });
});

describe('cli', () => {
  // Runs the built CLI: `npm test` builds first (pretest).
  const built = join(__dirname, '..', 'dist', 'cli.js');
  const exec = (args: string[], cwd: string) =>
    spawnSync(process.execPath, [built, ...args], { cwd, encoding: 'utf8' });

  it('writes five files and exits 0', () => {
    const cwd = mkdtempSync(join(tmpdir(), 'xd-'));
    const r = exec(['scan', fx('analytics-extension'), '--quiet'], cwd);
    expect(r.status).toBe(0);
    expect(readdirSync(join(cwd, 'extdisclose-report')).sort()).toEqual([
      'privacy-policy.html',
      'privacy-policy.md',
      'report.json',
      'report.md',
      'store-answers.md',
    ]);
    const json = JSON.parse(readFileSync(join(cwd, 'extdisclose-report', 'report.json'), 'utf8'));
    expect(json.schemaVersion).toBe(1);
  });

  it('--fail-on exits 2', () => {
    const cwd = mkdtempSync(join(tmpdir(), 'xd-'));
    expect(
      exec(['scan', fx('cookie-reader'), '--quiet', '--fail-on', 'authentication information'], cwd).status,
    ).toBe(2);
    expect(exec(['scan', fx('cookie-reader'), '--quiet', '--fail-on', 'Location'], cwd).status).toBe(0);
  });

  it('drift exits 2 when a category is not declared', () => {
    const cwd = mkdtempSync(join(tmpdir(), 'xd-'));
    writeFileSync(join(cwd, 'extdisclose.config.json'), JSON.stringify({ declared: ['User activity'] }));
    const r = exec(['scan', fx('analytics-extension'), '--quiet'], cwd);
    expect(r.status).toBe(2);
    expect(r.stderr).toContain('Web history');
  });

  it('errors exit 1', () => {
    const cwd = mkdtempSync(join(tmpdir(), 'xd-'));
    expect(exec(['scan', join(cwd, 'nope')], cwd).status).toBe(1);
    expect(exec(['scan', fx('cookie-reader'), '--fail-on', 'Snacks'], cwd).status).toBe(1);
  });
});

describe('plurals', () => {
  it('says "1 file" and "1 finding", not "1 files"', async () => {
    const { plural } = await import('../src/report/report.js');
    expect(plural(1, 'file')).toBe('1 file');
    expect(plural(0, 'file')).toBe('0 files');
    expect(plural(3, 'finding')).toBe('3 findings');
    const cwd = mkdtempSync(join(tmpdir(), 'xd-'));
    const out = spawnSync(
      process.execPath,
      [join(__dirname, '..', 'dist', 'cli.js'), 'scan', fx('cookie-reader')],
      { cwd, encoding: 'utf8' },
    ).stdout;
    expect(out).toContain('1 file scanned');
    expect(out).not.toMatch(/\b1 files\b|\(s\)/);
  });
});
