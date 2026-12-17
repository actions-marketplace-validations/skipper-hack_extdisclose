# ExtDisclose

**Know what your Chrome extension collects before the Web Store asks.**

ExtDisclose scans your extension on your own machine, suggests which boxes to tick in the Chrome Web Store Privacy tab (with file:line evidence for each), drafts your permission justifications, and generates a matching privacy policy. It runs offline. Your code never leaves your machine.

[![CI](https://github.com/skipper-hack/extdisclose/actions/workflows/ci.yml/badge.svg)](https://github.com/skipper-hack/extdisclose/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/extdisclose)](https://www.npmjs.com/package/extdisclose)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)

> **Suggestions only, not legal advice.** ExtDisclose reads your code statically and can miss things or flag things that are fine. Review every answer before you submit. You are responsible for what you tell the Chrome Web Store.

## Why now

From January 2027 the Chrome Web Store changes the Privacy section of the Developer Dashboard ([announcement, 16 December 2026](https://developer.chrome.com/blog/cws-updates-dec-2026)):

- Every new submission and every update must either tick **"I do not collect any user data"** or select at least one data category.
- A new **"Other user data"** category covers data sent off the device that fits no other category, with a short written explanation.
- A **privacy policy URL** is required for every submission and update, even when you tick "I do not collect any user data".

After a four-week transition, updates without these answers get blocked. Inaccurate answers are a policy violation.

## Quick start

```bash
npx extdisclose scan ./my-extension
```

Works on a folder, a `.zip` or a `.crx`. Needs Node 20.12 or newer.

```text
Page Summarizer 1.0.0  MV3 · 2 files scanned · 4 findings

  Category                             Suggestion  Confidence  Evidence
  Personally identifiable information  —
  ...
  Web history                          —
  User activity                        —
  Website content                      tick        high        3
  Other user data                      —

  Sends data to: api.openai.com
```

<!-- TODO: replace with a GIF recorded with vhs or asciinema -->

It writes five files to `./extdisclose-report/`:

| File                  | What it is                                                                                                                                |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `report.md`           | "Tick these in the Privacy tab" checklist, evidence per category with file:line, on-device-only findings, destination domains, reminders. |
| `report.json`         | The same, machine-readable. Stable schema: [docs/schema.md](docs/schema.md).                                                              |
| `store-answers.md`    | Copy-paste drafts: single purpose, one justification per permission, "Other user data" explanation, remote code answer.                   |
| `privacy-policy.html` | A clean single-page policy, no external assets. Host it on GitHub Pages as-is.                                                            |
| `privacy-policy.md`   | The same policy in Markdown.                                                                                                              |

## What it detects

- **Manifest** (MV2 and MV3): permissions, optional and host permissions, content scripts, `oauth2`, mapped to the store's data categories. For example `history` → Web history, `cookies` → Authentication information, `<all_urls>` → Web history and Website content.
- **Network sinks**: `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `navigator.sendBeacon`, remote `importScripts`, `img.src = "https://…"`, remote `<script src>`. It resolves literal, template and `const` URLs and lists every destination domain.
- **Chrome APIs**: `chrome.cookies`, `history`, `tabs`, `identity`, `storage.sync` vs `storage.local`, `downloads`, `bookmarks`, `debugger`, capture APIs and more; also `navigator.geolocation`.
- **DOM reads in content scripts**: page text (`innerText`, `innerHTML`), form fields and password fields, form `submit` listeners, `document.cookie`, and key listeners (flagged as possible keystroke capture).
- **Third-party SDKs** by import, global or endpoint: Google Analytics / GA4 Measurement Protocol, Sentry, PostHog, Mixpanel, Amplitude, Segment, Firebase (Analytics, Auth, Firestore), Supabase, LogRocket, Hotjar, Bugsnag, Datadog RUM, Stripe, Paddle, ExtensionPay, and the OpenAI, Anthropic and Gemini APIs (flagged clearly: these usually receive website content).

### How it decides

The store counts data as collected only when it **leaves the device**. So ExtDisclose separates:

- **Tick**: the data reaches a network sink, SDK or `chrome.storage.sync`, with high or medium confidence. A file that reads sensitive data _and_ sends a request is linked and rated high.
- **Review**: there is some sign it may leave the device (for example a request to a URL built at runtime elsewhere in the code). Low confidence.
- **Probably not collection**: data that is only used on the device.

If nothing leaves the device, it suggests **"I do not collect any user data"**. You still need a privacy policy URL; the generated policy covers that case.

## What it does not detect

Be aware of the limits:

- **Server-side behaviour.** It cannot know what your backend does with a request.
- **Dynamic URLs.** A URL built at runtime shows up as `(dynamic)` for you to review.
- **Obfuscated or heavily minified code.** Minified files over 2 MB are skipped unless you pass `--deep`.
- **Full data flow.** It links reads and sends in the same file, not across messages between scripts. Cross-file flows show up as "review".
- **Code injected with `scripting.executeScript({ func })`** is not treated as a content script.

## Privacy promise

- Runs fully offline. No network calls, ever.
- No telemetry, no analytics, no accounts.
- Your code never leaves your machine.

## Options

```text
extdisclose scan <folder|.zip|.crx> [options]

  --out <dir>          Output folder (default: ./extdisclose-report)
  --format <f>         json | md | all (default: all)
  --fail-on <cat>      Exit 2 if this category is suggested. Repeat or comma-separate. "any" = any category.
  --ignore <glob>      Skip matching files. Repeatable.
  --config <file>      Config file (default: ./extdisclose.config.json, then one inside the extension)
  --deep               Also scan minified files over 2 MB
  --quiet              Print only warnings and errors
  --name, --email, --website   Fill the privacy policy placeholders
```

Exit codes: `0` done, `1` error, `2` `--fail-on` matched or your declared answers are out of date.

## Config and drift check

Put `extdisclose.config.json` in your project (or pass `--config`):

```json
{
  "ignore": ["vendor/**"],
  "overrides": [
    { "match": "chrome.storage.sync", "offDevice": false, "reason": "only UI settings, no user data" }
  ],
  "declared": ["User activity"]
}
```

- `ignore`: globs to skip. Tests, `*.config.*` and build scripts are skipped by default.
- `overrides`: change findings whose id or detail contains `match`. Set `categories`, `offDevice`, or `"ignore": true`. Add a `reason` for your future self.
- `declared`: what you currently answer on the dashboard (`"none"` or `[]` for "I do not collect any user data").

**Drift check:** when `declared` is set and the scan suggests a category you did not declare, ExtDisclose prints a warning and exits with code 2. In CI this catches "you added Sentry but didn't update your disclosure".

## GitHub Action

```yaml
name: Privacy disclosure
on: [pull_request]
jobs:
  extdisclose:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: skipper-hack/extdisclose@v0.1.0
        with:
          path: ./extension # folder, .zip or .crx
          # fail-on: Website content
          # config: extdisclose.config.json
          # upload-report: true
```

The action writes the checklist to the job summary and uploads the report folder as a build artifact. With `declared` in your config, the job fails when your disclosure is out of date.

## Tested on

Before release, ExtDisclose was run on three popular open-source extensions: [Vimium](https://github.com/philc/vimium), [Dark Reader](https://github.com/darkreader/darkreader) and [Refined GitHub](https://github.com/refined-github/refined-github). Each scan took under a second. That testing found and fixed false positives: build scripts scanned as extension code, `localhost` dev sockets counted as leaving the device, `chrome.runtime.getURL` fetches treated as remote, and a content-script match that was too loose. None of the three ends up with a confident "tick", and the remaining items are listed for review, which matches what these extensions do.

## Contributing

Rules live in [`src/rules/permissions.ts`](src/rules/permissions.ts) and [`src/rules/sdks.ts`](src/rules/sdks.ts). See [CONTRIBUTING.md](CONTRIBUTING.md) for how to add a rule and a fixture. False positive? [Open an issue](https://github.com/skipper-hack/extdisclose/issues/new/choose).

## License

[MIT](LICENSE)

