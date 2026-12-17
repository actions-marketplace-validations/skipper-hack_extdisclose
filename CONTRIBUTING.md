# Contributing

Thanks for helping. The most useful contributions are new rules, better rules, and false-positive reports with a small example.

## Setup

```bash
npm ci
npm test        # builds, then runs vitest
npm run lint    # eslint + prettier
```

## Ground rules

- **No network calls.** ExtDisclose runs offline. A PR that adds telemetry, update checks or any request will not be merged.
- **Suggestions, not verdicts.** Wording in reports says what was found and why it might matter. It never promises compliance.
- Every rule needs a test that matches and a test that does not.

## Add a permission or API rule

Edit `src/rules/permissions.ts`. Each key is both a manifest permission and a `chrome.<namespace>` API, so one entry covers both:

```ts
alarms: {
  categories: [],
  confidence: 'low',
  explanation: 'Plain English: what data this exposes.',
  justification: 'Draft text for the dashboard justification field.',
},
```

Rules with no categories still provide a justification draft but produce no finding.

## Add an SDK rule

Add an entry to `SDKS` in `src/rules/sdks.ts` with the npm module names, the globals its snippet defines, and its endpoint domains. Use `maybe` for categories that apply only in some setups; those show up as "review".

## Add a fixture

Create a small extension under `test/fixtures/<name>/` with a `manifest.json` and the least code that shows the behaviour. Add assertions in `test/scan.test.ts`. Use `.test` or `example.*` domains for made-up servers. Never copy code from another extension into a fixture.

For a single pattern, a snippet test in `test/code.test.ts` is usually enough:

```ts
expect(details(`navigator.sendBeacon('https://s.test', d)`)).toEqual(['sendBeacon → s.test']);
```

## Report a false positive

Open an issue with the "False positive" template: the finding from `report.md`, a minimal code snippet, and why it is wrong.

## Commits

Use conventional commit prefixes (`feat:`, `fix:`, `docs:`). Add a line to `CHANGELOG.md` under "Unreleased".
