# r/chrome_extensions

**Title:** I made a free, offline tool that fills in the new Chrome Web Store privacy answers from your code

**Body:**

If you publish extensions, you probably saw that from January every update needs either the new "I do not collect any user data" checkbox or at least one data category, plus a privacy policy URL, even if you collect nothing. Updates get blocked after a four-week transition.

I wrote ExtDisclose to help with that. Point it at your extension folder (or zip/crx):

    npx extdisclose scan ./my-extension

You get:

- a "tick these in the Privacy tab" checklist, with the file and line behind each suggestion
- drafts for each permission justification and the single-purpose field
- an "Other user data" draft when something leaves the device that fits no category
- a simple privacy policy page (HTML + Markdown) you can host on GitHub Pages

It runs offline, no telemetry, your code stays on your machine. MIT licensed.

It is a helper, not a guarantee: it reads code statically, so review everything before you submit. If it gets something wrong on your extension, please open an issue with a small snippet. That's the fastest way to improve the rules.

https://github.com/skipper-hack/extdisclose
