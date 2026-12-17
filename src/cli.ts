#!/usr/bin/env node
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs, styleText } from 'node:util';
import pkg from '../package.json' with { type: 'json' };
import { CATEGORIES, findCategory, type Category } from './categories.js';
import { policyHtml, policyMd } from './report/policy.js';
import { DISCLAIMER, plural, reportMd, storeAnswersMd } from './report/report.js';
import { findConfig, loadConfig, scan, type Config, type ScanResult } from './scan.js';

const HELP = `extdisclose ${pkg.version}
Know what your Chrome extension collects before the Web Store asks. Runs offline.

Usage:
  extdisclose scan <folder|.zip|.crx> [options]

Options:
  --out <dir>          Output folder (default: ./extdisclose-report)
  --format <f>         json | md | all (default: all)
  --fail-on <cat>      Exit 2 if this category is suggested. Repeat or comma-separate. "any" = any category.
  --ignore <glob>      Skip matching files. Repeatable.
  --config <file>      Config file (default: ./extdisclose.config.json, then one inside the extension)
  --deep               Also scan minified files over 2 MB
  --quiet              Print only warnings and errors
  --name <name>        Your name or company, for the privacy policy
  --email <email>      Contact email, for the privacy policy
  --website <url>      Website, for the privacy policy
  -v, --version        Print the version
  -h, --help           Show this help

Exit codes: 0 done, 1 error, 2 --fail-on matched or declared answers out of date.
`;

const c = (fmt: Parameters<typeof styleText>[0], s: string) => (process.stdout.isTTY ? styleText(fmt, s) : s);

function parseCategories(values: string[]): Category[] | 'any' {
  const names = values
    .flatMap((v) => v.split(','))
    .map((s) => s.trim())
    .filter(Boolean);
  if (names.some((n) => n.toLowerCase() === 'any')) return 'any';
  return names.map((n) => {
    const cat = findCategory(n);
    if (!cat) throw new Error(`Unknown category "${n}". Use one of: ${CATEGORIES.join(', ')}`);
    return cat;
  });
}

function printSummary(r: ScanResult) {
  const m = r.manifest;
  console.log(
    `\n${c('bold', `${m.name} ${m.version}`)}  ${c('dim', `MV${m.manifestVersion} · ${plural(r.summary.filesScanned, 'file')} scanned · ${plural(r.summary.findings, 'finding')}`)}\n`,
  );
  if (r.summary.noDataSuggested) {
    console.log(`  ${c('green', '✔')} Suggest: ${c('bold', 'I do not collect any user data')}`);
    console.log(c('dim', '    You still need a privacy policy URL.'));
  } else {
    const w = Math.max(...CATEGORIES.map((x) => x.length));
    console.log(c('dim', `  ${'Category'.padEnd(w)}  Suggestion  Confidence  Evidence`));
    for (const cat of r.categories) {
      const label =
        cat.status === 'tick'
          ? c('green', 'tick      ')
          : cat.status === 'review'
            ? c('yellow', 'review    ')
            : c('dim', '—         ');
      const line = `  ${cat.category.padEnd(w)}  ${label}  ${(cat.confidence ?? '').padEnd(10)}  ${cat.findings.length || ''}`;
      console.log(cat.status === 'none' ? c('dim', line) : line);
    }
    if (r.summary.uncategorizedOffDevice)
      console.log(
        c(
          'yellow',
          `\n  ${plural(r.summary.uncategorizedOffDevice, 'off-device finding')} ${r.summary.uncategorizedOffDevice === 1 ? 'needs' : 'need'} a category: see "Needs review" in report.md`,
        ),
      );
  }
  if (r.domains.length) console.log(`\n  Sends data to: ${r.domains.map((d) => d.domain).join(', ')}`);
  if (r.remoteCode.length)
    console.log(
      c('yellow', `  Possible remote code: ${plural(r.remoteCode.length, 'place')}, see report.md`),
    );
  if (r.skipped.length) console.log(c('dim', `  Skipped ${plural(r.skipped.length, 'file')}, see report.md`));
  console.log(c('dim', `\n  ${DISCLAIMER}\n`));
}

function main(argv: string[]): number {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      out: { type: 'string', default: 'extdisclose-report' },
      format: { type: 'string', default: 'all' },
      'fail-on': { type: 'string', multiple: true, default: [] },
      ignore: { type: 'string', multiple: true, default: [] },
      config: { type: 'string' },
      deep: { type: 'boolean', default: false },
      quiet: { type: 'boolean', default: false },
      name: { type: 'string' },
      email: { type: 'string' },
      website: { type: 'string' },
      version: { type: 'boolean', short: 'v' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.version) return (console.log(pkg.version), 0);
  const [cmd, target] = positionals;
  if (values.help || !cmd) return (console.log(HELP), values.help ? 0 : 1);
  if (cmd !== 'scan') throw new Error(`Unknown command "${cmd}". Try: extdisclose scan <path>`);
  if (!target) throw new Error('Missing path. Try: extdisclose scan ./my-extension');
  if (!existsSync(target)) throw new Error(`Not found: ${target}`);
  if (!['json', 'md', 'all'].includes(values.format!)) throw new Error('--format must be json, md or all');

  const configPath =
    values.config ?? (existsSync('extdisclose.config.json') ? 'extdisclose.config.json' : findConfig(target));
  const config: Config = configPath ? loadConfig(configPath) : {};
  if (Array.isArray(config.declared)) parseCategories(config.declared); // validates names
  const failOn = parseCategories(values['fail-on']!);

  const r = scan(target, { ignore: values.ignore, deep: values.deep, config });

  const out = resolve(values.out!);
  mkdirSync(out, { recursive: true });
  const write = (f: string, s: string) => writeFileSync(join(out, f), s);
  if (values.format !== 'md') write('report.json', JSON.stringify(r, null, 2) + '\n');
  if (values.format !== 'json') {
    const o = { name: values.name, email: values.email, website: values.website };
    write('report.md', reportMd(r));
    write('store-answers.md', storeAnswersMd(r));
    write('privacy-policy.md', policyMd(r, o));
    write('privacy-policy.html', policyHtml(r, o));
  }

  if (!values.quiet) {
    printSummary(r);
    console.log(
      `  Wrote ${values.format === 'json' ? 'report.json' : values.format === 'md' ? '4 files' : '5 files'} to ${out}\n`,
    );
  }

  let code = 0;
  if (r.drift?.undeclared.length) {
    console.error(
      c(
        'red',
        `✖ Found but not declared in your config: ${r.drift.undeclared.join(', ')}. Update your Privacy tab and "declared".`,
      ),
    );
    code = 2;
  }
  const hits = failOn === 'any' ? r.summary.tick : r.summary.tick.filter((x) => failOn.includes(x));
  if (hits.length && (failOn === 'any' || failOn.length)) {
    console.error(c('red', `✖ --fail-on matched: ${hits.join(', ')}`));
    code = 2;
  }
  return code;
}

try {
  process.exitCode = main(process.argv.slice(2));
} catch (e) {
  console.error(`extdisclose: ${(e as Error).message}`);
  process.exitCode = 1;
}
