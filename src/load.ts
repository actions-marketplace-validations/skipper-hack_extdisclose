import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, posix, sep } from 'node:path';
import AdmZip from 'adm-zip';

export interface ExtFile {
  /** Path relative to the extension root, with forward slashes. */
  path: string;
  size: number;
  read: () => string;
}

export interface LoadedExtension {
  /** Folder inside the input that holds manifest.json ('' for the root). */
  root: string;
  files: ExtFile[];
}

const SKIP_DIRS = new Set(['node_modules', '.git', '.hg', '.svn']);

/** Strip a CRX2/CRX3 header and return the zip bytes. */
export function crxToZip(buf: Buffer): Buffer {
  if (buf.toString('latin1', 0, 4) !== 'Cr24') return buf; // already a zip
  const version = buf.readUInt32LE(4);
  if (version === 3) return buf.subarray(12 + buf.readUInt32LE(8));
  if (version === 2) return buf.subarray(16 + buf.readUInt32LE(8) + buf.readUInt32LE(12));
  throw new Error(`Unsupported CRX version ${version}`);
}

function fromZip(buf: Buffer): ExtFile[] {
  return new AdmZip(buf)
    .getEntries()
    .filter((e) => !e.isDirectory && !e.entryName.split('/').some((p) => SKIP_DIRS.has(p)))
    .map((e) => ({ path: e.entryName, size: e.header.size, read: () => e.getData().toString('utf8') }));
}

function fromDir(dir: string): ExtFile[] {
  const out: ExtFile[] = [];
  const walk = (d: string) => {
    for (const ent of readdirSync(d, { withFileTypes: true })) {
      const full = join(d, ent.name);
      if (ent.isDirectory()) {
        if (!SKIP_DIRS.has(ent.name)) walk(full);
      } else if (ent.isFile()) {
        out.push({
          path: relative(dir, full).split(sep).join('/'),
          size: statSync(full).size,
          read: () => readFileSync(full, 'utf8'),
        });
      }
    }
  };
  walk(dir);
  return out;
}

/**
 * Load a folder, .zip or .crx. If manifest.json is not at the root (a source repo),
 * the shallowest manifest.json that looks like an extension manifest becomes the root.
 */
export function loadExtension(input: string): LoadedExtension {
  const all = statSync(input).isDirectory() ? fromDir(input) : fromZip(crxToZip(readFileSync(input)));
  const manifests = all
    .filter((f) => posix.basename(f.path) === 'manifest.json')
    .sort((a, b) => a.path.split('/').length - b.path.split('/').length);
  const manifest = manifests.find((f) => {
    try {
      return typeof JSON.parse(stripJsonComments(f.read())).manifest_version === 'number';
    } catch {
      return false;
    }
  });
  if (!manifest) throw new Error(`No manifest.json with a manifest_version found in ${input}`);
  const root = posix.dirname(manifest.path) === '.' ? '' : posix.dirname(manifest.path) + '/';
  // Source repo with the manifest in src/: only that folder is the extension; build scripts and tests live outside it.
  return { root, files: root ? all.filter((f) => f.path.startsWith(root)) : all };
}

/** Chrome tolerates comments in manifest.json. */
export function stripJsonComments(text: string): string {
  return text
    .replace(/^\uFEFF/, '')
    .replace(/("(?:\\.|[^"\\])*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (m, str) => str ?? '');
}
