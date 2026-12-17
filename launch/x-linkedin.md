# X

From January, every Chrome Web Store update needs new privacy answers and a privacy policy URL, even if you collect nothing

ExtDisclose reads your extension and suggests the boxes to tick, with file:line evidence

Offline, no telemetry, MIT

npx extdisclose scan ./my-extension
https://github.com/skipper-hack/extdisclose

---

# LinkedIn

New Chrome Web Store privacy rules start in January, here is a free helper

Every extension submission and update will need either the new "I do not collect any user data" box or at least one data category, plus a privacy policy URL. After a four-week transition, updates without them are blocked.

I built ExtDisclose, an open-source CLI that reads an extension's code and suggests the answers:

- which data categories to tick, with the file and line behind each one
- drafts for permission justifications and the "Other user data" explanation
- a matching privacy policy page

It runs entirely on your machine with no telemetry. It's a helper, not a guarantee, so review the output before you submit.

https://github.com/skipper-hack/extdisclose
