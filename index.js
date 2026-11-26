/**
 * dsh-todo — Host half.
 *
 * One durable personal TODO list lives in a JSON file on this machine. The
 * model-facing `todo` tool and the exact Fetch routes used by the Web page call
 * the same store, so the list the agent edits and the list a person sees can
 * never disagree.
 *
 * The Fetch routes are registered on `ctx.connection`, the authenticated
 * browser channel: only the owner browser cookie reaches them, and the client
 * calls them under the page's own base path.
 */

import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { homedir } from 'node:os'
import { randomUUID } from 'node:crypto'

export const name = 'dsh-todo'
export const inject = ['tools']

const API_LIST = '/api/dsh-todo/list'
const API_MUTATE = '/api/dsh-todo/mutate'
const MAX_TITLE = 200
const MAX_NOTE = 1000
const MAX_ITEMS = 500
const FILE_VERSION = 2

/** Absolute path of the durable list. `DSH_TODO_FILE` overrides it for tests. */
function dataFile() {
  if (process.env.DSH_TODO_FILE) return process.env.DSH_TODO_FILE
  const home = process.env.DSH_HOME || join(homedir(), '.dsh')
  return join(home, 'dsh-todo', 'todos.json')
}

function nowIso() {
  return new Date().toISOString()
}

function clip(value, max) {
  return value.length > max ? value.slice(0, max) : value
}

/** Normalize a required title, or return null when it is empty. */
function normalizeTitle(value) {
  if (typeof value !== 'string') return null
  const title = value.replace(/\s+/g, ' ').trim()
  if (title === '') return null
  return clip(title, MAX_TITLE)
}

/** Preserve a stored title without imposing the new-item cap on legacy records. */
function storedTitle(value) {
  if (typeof value !== 'string') return null
  const title = value.replace(/\s+/g, ' ').trim()
  if (title === '') return null
  return clip(title, MAX_NOTE)
}

/** Normalize an optional multi-line description; an empty string clears it. */
function normalizeNote(value) {
  if (typeof value !== 'string') return undefined
  const note = value
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map(line => line.trimEnd())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return note === '' ? undefined : clip(note, MAX_NOTE)
}

/** Normalize a workspace association supplied by the browser. */
function normalizeWorkspace(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return undefined
  const id = typeof input.id === 'string' ? input.id.trim() : ''
  if (id === '') return undefined
  const workspace = { id: clip(id, 200) }
  if (typeof input.path === 'string' && input.path.trim() !== '') workspace.path = clip(input.path.trim(), 2000)
  if (typeof input.title === 'string' && input.title.trim() !== '') workspace.title = clip(input.title.trim(), 200)
  return workspace
}

/** Rebuild one stored record, dropping anything malformed and migrating `text`. */
function reviveItem(raw) {
  if (!raw || typeof raw !== 'object') return null
  if (typeof raw.id !== 'string' || raw.id === '') return null
  const source = typeof raw.title === 'string' ? raw.title : typeof raw.text === 'string' ? raw.text : null
  if (source === null) return null
  const title = storedTitle(source)
  if (title === null) return null
  const createdAt = typeof raw.createdAt === 'string' ? raw.createdAt : nowIso()
  const item = { id: raw.id, title, done: raw.done === true, createdAt }
  const note = normalizeNote(raw.note)
  if (note !== undefined) item.note = note
  if (typeof raw.workspaceId === 'string' && raw.workspaceId !== '') item.workspaceId = raw.workspaceId
  if (typeof raw.workspacePath === 'string' && raw.workspacePath !== '') item.workspacePath = raw.workspacePath
  if (typeof raw.workspaceTitle === 'string' && raw.workspaceTitle !== '') item.workspaceTitle = raw.workspaceTitle
  if (item.done && typeof raw.doneAt === 'string') item.doneAt = raw.doneAt
  return item
}

/**
 * Display order for every caller: open items newest first, then finished items
 * newest completion first. Records are copied so callers cannot mutate the file
 * cache by accident.
 */
function displayItems(items) {
  const open = []
  const done = []
  for (const item of items) (item.done ? done : open).push(item)
  open.sort((left, right) => right.createdAt.localeCompare(left.createdAt))
  done.sort((left, right) => (right.doneAt ?? right.createdAt).localeCompare(left.doneAt ?? left.createdAt))
  return [...open, ...done].map(item => ({ ...item }))
}

function failure(message) {
  return { ok: false, error: { message } }
}

/** One durable list shared by the tool and the browser routes. */
function createStore(file) {
  let items = null
  let reading = null
  let writes = Promise.resolve()

  async function readFromDisk() {
    let text
    try {
      text = await readFile(file, 'utf8')
    } catch (error) {
      if (error && error.code === 'ENOENT') return []
      throw error
    }
    let parsed
    try {
      parsed = JSON.parse(text)
    } catch (error) {
      // Preserve the unreadable file instead of overwriting it on the next write.
      await rename(file, `${file}.corrupt-${Date.now()}`).catch(() => {})
      return []
    }
    const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.items) ? parsed.items : []
    const revived = []
    for (const raw of list) {
      const item = reviveItem(raw)
      if (item) revived.push(item)
    }
    return revived
  }

  async function ensureRead() {
    if (items !== null) return items
    if (reading === null) {
      reading = readFromDisk()
        .then((list) => {
          if (items === null) items = list.slice(0, MAX_ITEMS)
          return items
        })
        .finally(() => { reading = null })
    }
    return reading
  }

  async function persist(next) {
    await mkdir(dirname(file), { recursive: true })
    const temporary = `${file}.${process.pid}.tmp`
    const body = JSON.stringify({ version: FILE_VERSION, items: next }, null, 2)
    await writeFile(temporary, body, { encoding: 'utf8', mode: 0o600 })
    await rename(temporary, file)
    items = next
  }

  /**
   * Serialize every mutation on one chain, then persist before answering. A
   * rejected write leaves the in-memory list unchanged.
   */
  function mutate(change) {
    const run = writes.then(async () => {
      const current = await ensureRead()
      const outcome = change(current.slice(), nowIso(), randomUUID)
      if (!outcome || !outcome.next) return outcome
      const next = outcome.next.slice(0, MAX_ITEMS)
      await persist(next)
      return { ...outcome, items: displayItems(next) }
    })
    writes = run.then(() => {}, () => {})
    return run
  }

  function find(ref) {
    if (typeof ref !== 'string') return undefined
    const needle = ref.trim().toLowerCase()
    if (needle === '') return undefined
    const exact = items?.find(item => item.id.toLowerCase() === needle)
    if (exact) return exact
    if (needle.length < 4) return undefined
    const matches = items?.filter(item => item.id.toLowerCase().startsWith(needle)) ?? []
    return matches.length === 1 ? matches[0] : undefined
  }

  return {
    async read() {
      return displayItems(await ensureRead())
    },
    async lookup(ref) {
      await ensureRead()
      return find(ref)
    },
    add(title, note, workspace) {
      return mutate((current, at, id) => {
        const normalized = normalizeTitle(title)
        if (normalized === null) return failure('`title` must be a non-empty string')
        const normalizedWorkspace = normalizeWorkspace(workspace)
        const workspaceId = normalizedWorkspace === undefined ? undefined : normalizedWorkspace.id
        const duplicate = current.find(item => !item.done
          && item.title.toLowerCase() === normalized.toLowerCase()
          && (item.workspaceId ?? undefined) === workspaceId)
        if (duplicate) {
          return { ok: true, message: `Already on the list: ${duplicate.title}`, items: displayItems(current), duplicate: true }
        }
        if (current.length >= MAX_ITEMS) {
          return failure(`The list is full (${MAX_ITEMS} items). Remove some items first.`)
        }
        const item = { id: id(), title: normalized, done: false, createdAt: at }
        const normalizedNote = normalizeNote(note)
        if (normalizedNote !== undefined) item.note = normalizedNote
        if (normalizedWorkspace !== undefined) {
          item.workspaceId = normalizedWorkspace.id
          if (normalizedWorkspace.path !== undefined) item.workspacePath = normalizedWorkspace.path
          if (normalizedWorkspace.title !== undefined) item.workspaceTitle = normalizedWorkspace.title
        }
        return { ok: true, message: `Added TODO: ${normalized}`, next: [...current, item] }
      })
    },
    setDone(ref, done) {
      return mutate((current, at) => {
        const item = find(ref)
        if (!item) return failure(`No TODO matches id "${String(ref)}"`)
        if (item.done === done) {
          return { ok: true, message: `${done ? 'Already completed' : 'Already open'}: ${item.title}`, items: displayItems(current) }
        }
        const next = current.map(candidate => {
          if (candidate.id !== item.id) return candidate
          if (done) return { ...candidate, done: true, doneAt: at }
          const reopened = { ...candidate, done: false }
          delete reopened.doneAt
          return reopened
        })
        return { ok: true, message: `${done ? 'Completed' : 'Reopened'} TODO: ${item.title}`, next }
      })
    },
    edit(ref, change) {
      return mutate((current) => {
        const item = find(ref)
        if (!item) return failure(`No TODO matches id "${String(ref)}"`)
        const nextItem = { ...item }
        if (change.title !== undefined) {
          const normalized = normalizeTitle(change.title)
          if (normalized === null) return failure('`title` must be a non-empty string')
          nextItem.title = normalized
        }
        if (change.note !== undefined) {
          const normalizedNote = normalizeNote(change.note)
          if (normalizedNote === undefined) delete nextItem.note
          else nextItem.note = normalizedNote
        }
        const next = current.map(candidate => (candidate.id === item.id ? nextItem : candidate))
        return { ok: true, message: `Updated TODO: ${nextItem.title}`, next }
      })
    },
    remove(ref) {
      return mutate((current) => {
        const item = find(ref)
        if (!item) return failure(`No TODO matches id "${String(ref)}"`)
        return {
          ok: true,
          message: `Removed TODO: ${item.title}`,
          next: current.filter(candidate => candidate.id !== item.id),
        }
      })
    },
    clearDone() {
      return mutate((current) => {
        const removed = current.filter(item => item.done).length
        if (removed === 0) return { ok: true, message: 'No completed TODOs to clear', items: displayItems(current) }
        return {
          ok: true,
          message: `Cleared ${removed} completed TODO${removed === 1 ? '' : 's'}`,
          next: current.filter(item => !item.done),
        }
      })
    },
  }
}

function renderChecklist(items, limit = 40) {
  const lines = []
  for (const item of items.slice(0, limit)) {
    const workspace = item.workspaceTitle ? ` · ${item.workspaceTitle}` : ''
    lines.push(`- [${item.done ? 'x' : ' '}] ${item.title} [${item.id.slice(0, 8)}]${workspace}`)
    if (item.note) {
      const note = item.note.length > 300 ? `${item.note.slice(0, 300)}…` : item.note
      for (const line of note.split('\n')) lines.push(`  ${line}`)
    }
  }
  if (items.length > limit) lines.push(`… ${items.length - limit} more`)
  return lines.join('\n')
}

function textBlock(text) {
  return [{ type: 'text', text }]
}

const OUTPUT_ITEM_SCHEMA = {
  type: 'object',
  properties: {
    id: { type: 'string' },
    title: { type: 'string' },
    note: { type: 'string' },
    done: { type: 'boolean' },
    createdAt: { type: 'string' },
    doneAt: { type: 'string' },
    workspaceId: { type: 'string' },
    workspacePath: { type: 'string' },
    workspaceTitle: { type: 'string' },
  },
  required: ['id', 'title', 'done', 'createdAt'],
}

/** Model-facing tool: the user's own list, not the agent's `todo_write` plan. */
/** The workspace that owns the calling Agent's session, when the profile has one. */
async function workspaceOf(ctx, agent) {
  if (!agent || !agent.session) return undefined
  const registry = ctx.get('workspaceRegistry')
  if (!registry) return undefined
  try {
    const sessionId = agent.session.id
    const member = registry.list().find(workspace => workspace.sessionIds.includes(sessionId))
    if (member) return { id: member.id, path: member.path, title: member.title }
    // A freshly attached session may not be listed yet; its root directory still names the workspace.
    const working = ctx.get('workingDirectory')
    if (!working) return undefined
    const directory = working.get(agent.session)
    if (!directory) return undefined
    const exact = await registry.resolveByPath(directory)
    if (!exact) return undefined
    return { id: exact.id, path: exact.path, title: exact.title }
  } catch {
    return undefined
  }
}

function registerTodoTool(ctx, store) {
  ctx.tools.register({
    name: 'todo',
    description: [
      "Manage the user's personal TODO list: one list shared by every conversation and workspace.",
      'Each TODO has a title and an optional note (a short description with context).',
      'Use `add` when the user asks to note, remember, or add something to their TODOs (for example "记一下…" or "add a TODO to…").',
      'Use `list` when the user asks what is on the list or what is left.',
      'Use `update` to change a title or note, or mark an item done or open, `remove` to delete one item, and `clear_done` to delete every finished item.',
      'Call `list` first when you need ids; an id may be passed whole or as a unique prefix of at least four characters.',
      'A TODO added from a conversation is associated with that conversation\'s workspace automatically.',
      'This is the user\'s own list, not `todo_write`; never use it for your in-turn execution plan.',
    ].join(' '),
    parameters: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['add', 'list', 'update', 'remove', 'clear_done'],
          description: 'Operation to perform.',
        },
        title: {
          type: 'string',
          description: 'TODO title for `add`, or the new title for `update`.',
        },
        note: {
          type: 'string',
          description: 'Optional description with context for `add`, or the replacement description for `update`. An empty string clears it.',
        },
        id: {
          type: 'string',
          description: 'TODO id, or a unique id prefix of at least four characters, for `update` and `remove`.',
        },
        done: {
          type: 'boolean',
          description: 'For `update`: true marks the item completed, false reopens it.',
        },
        filter: {
          type: 'string',
          enum: ['open', 'done', 'all'],
          description: 'For `list`: which items to return. Defaults to all.',
        },
      },
      required: ['action'],
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          message: { type: 'string' },
          items: { type: 'array', items: OUTPUT_ITEM_SCHEMA },
        },
        required: ['message', 'items'],
      },
      render(args, value) {
        const message = typeof value.message === 'string' ? value.message : ''
        const items = Array.isArray(value.items) ? value.items : []
        if (args && args.action === 'list') {
          return textBlock(`${message}\n\n${items.length === 0 ? 'No items match.' : renderChecklist(items)}`)
        }
        return textBlock(message)
      },
    },
    // Every action either reads or mutates one durable list, so calls may not overlap.
    isConcurrencySafe: () => false,
    async execute(args, exec) {
      const action = args?.action
      let result
      if (action === 'add') {
        // A TODO added from a conversation belongs to that conversation's workspace.
        result = await store.add(args?.title, args?.note, await workspaceOf(ctx, exec?.agent))
      } else if (action === 'list') {
        const filter = args?.filter ?? 'all'
        if (filter !== 'open' && filter !== 'done' && filter !== 'all') {
          throw new Error('`filter` must be one of: open, done, all')
        }
        const items = await store.read()
        const selected = filter === 'open' ? items.filter(item => !item.done) : filter === 'done' ? items.filter(item => item.done) : items
        const openCount = items.filter(item => !item.done).length
        const capped = selected.slice(0, 60)
        return {
          message: `${selected.length} match, ${openCount} open of ${items.length} total${selected.length > capped.length ? ' (first 60 shown)' : ''}.`,
          items: capped,
        }
      } else if (action === 'update') {
        if (typeof args?.id !== 'string' || args.id.trim() === '') throw new Error('`id` is required for update')
        if (args?.done !== undefined && typeof args.done !== 'boolean') throw new Error('`done` must be a boolean')
        if (args?.title === undefined && args?.note === undefined && args?.done === undefined) {
          throw new Error('Provide `title`, `note`, `done`, or a combination for update')
        }
        if (args.title !== undefined || args.note !== undefined) {
          result = await store.edit(args.id, { title: args.title, note: args.note })
          if (!result.ok) throw new Error(result.error.message)
        }
        if (args.done !== undefined) {
          result = await store.setDone(args.id, args.done)
          if (!result.ok) throw new Error(result.error.message)
        }
      } else if (action === 'remove') {
        if (typeof args?.id !== 'string' || args.id.trim() === '') throw new Error('`id` is required for remove')
        result = await store.remove(args.id)
      } else if (action === 'clear_done') {
        result = await store.clearDone()
      } else {
        throw new Error('`action` must be one of: add, list, update, remove, clear_done')
      }
      if (!result.ok) throw new Error(result.error.message)
      return { message: result.message, items: (result.items ?? []).slice(0, 60) }
    },
  })
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  })
}

async function applyBody(store, body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: { message: 'body must be a JSON object' } }
  }
  const op = body.op
  if (op === 'add') {
    return store.add(body.title, body.note, normalizeWorkspace({
      id: body.workspaceId,
      path: body.workspacePath,
      title: body.workspaceTitle,
    }))
  }
  if (op === 'toggle') {
    const target = await store.lookup(body.id)
    if (!target) return failure(`No TODO matches id "${String(body.id)}"`)
    return store.setDone(body.id, !target.done)
  }
  if (op === 'set_done') return store.setDone(body.id, body.done === true)
  if (op === 'update') return store.edit(body.id, { title: body.title, note: body.note })
  if (op === 'remove') return store.remove(body.id)
  if (op === 'clear_done') return store.clearDone()
  return { ok: false, error: { message: `unknown op: ${String(op)}` } }
}

function registerRoutes(ctx, store) {
  ctx.inject(['connection'], (child) => {
    const connection = child.get('connection')
    if (!connection) return

    child.effect(() => connection.fetch.register({
      path: API_LIST,
      methods: ['GET'],
      requestBody: 'buffered',
      async fetch() {
        try {
          const items = await store.read()
          return jsonResponse({ ok: true, value: { items } })
        } catch (error) {
          return jsonResponse({ ok: false, error: { message: `Could not read TODOs: ${String(error?.message ?? error)}` } }, 500)
        }
      },
    }), 'dsh-todo: list route')

    child.effect(() => connection.fetch.register({
      path: API_MUTATE,
      methods: ['POST'],
      requestBody: 'buffered',
      async fetch(request) {
        let body
        try {
          body = await request.json()
        } catch {
          return jsonResponse({ ok: false, error: { message: 'body is not JSON' } }, 400)
        }
        try {
          const result = await applyBody(store, body)
          if (!result.ok) return jsonResponse({ ok: false, error: { message: result.error.message } }, 400)
          const items = result.items ?? await store.read()
          return jsonResponse({ ok: true, value: { items, message: result.message, duplicate: result.duplicate === true } })
        } catch (error) {
          return jsonResponse({ ok: false, error: { message: `Could not update TODOs: ${String(error?.message ?? error)}` } }, 500)
        }
      },
    }), 'dsh-todo: mutate route')
  })
}

export function apply(ctx) {
  const store = createStore(dataFile())
  registerTodoTool(ctx, store)
  registerRoutes(ctx, store)
}
