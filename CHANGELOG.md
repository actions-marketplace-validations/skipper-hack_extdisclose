# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Fixed

- Correct singular and plural wording in the terminal summary and reports ("1 file scanned", not "1 files scanned").

## [0.1.1] - 2026-12-17

### Changed

- GitHub Action: updated `actions/setup-node` and `actions/upload-artifact` to v7 (Node.js 24), which removes the "Node.js 20 is deprecated" warning in your workflow runs. Automatic package-manager caching is turned off so the Action never touches caching in your repo. Requires GitHub Actions runner 2.327.1 or newer (already the case on GitHub-hosted runners).
- CI: updated `actions/checkout` and `actions/setup-node` to v7.

The scanner itself is unchanged from 0.1.0.

## [0.1.0] - 2026-12-17

First release.

### Added

- `extdisclose scan` for folders, `.zip` and `.crx` (CRX2 and CRX3), Manifest V2 and V3.
- Manifest rules for permissions, host permissions, content scripts and `oauth2`, mapped to the Chrome Web Store data categories.
- AST scan for network sinks, Chrome APIs, content-script DOM reads and keystroke listeners, with same-file linking of reads to sends.
- Detection of 20 SDKs and APIs, including analytics, error tracking, session replay, payments and AI providers.
- Outputs: `report.md`, `report.json`, `store-answers.md`, `privacy-policy.html`, `privacy-policy.md`.
- `extdisclose.config.json` with ignores, overrides and a `declared` drift check.
- `--fail-on`, `--ignore`, `--deep`, `--quiet`, `--format`, and policy placeholders (`--name`, `--email`, `--website`).
- GitHub Action with job summary and report artifact.

[Unreleased]: https://github.com/skipper-hack/extdisclose/compare/v0.1.1...HEAD
[0.1.1]: https://github.com/skipper-hack/extdisclose/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/skipper-hack/extdisclose/releases/tag/v0.1.0
