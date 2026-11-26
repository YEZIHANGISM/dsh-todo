# dsh-todo

[![CI](https://github.com/YEZIHANGISM/dsh-todo/actions/workflows/ci.yml/badge.svg)](https://github.com/YEZIHANGISM/dsh-todo/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

English | [中文](README.zh.md)

A personal TODO list for [DeepSeek Harness](https://github.com/deepseek-ai) (DSH), shared across conversations and workspaces.

Unlike the built-in `todo_write` tool — which is the agent's execution plan for one session — `dsh-todo` keeps **your** list: jot something down now, and it is still there in any later conversation.

## Features

- **TODO page** in the left sidebar: each item has a title and an optional multi-line description. Add, check off, reopen, delete, filter open/done, and clear finished items. **Start** opens a new conversation with the item already written into the draft.
- **Composer picker** in the message-box tool row, beside the permission control: pick a TODO and its title and description are filled into the current conversation draft. TODOs from the current conversation's workspace are listed first; items from other workspaces follow with their workspace label.
- **`todo` agent tool**: ask any conversation to add, list, update, or remove items. A TODO added from a conversation is associated with that conversation's workspace; a manually added TODO is not associated with any workspace.
- **Local-first**: one JSON file on your machine, atomic writes, no telemetry, and no runtime dependencies.
- **Bilingual**: English and Chinese UI, with a matching plugin icon and localized display metadata.

## Install

Open **Plugins → Add plugin** in DSH and enter the GitHub repository:

```
YEZIHANGISM/dsh-todo
```

or the full URL:

```
https://github.com/YEZIHANGISM/dsh-todo.git
```

After the plugin is enabled, refresh the page if the sidebar entry or composer picker do not appear. For development, point **Add plugin** at this checkout instead.

The npm package name is `@yezihangism/dsh-todo`; publishing to npm is not required to install from GitHub.

### Requirements

- DSH **0.2.2-rc.5** or newer. The plugin uses version-sensitive Host/Client contracts and has only been tested against that release.
- The **Web UI** is required for the TODO page and composer picker. The `todo` agent tool also works in profiles without the browser.
- Node.js 22.19+ or 24+ (as required by DSH).
- No build step and no runtime dependencies.

### Compatibility

| DSH release | Status |
|---|---|
| 0.2.2-rc.5 | Compatible (tested, macOS) |

Linux and Windows have not been tested.

## Usage

- **Add**: type a title (and optionally a multi-line description) on the TODO page, then press Enter in the title, `Cmd/Ctrl+Enter` in the description, or click **Add**. You can also tell the agent “记一下：把合同发给 Alice”.
- **Read**: ask “我有哪些 TODO？” or open the TODO page.
- **Finish**: tick the checkbox, or tell the agent “刚才那事做完了”.
- **Start**: click **Start** on an item for a new conversation, or pick the item in the composer to fill the current draft.

## Workspace behavior

- Manual TODOs are global: the page does not associate them with a workspace.
- A TODO added through the `todo` tool inherits the workspace of the conversation that asked for it. Sessions outside any workspace (or profiles without workspaces) leave it unassociated.
- **Start** opens the new conversation in the TODO's workspace when it has one. A manual, unassociated TODO starts in the app's current/recent workspace like any new conversation.
- The composer picker always shows every open TODO, but sorts the current conversation's workspace first; unassociated TODOs come last.

## Data and privacy

The list is one JSON file on this machine:

```
~/.dsh/dsh-todo/todos.json
```

(under `$DSH_HOME` when that is set; `DSH_TODO_FILE` overrides the path for testing).

It is written atomically and only read and written by the local Host process. The plugin makes no network requests, collects no telemetry, and registers two local `/api/dsh-todo/*` routes that are authenticated through DSH's browser connection. Records are stored with mode `0600` where the platform supports it.

## Development

```sh
npm test        # Host smoke test
npm run check   # JavaScript syntax check
```

There are no dependencies to install and no build step:

- `index.js` — Host half: JSON store, `todo` tool, authenticated Fetch routes.
- `client.js` — browser half: TODO page, composer picker, dictionaries, styles.
- `locale/` — plugin display metadata read by Plugin Manager.
- `test/smoke.mjs` — fake-context smoke test for the Host half.

A page refresh is needed after installing or changing client code; Host changes need the plugin to restart, as with any DSH bundle.

## Limitations

- One list for everything: no tags, priorities, due dates, or reminders. Use the Automation tasks (Schedule) plugin for reminders.
- Workspace association exists only for TODOs created from a conversation; manual TODOs are global by design.
- Single local user: simultaneous edits from several windows settle to the last write, and each window refreshes its view by polling while visible.
- The UI has not been visually verified on every DSH theme/viewport; reports and screenshots are welcome.

## License

[MIT](LICENSE) © 2026 YEZIHANGISM

This is a community plugin, not an official DeepSeek project.
