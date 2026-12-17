# Show HN

**Title:** Show HN: ExtDisclose, see what your Chrome extension collects before the Web Store asks

**URL:** https://github.com/skipper-hack/extdisclose

**Text:**

In January the Chrome Web Store changes its Privacy section. Every submission and update must either tick "I do not collect any user data" or pick at least one data category, there is a new "Other user data" category with a written explanation, and a privacy policy URL becomes mandatory even for extensions that collect nothing. After a four-week transition, updates without these answers are blocked, and wrong answers are a policy violation.

I built ExtDisclose to answer those questions from the code instead of from memory. It reads an extension folder, zip or crx on your machine and:

- maps permissions, Chrome API calls, network requests, content-script DOM reads and ~20 known SDKs (analytics, error trackers, payments, OpenAI/Anthropic/Gemini) to the store's data categories
- shows file:line evidence for every suggested checkbox
- separates data that leaves the device from data that stays local (the store only counts the former)
- drafts permission justifications and the "Other user data" text
- generates a plain privacy policy page that matches the answers

It runs fully offline with no telemetry, so the code never leaves your machine. There is also a GitHub Action with a drift check: if you add Sentry but don't update your declared answers, CI fails.

Limits, honestly: it is static analysis. It can't see what your server does, it doesn't follow data across message passing between scripts (those show up as "review"), and URLs built at runtime show up as "(dynamic)". The output is a set of suggestions to review, not a guarantee.

I tested it on Vimium, Dark Reader and Refined GitHub, which turned up a handful of false positives that are now fixed. I'd love reports of more.

    npx extdisclose scan ./my-extension
