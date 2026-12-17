import { CATEGORY_HINTS, type Finding } from '../categories.js';
import { PERMISSIONS, BROAD_HOSTS } from '../rules/permissions.js';
import type { ScanResult } from '../scan.js';

export const DISCLAIMER =
  'These are suggestions to review, not a guarantee and not legal advice. ExtDisclose reads your code statically; it cannot see server-side behaviour, obfuscated code or URLs built at runtime. You are responsible for the answers you give the Chrome Web Store.';

/** "1 file", "2 files". */
export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

const esc = (s: string) => s.replace(/\|/g, '\\|').replace(/\n/g, ' ');
const where = (f: Finding) => `\`${f.file}:${f.line}\``;
const row = (f: Finding) => `| ${f.confidence} | ${where(f)} | ${esc(f.detail)} | ${esc(f.explanation)} |`;
const TABLE_HEAD = '| Confidence | Where | What | Why |\n| --- | --- | --- | --- |';

export function checklist(r: ScanResult): string[] {
  const out: string[] = [];
  if (r.summary.noDataSuggested) {
    out.push('- [x] **I do not collect any user data** (nothing found that leaves the device)');
    out.push('- You still need a privacy policy URL, even with this box ticked. Use `privacy-policy.html`.');
    return out;
  }
  for (const c of r.categories.filter((c) => c.status === 'tick'))
    out.push(`- [x] **${c.category}** (${c.confidence}, ${plural(c.findings.length, 'finding')})`);
  for (const c of r.categories.filter((c) => c.status === 'review'))
    out.push(`- [ ] Review: **${c.category}** (low confidence, ${plural(c.findings.length, 'finding')})`);
  if (r.summary.uncategorizedOffDevice)
    out.push(
      `- [ ] Review: **${plural(r.summary.uncategorizedOffDevice, 'off-device finding')} with no category yet**. Decide what they send; if it is user data that fits no category, tick **Other user data**.`,
    );
  return out;
}

export function reportMd(r: ScanResult): string {
  const m = r.manifest;
  const L: string[] = [];
  L.push(`# ExtDisclose report: ${m.name} ${m.version}`, '');
  L.push(`> ${DISCLAIMER}`, '');
  L.push(
    `Manifest V${m.manifestVersion} · ${r.summary.filesScanned} of ${plural(r.summary.filesTotal, 'file')} scanned · ${plural(r.summary.findings, 'finding')} · extdisclose ${r.tool.version}`,
    '',
  );

  L.push('## Tick these in the Privacy tab', '', ...checklist(r), '');

  const ticked = r.categories.filter((c) => c.status !== 'none');
  if (ticked.length) {
    L.push('## Evidence by category', '');
    for (const c of ticked) {
      L.push(
        `### ${c.category}${c.status === 'review' ? ' (review)' : ''}`,
        '',
        `_${CATEGORY_HINTS[c.category]}_`,
        '',
      );
      L.push(TABLE_HEAD, ...r.findings.filter((f) => c.findings.includes(f.id)).map(row), '');
    }
  }

  const uncategorized = r.findings.filter((f) => f.offDevice && f.categories.length === 0);
  if (uncategorized.length) {
    L.push('## Needs review: data leaves the device, category unknown', '');
    L.push(
      'Check what each of these sends. If it is user data, tick the matching category, or mark it in `extdisclose.config.json`.',
      '',
    );
    L.push(TABLE_HEAD, ...uncategorized.map(row), '');
  }

  const local = r.findings.filter((f) => !f.offDevice);
  L.push('## Probably not collection (on-device only)', '');
  L.push(
    local.length
      ? 'The store counts data as collected only when it leaves the device. These stay local, as far as the code shows.\n\n' +
          [TABLE_HEAD, ...local.map(row)].join('\n')
      : 'Nothing found.',
    '',
  );

  L.push('## Destination domains', '');
  L.push(
    r.domains.length
      ? [
          '| Domain | Vendor | Findings |',
          '| --- | --- | --- |',
          ...r.domains.map((d) => `| ${d.domain} | ${d.vendor ?? '—'} | ${d.findings.length} |`),
        ].join('\n')
      : 'No requests to remote servers found.',
    '',
  );

  if (r.remoteCode.length) {
    L.push('## Remote code', '', 'Manifest V3 does not allow remote code. Check each of these:', '');
    L.push(...r.remoteCode.map((x) => `- \`${x.file}:${x.line}\` ${x.detail}`), '');
  }

  if (r.drift) {
    L.push('## Drift against your declared answers', '');
    L.push(
      `Declared: ${r.drift.declared.length ? r.drift.declared.join(', ') : 'I do not collect any user data'}`,
      '',
    );
    if (r.drift.undeclared.length)
      L.push(`**Found but not declared:** ${r.drift.undeclared.join(', ')}. Update your Privacy tab.`, '');
    if (r.drift.unused.length)
      L.push(`Declared but not found (fine if you know why): ${r.drift.unused.join(', ')}`, '');
    if (!r.drift.undeclared.length) L.push('No undeclared categories found.', '');
  }

  L.push('## Certifications (you must confirm these yourself)', '');
  L.push('ExtDisclose cannot check these. Tick them on the dashboard only if they are true:', '');
  L.push(...r.certifications.map((c) => `- [ ] ${c}`), '');

  if (r.skipped.length) {
    L.push('## Skipped files', '', ...r.skipped.map((s) => `- \`${s.file}\`: ${s.reason}`), '');
  }
  return L.join('\n');
}

export function storeAnswersMd(r: ScanResult): string {
  const m = r.manifest;
  const L: string[] = [];
  L.push(`# Chrome Web Store answers: ${m.name}`, '');
  L.push(
    '> Drafts to copy into the developer dashboard. Edit every `[bracket]` before you submit.',
    '>',
    `> ${DISCLAIMER}`,
    '',
  );

  L.push('## Single purpose description', '');
  L.push(
    `${m.name}: ${m.description || '[describe the one thing it does]'} [Add one sentence on how it does that. Keep it to one narrow purpose.]`,
    '',
  );

  L.push('## Permission justifications', '');
  const perms = [...m.permissions, ...m.optionalPermissions];
  if (!perms.length && !m.hostPermissions.length) L.push('No permissions requested.', '');
  for (const p of perms)
    L.push(
      `### \`${p}\``,
      '',
      PERMISSIONS[p]?.justification ?? `Used to [describe the feature that needs \`${p}\`].`,
      '',
    );
  if (m.hostPermissions.length) {
    L.push('### Host permissions', '');
    const broad = m.hostPermissions.filter((h) => BROAD_HOSTS.has(h) || /^(\*|https?):\/\/\*\//.test(h));
    if (broad.length) L.push(`${PERMISSIONS['<all_urls>']!.justification} (\`${broad.join('`, `')}\`)`, '');
    for (const h of m.hostPermissions.filter((h) => !broad.includes(h)))
      L.push(`- \`${h}\`: Used to [describe why the extension needs this site].`);
    L.push('');
  }

  L.push('## Remote code', '');
  if (!r.remoteCode.length)
    L.push('**No, I am not using remote code.** No remote scripts, `eval` or `new Function` found.', '');
  else {
    L.push('Review before answering. Manifest V3 does not allow remote code. Found:', '');
    L.push(...r.remoteCode.map((x) => `- \`${x.file}:${x.line}\` ${x.detail}`), '');
    L.push(
      'If these load code from a server, bundle it with the extension instead. If they only evaluate packaged code, answer "No" and keep a note of why.',
      '',
    );
  }

  L.push('## Data usage', '', ...checklist(r), '');

  L.push('## "Other user data" explanation', '');
  const other = r.findings.filter(
    (f) => f.offDevice && (f.categories.includes('Other user data') || f.categories.length === 0),
  );
  if (!other.length) L.push('Not needed: nothing found that falls outside the standard categories.', '');
  else {
    const dests = [...new Set(other.map((f) => f.domain).filter(Boolean))].join(', ') || '[destination]';
    L.push(`Draft (only if this is user data that fits no other category):`, '');
    L.push(
      `> ${m.name} sends [describe the data, e.g. "the list of words the user saved"] to ${dests} so that [purpose]. It is not used for anything else.`,
      '',
    );
    L.push('Based on:', '', ...other.map((f) => `- \`${f.file}:${f.line}\` ${f.detail}`), '');
  }

  L.push('## Privacy policy URL', '');
  L.push(
    'Required for every submission, even if you tick "I do not collect any user data". Host `privacy-policy.html` (GitHub Pages works as-is) and paste its URL.',
    '',
  );
  return L.join('\n');
}
