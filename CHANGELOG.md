# Changelog

## 0.1.0 — 2026-11-26

Initial release.

- TODO page in the left sidebar with a title and an optional multi-line description.
- Composer picker that fills a chosen TODO into the current conversation draft; TODOs from the current workspace are listed first.
- `todo` agent tool for add / list / update / remove / clear_done.
- TODOs created from a conversation inherit that conversation's workspace; manually created TODOs are global.
- Local JSON store with atomic writes and automatic migration from the first `text`-only format.
- English and Chinese display metadata and an original icon.
- No runtime dependencies and no build step.
