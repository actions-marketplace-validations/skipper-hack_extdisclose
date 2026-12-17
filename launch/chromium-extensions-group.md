# Chromium Extensions Google Group

**Subject:** Open-source helper for the January Privacy practices changes (offline, MIT)

Hi all,

With the Privacy section changes announced on 16 December (the "I do not collect any user data" option, the new "Other user data" category, and the privacy policy URL requirement), I put together an open-source CLI that suggests answers from an extension's code: https://github.com/skipper-hack/extdisclose

It maps manifest permissions, `chrome.*` API usage, network requests, content-script DOM reads and common third-party SDKs to the dashboard's data categories, shows the file and line for each suggestion, and separates on-device use from data that leaves the device. It also drafts permission justifications and a basic privacy policy. It runs entirely offline.

To be clear about scope: it is static analysis and produces suggestions for the developer to review. It does not replace reading the User Data Policy, and it can't see server-side behaviour.

Feedback on the category mapping is very welcome, especially from anyone who has been through review questions on these categories.

Thanks,
David
