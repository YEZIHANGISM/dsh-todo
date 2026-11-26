# Contributing

Thanks for taking a look at `@yezihangism/dsh-todo`.

## Development

Requires Node.js 22.19+ (or 24+) and a DeepSeek Harness installation with the Web UI.

```sh
npm test        # Host smoke test (no install step needed)
npm run check   # JavaScript syntax check
```

There are no runtime dependencies and no build step: `index.js` is the Host half and `client.js` is loaded by the DSH Client module system.

To try a change locally, open **Plugins → Add plugin** in DSH and point it at this checkout. After editing client code, refresh the page (or restart Harness when Host code changes).

## Pull requests

- Keep the Host tool/API contract and the `~/.dsh/dsh-todo/todos.json` data path stable unless the change explicitly migrates data.
- Run `npm test` and `npm run check` before opening a PR.
- Describe the user-visible change and the DSH version you tested with.
- The plugin targets DSH 0.2.2-rc.5 and uses version-sensitive Host/Client contracts; mention if you tested another release.

## Issues

Please include the DSH version, your OS, and whether the problem is in the TODO page, the composer picker, or the agent tool.
