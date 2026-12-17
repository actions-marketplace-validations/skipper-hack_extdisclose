---
title: The Chrome Web Store wants new privacy answers in January, here is how to get them from your code
published: false
tags: chrome, extensions, privacy, opensource
---

From January, the Chrome Web Store Privacy section changes ([announcement](https://developer.chrome.com/blog/cws-updates-dec-2026)):

- Every submission and update must tick **"I do not collect any user data"** or select at least one data category.
- A new **"Other user data"** category needs a short written explanation.
- A **privacy policy URL** is required for every submission, even with the no-data box ticked.

After a four-week transition, updates without these answers are blocked.

## The hard part is knowing what your code does

Most of us don't remember every SDK and permission we added over the years. And the store's definition matters: data only counts as "collected" when it leaves the device. A `history` permission used only to draw a local chart is different from the same permission plus a `fetch` to your server.

## ExtDisclose

I built [ExtDisclose](https://github.com/skipper-hack/extdisclose), an open-source CLI that reads your extension and suggests the answers:

```bash
npx extdisclose scan ./my-extension
```

It looks at:

1. manifest permissions and host permissions
2. `chrome.*` API calls (cookies, history, tabs, identity, storage.sync and more)
3. network sinks (`fetch`, XHR, WebSocket, `sendBeacon`, remote scripts) and their destination domains
4. DOM reads in content scripts (page text, form and password fields, key listeners)
5. about 20 third-party SDKs, including analytics, error trackers, payments and AI APIs

When one file both reads something sensitive and sends a request, the two are linked and rated high confidence. Data used only on the device goes into a "probably not collection" section.

It writes a checklist with file:line evidence, copy-paste drafts for the permission justifications, and a privacy policy page with no external assets.

## Use it in CI

Store your current dashboard answers in `extdisclose.config.json`:

```json
{ "declared": ["User activity"] }
```

The GitHub Action fails the build when the scan finds a category you didn't declare, for example after someone adds Sentry.

## What it can't do

It's static analysis. It can't see your server, it doesn't follow data through message passing between scripts, and runtime-built URLs show up as "(dynamic)". Treat the output as suggestions to review, not a guarantee.

It runs fully offline, no telemetry, MIT licensed. Issues with false positives are very welcome.
