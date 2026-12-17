import type { Category } from '../categories.js';
import type { ScanResult } from '../scan.js';

export interface PolicyOptions {
  name?: string;
  email?: string;
  website?: string;
  date?: string;
}

interface Section {
  h: string;
  p?: string[];
  list?: string[];
}

/** What each category means to an end user reading the policy. */
const PLAIN: Record<Category, string> = {
  'Personally identifiable information':
    'information that identifies you, such as your name or email address',
  'Health information': 'health information',
  'Financial and payment information':
    'payment details and purchase history, handled by our payment provider',
  'Authentication information': 'sign-in information such as session cookies or access tokens',
  'Personal communications': 'the content of messages',
  Location: 'your location',
  'Web history': 'addresses (URLs) and titles of web pages you visit',
  'User activity': 'how you use the extension, such as clicks and feature usage',
  'Website content': 'text or other content from web pages you use the extension on',
  'Other user data': '[describe the other data]',
};

export const LIMITED_USE =
  'The use of information received from Google APIs will adhere to the Chrome Web Store User Data Policy, including the Limited Use requirements.';

function sections(
  r: ScanResult,
  o: PolicyOptions,
): { title: string; updated: string; intro: string; sections: Section[] } {
  const ext = r.manifest.name;
  const who = o.name ?? '[Your name or company]';
  const contact = o.email ?? '[your contact email]';
  const tick = r.summary.tick;
  const byVendor = new Map<string, string[]>();
  for (const d of r.domains.filter((d) => d.domain !== '(dynamic)'))
    byVendor.set(d.vendor ?? d.domain, [...(byVendor.get(d.vendor ?? d.domain) ?? []), d.domain]);
  const recipients = [...byVendor].map(([v, ds]) =>
    ds.length === 1 && ds[0] === v ? v : `${v} (${ds.join(', ')})`,
  );
  // URLs built at runtime: the scanner cannot name the server, so the developer must.
  if (r.domains.some((d) => d.domain === '(dynamic)'))
    recipients.push('[Other servers your extension sends data to]');
  const out: Section[] = [];

  if (!tick.length) {
    out.push({
      h: 'What we collect',
      p: [
        `${ext} does not collect any user data. Everything it does happens in your browser, and no personal or browsing data is sent to us or to anyone else.`,
      ],
    });
  } else {
    out.push({
      h: 'What we collect and why',
      p: [`${ext} collects the following data, only to provide its single purpose:`],
      list: tick.map((c) => {
        const vendors = [
          ...new Set(
            r.findings
              .filter((f) => f.offDevice && f.confidence !== 'low' && f.categories.includes(c))
              .map((f) => r.domains.find((d) => d.domain === f.domain)?.vendor ?? f.domain)
              .filter((x): x is string => !!x && x !== '(dynamic)'),
          ),
        ];
        const to = vendors.length ? `, sent to ${vendors.join(', ')}` : '';
        return `${c}: ${PLAIN[c]}${to}`.replace(/\.?$/, '.') + ' Why: [explain why the extension needs it].';
      }),
    });
    out.push({
      h: 'Who we share it with',
      p: recipients.length
        ? ['Data is sent only to these services, which process it on our behalf:']
        : ['We do not share your data with third parties.'],
      list: recipients.length ? recipients : undefined,
    });
  }

  const local = r.findings.some((f) => !f.offDevice);
  if (local)
    out.push({
      h: 'Data that stays on your device',
      p: [
        'Some features read or store data locally in your browser (for example your settings). That data is not sent to us.',
      ],
    });

  out.push({
    h: 'What we do not do',
    list: [
      'We do not sell or transfer your data to third parties, outside of the approved use cases.',
      'We do not use or transfer your data for purposes unrelated to the extension’s single purpose.',
      'We do not use or transfer your data to determine creditworthiness or for lending purposes.',
    ],
  });
  out.push({ h: 'Limited Use', p: [LIMITED_USE] });
  out.push({
    h: 'Retention and deletion',
    p: [
      tick.length
        ? '[How long you keep the data, and how users can ask you to delete it.] You can also uninstall the extension at any time.'
        : 'We hold no data about you. Uninstalling the extension removes everything it stored in your browser.',
    ],
  });
  out.push({ h: 'Changes', p: ['If this policy changes, we will update this page and the date above.'] });
  out.push({
    h: 'Contact',
    p: [`${who}. Email: ${contact}.${o.website ? ` Website: ${o.website}.` : ''}`],
  });

  return {
    title: `Privacy Policy for ${ext}`,
    updated: o.date ?? new Date().toISOString().slice(0, 10),
    intro: `This policy explains what data the ${ext} browser extension (“the extension”), published by ${who}, collects and how it is used.`,
    sections: out,
  };
}

export function policyMd(r: ScanResult, o: PolicyOptions = {}): string {
  const s = sections(r, o);
  const L = [`# ${s.title}`, '', `_Last updated: ${s.updated}_`, '', s.intro, ''];
  for (const sec of s.sections) {
    L.push(`## ${sec.h}`, '');
    for (const p of sec.p ?? []) L.push(p, '');
    if (sec.list) L.push(...sec.list.map((i) => `- ${i}`), '');
  }
  return L.join('\n');
}

const h = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function policyHtml(r: ScanResult, o: PolicyOptions = {}): string {
  const s = sections(r, o);
  const body = s.sections
    .map(
      (sec) =>
        `<h2>${h(sec.h)}</h2>\n` +
        (sec.p ?? []).map((p) => `<p>${h(p)}</p>\n`).join('') +
        (sec.list ? `<ul>\n${sec.list.map((i) => `  <li>${h(i)}</li>`).join('\n')}\n</ul>\n` : ''),
    )
    .join('\n');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${h(s.title)}</title>
<style>
  :root { color-scheme: light dark; }
  body { font: 17px/1.6 system-ui, -apple-system, "Segoe UI", sans-serif; max-width: 42rem; margin: 3rem auto; padding: 0 1.25rem; }
  h1 { font-size: 1.8rem; line-height: 1.25; margin-bottom: .25rem; }
  h2 { font-size: 1.15rem; margin-top: 2rem; }
  .updated { color: GrayText; margin-top: 0; }
  li { margin: .3rem 0; }
</style>
</head>
<body>
<main>
<h1>${h(s.title)}</h1>
<p class="updated">Last updated: ${h(s.updated)}</p>
<p>${h(s.intro)}</p>
${body}</main>
</body>
</html>
`;
}
