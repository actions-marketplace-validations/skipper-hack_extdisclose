# Security policy

## Supported versions

The latest release on npm gets security fixes.

## Reporting a vulnerability

Please do not open a public issue. Use [GitHub private vulnerability reporting](https://github.com/skipper-hack/extdisclose/security/advisories/new) for this repository. You will get an answer within 7 days.

ExtDisclose parses untrusted input (extension code, zip and crx files). Bugs in that area, such as path traversal when unpacking an archive or a crash on crafted input, are in scope.
