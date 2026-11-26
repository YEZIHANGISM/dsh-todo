/**
 * Offline smoke test for the Host half: a fake Cordis context captures the tool
 * definition and the Fetch routes, then drives the real store through both.
 * Run with `node test/smoke.mjs` from the package directory.
 */
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const dir = await mkdtemp(join(tmpdir(), 'dsh-todo-smoke-'))
const file = join(dir, 'todos.json')
process.env.DSH_TODO_FILE = file

const { apply } = await import('../index.js')

let tool
const routes = new Map()
const ctx = {
  tools: { register(definition) { tool = definition; return () => {} } },
  get() { return undefined },
  inject(_deps, callback) {
    callback({
      get(name) {
        if (name !== 'connection') return undefined
        return { fetch: { register(route) { routes.set(route.path, route); return async () => {} } } }
      },
      effect(effect) { effect() },
    })
  },
}

apply(ctx)
assert.ok(tool, 'tool registered')
assert.equal(routes.size, 2, 'both routes registered')

const call = (args, exec) => tool.execute(args, exec)
const list = async (filter = 'all') => (await call({ action: 'list', filter })).items

const first = await call({ action: 'add', title: '  买牛奶  ', note: '低温\n两盒' })
assert.match(first.message, /Added TODO: 买牛奶/)
assert.equal(first.items.length, 1)
assert.equal(first.items[0].note, '低温\n两盒')
const id = first.items[0].id

const duplicate = await call({ action: 'add', title: '买牛奶' })
assert.match(duplicate.message, /Already on the list/)
assert.equal((await list()).length, 1)

const addedRender = tool.output.render({ action: 'add' }, first)
assert.equal(addedRender.length, 1)
assert.doesNotMatch(addedRender[0].text, /- \[/)

const listed = await call({ action: 'list', filter: 'open' })
assert.match(listed.message, /1 match, 1 open of 1 total/)
const listedForModel = tool.output.render({ action: 'list' }, listed)
assert.match(listedForModel[0].text, /- \[ \] 买牛奶/)
assert.match(listedForModel[0].text, /低温/)
assert.match(listedForModel[0].text, /两盒/)

const toggled = await call({ action: 'update', id: id.slice(0, 8), done: true })
assert.match(toggled.message, /Completed TODO: 买牛奶/)
assert.equal((await list('open')).length, 0)
assert.equal((await list('done')).length, 1)

const renamed = await call({ action: 'update', id, title: '买燕麦奶' })
assert.match(renamed.message, /Updated TODO: 买燕麦奶/)
const renoted = await call({ action: 'update', id, note: '无糖\n大包装' })
assert.equal(renoted.items[0].note, '无糖\n大包装')
const clearedNote = await call({ action: 'update', id, note: '' })
assert.equal(clearedNote.items[0].note, undefined)

const routeList = routes.get('/api/dsh-todo/list')
const routeMutate = routes.get('/api/dsh-todo/mutate')
const readResponse = await routeList.fetch(new Request('http://localhost/api/dsh-todo/list'))
const readBody = await readResponse.json()
assert.equal(readBody.ok, true)
assert.equal(readBody.value.items.length, 1)

const toggleResponse = await routeMutate.fetch(new Request('http://localhost/api/dsh-todo/mutate', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ op: 'toggle', id }),
}))
const toggleBody = await toggleResponse.json()
assert.equal(toggleBody.ok, true)
assert.equal(toggleBody.value.items[0].done, false)

const addResponse = await routeMutate.fetch(new Request('http://localhost/api/dsh-todo/mutate', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({
    op: 'add',
    title: '写周报',
    note: '第一行\n第二行',
    workspaceId: 'ws-1',
    workspacePath: '/tmp/project-a',
    workspaceTitle: '项目 A',
  }),
}))
const addBody = await addResponse.json()
assert.equal(addBody.value.items.length, 2)
assert.equal(addBody.value.items[0].note, '第一行\n第二行')
assert.equal(addBody.value.items[0].workspaceId, 'ws-1')
assert.equal(addBody.value.items[0].workspacePath, '/tmp/project-a')
assert.equal(addBody.value.items[0].workspaceTitle, '项目 A')

const duplicateResponse = await routeMutate.fetch(new Request('http://localhost/api/dsh-todo/mutate', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ op: 'add', title: '写周报', workspaceId: 'ws-1' }),
}))
const duplicateBody = await duplicateResponse.json()
assert.equal(duplicateBody.value.duplicate, true)
assert.equal(duplicateBody.value.items.length, 2)

// The same title is allowed in another workspace (or unassociated).
const crossResponse = await routeMutate.fetch(new Request('http://localhost/api/dsh-todo/mutate', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ op: 'add', title: '写周报' }),
}))
const crossBody = await crossResponse.json()
assert.equal(crossBody.value.duplicate, false)
assert.equal(crossBody.value.items.length, 3)
const crossItem = crossBody.value.items.find(item => item.title === '写周报' && !item.workspaceId)
await call({ action: 'remove', id: crossItem.id })

await call({ action: 'update', id, done: true })
const cleared = await call({ action: 'clear_done' })
assert.match(cleared.message, /Cleared 1 completed TODO/)
assert.equal(cleared.items.length, 1)

await call({ action: 'remove', id: cleared.items[0].id })
assert.equal((await list()).length, 0)

const bad = await routeMutate.fetch(new Request('http://localhost/api/dsh-todo/mutate', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ op: 'nope' }),
}))
assert.equal(bad.status, 400)

const stored = JSON.parse(await readFile(file, 'utf8'))
assert.equal(stored.version, 2)
assert.deepEqual(stored.items, [])

await assert.rejects(() => call({ action: 'remove', id: 'zzzz' }))
await assert.rejects(() => call({ action: 'add' }))
await assert.rejects(() => call({ action: 'update', id }))

// A version-1 record written with `text` is read back as a title.
const legacyDir = await mkdtemp(join(tmpdir(), 'dsh-todo-legacy-'))
const legacyFile = join(legacyDir, 'todos.json')
await writeFile(legacyFile, JSON.stringify({
  version: 1,
  items: [{ id: 'legacy-id-1', text: '旧标题', done: false, createdAt: '2026-01-01T00:00:00.000Z' }],
}), 'utf8')
process.env.DSH_TODO_FILE = legacyFile
let legacyTool
apply({
  tools: { register(definition) { legacyTool = definition; return () => {} } },
  get() { return undefined },
  inject(_deps, callback) { callback({ get() { return undefined }, effect(effect) { effect() } }) },
})
const legacyList = await legacyTool.execute({ action: 'list' })
assert.equal(legacyList.items[0].title, '旧标题')
assert.equal(legacyList.items[0].text, undefined)

// A TODO added through a conversation inherits that conversation's workspace.
const convDir = await mkdtemp(join(tmpdir(), 'dsh-todo-conv-'))
process.env.DSH_TODO_FILE = join(convDir, 'todos.json')
let convTool
apply({
  tools: { register(definition) { convTool = definition; return () => {} } },
  get(name) {
    if (name === 'workingDirectory') return { get: session => session.cwd }
    if (name === 'workspaceRegistry') {
      return {
        async resolveByPath(path) {
          return path === '/work/project-a'
            ? { id: 'ws-a', path: '/work/project-a', title: 'Project A' }
            : undefined
        },
        list() {
          return [{ id: 'ws-a', path: '/work/project-a', title: 'Project A', sessionIds: [] }]
        },
      }
    }
    return undefined
  },
  inject(_deps, callback) { callback({ get() { return undefined }, effect(effect) { effect() } }) },
})
const convAdded = await convTool.execute(
  { action: 'add', title: '会话里的 TODO' },
  { agent: { session: { cwd: '/work/project-a' } } },
)
assert.equal(convAdded.items[0].workspaceId, 'ws-a')
assert.equal(convAdded.items[0].workspacePath, '/work/project-a')
assert.equal(convAdded.items[0].workspaceTitle, 'Project A')

const convNested = await convTool.execute(
  { action: 'add', title: '子目录里的 TODO' },
  { agent: { session: { cwd: '/work/project-a/sub' } } },
)
const nestedItem = convNested.items.find(item => item.title === '子目录里的 TODO')
assert.equal(nestedItem.workspaceId, undefined)

await rm(dir, { recursive: true, force: true })
await rm(legacyDir, { recursive: true, force: true })
await rm(convDir, { recursive: true, force: true })
console.log('smoke ok')
