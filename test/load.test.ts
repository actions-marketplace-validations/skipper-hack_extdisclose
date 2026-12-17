import { describe, expect, it } from 'vitest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import AdmZip from 'adm-zip';
import { crxToZip, loadExtension } from '../src/load.js';
import { scan } from '../src/scan.js';

const zipOf = (dir: string) => {
  const z = new AdmZip();
  z.addLocalFolder(dir);
  return z.toBuffer();
};
const fixture = join(__dirname, 'fixtures', 'cookie-reader');

describe('loader', () => {
  it('reads a .zip', () => {
    const p = join(mkdtempSync(join(tmpdir(), 'xd-')), 'ext.zip');
    writeFileSync(p, zipOf(fixture));
    expect(scan(p).summary.tick).toContain('Authentication information');
  });

  it('strips a CRX3 header', () => {
    const zip = zipOf(fixture);
    const header = Buffer.alloc(12);
    header.write('Cr24', 0, 'latin1');
    header.writeUInt32LE(3, 4);
    header.writeUInt32LE(5, 8);
    const crx = Buffer.concat([header, Buffer.from('HELLO'), zip]);
    expect(crxToZip(crx).equals(zip)).toBe(true);
    const p = join(mkdtempSync(join(tmpdir(), 'xd-')), 'ext.crx');
    writeFileSync(p, crx);
    expect(loadExtension(p).files.map((f) => f.path)).toContain('manifest.json');
  });

  it('fails clearly without a manifest', () => {
    expect(() => loadExtension(mkdtempSync(join(tmpdir(), 'xd-')))).toThrow(/No manifest.json/);
  });
});
