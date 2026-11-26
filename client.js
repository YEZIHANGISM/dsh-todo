/**
 * dsh-todo — Client half.
 *
 * Two surfaces share one browser store, which polls the Host's authenticated
 * `/api/dsh-todo` routes: the TODO page in the main panel, and the composer
 * picker that fills a chosen TODO into the current draft.
 */
window.__ModuleLoader__.load({
  id: '@yezihangism/dsh-todo',
  factory(require) {
    const React = require('react')
    // The platform module table provides react-dom; keep a fallback so a table
    // change can never keep this plugin's page from loading.
    let createPortal = null
    try {
      const ReactDOM = require('react-dom')
      if (ReactDOM && typeof ReactDOM.createPortal === 'function') createPortal = ReactDOM.createPortal
    } catch {
      createPortal = null
    }
    const h = React.createElement
    const { useEffect, useRef, useState, useSyncExternalStore } = React

    const NS = 'dsh-todo'
    const PANEL_ID = 'todo'
    const POLL_MS = 5000

    const zh = {
      'panel': 'TODO',
      'title': 'TODO',
      'add.titlePlaceholder': '标题',
      'add.notePlaceholder': '描述（可选）',
      'add.titleAria': 'TODO 标题',
      'add.noteAria': 'TODO 描述（可选）',
      'add.button': '添加',
      'filter.open': '进行中',
      'filter.done': '已完成',
      'row.markDone': '标记完成：{title}',
      'row.markOpen': '重新打开：{title}',
      'row.start': '开始处理',
      'row.startAria': '在新会话中开始处理（只预填，不自动发送）：{title}',
      'row.delete': '删除',
      'row.deleteAria': '删除 TODO：{title}',
      'row.confirmDelete': '确认删除',
      'row.cancel': '取消',
      'empty.open': '暂无 TODO',
      'empty.done': '暂无已完成项',
      'status.loading': '正在加载…',
      'error.load': '无法读取 TODO。',
      'error.action': '这次操作没有保存，请重试。',
      'retry': '重试',
      'clear.done': '清空已完成',
      'clear.confirm': '确认清空？',
      'clear.cancel': '取消',
      'notice.duplicate': '已在清单中。',
      'picker.label': 'TODO',
      'picker.aria': '从 TODO 中选择并填入会话',
      'start.prompt': '帮我完成这个 TODO：{title}',
    }

    const en = {
      'panel': 'TODO',
      'title': 'TODO',
      'add.titlePlaceholder': 'Title',
      'add.notePlaceholder': 'Description (optional)',
      'add.titleAria': 'TODO title',
      'add.noteAria': 'TODO description (optional)',
      'add.button': 'Add',
      'filter.open': 'Open',
      'filter.done': 'Done',
      'row.markDone': 'Mark done: {title}',
      'row.markOpen': 'Reopen: {title}',
      'row.start': 'Start',
      'row.startAria': 'Start a new conversation (draft only, not sent): {title}',
      'row.delete': 'Delete',
      'row.deleteAria': 'Delete TODO: {title}',
      'row.confirmDelete': 'Confirm delete',
      'row.cancel': 'Cancel',
      'empty.open': 'No TODOs',
      'empty.done': 'Nothing completed yet',
      'status.loading': 'Loading…',
      'error.load': 'Could not load TODOs.',
      'error.action': 'That change was not saved. Try again.',
      'retry': 'Retry',
      'clear.done': 'Clear completed',
      'clear.confirm': 'Clear all completed?',
      'clear.cancel': 'Cancel',
      'notice.duplicate': 'That item is already on the list.',
      'picker.label': 'TODO',
      'picker.aria': 'Pick a TODO to fill into the conversation',
      'start.prompt': 'Help me finish this TODO: {title}',
    }

    const CSS = `
      .dst-page, .dst-page *, .dst-pickerTrigger, .dst-pickerTrigger *, .dst-pickerMenu, .dst-pickerMenu * { box-sizing: border-box; }
      .dst-page {
        --dst-inset: clamp(24px, 4vw, 48px);
        --dst-top: 28px;
        height: 100%;
        overflow-y: auto;
        padding: var(--dst-top) var(--dst-inset) 56px;
        color: var(--dsw-alias-label-primary);
      }
      @media (max-width: 767px) { .dst-page { --dst-inset: 20px; --dst-top: 20px; } }
      /* macOS hiddenInset titlebar: keep the heading below the window strip. */
      [data-platform='darwin'] .dst-page { padding-top: calc(var(--dst-top) + var(--dsh-frame-top-clearance, 0px)); }
      .dst-column { width: 100%; max-width: 760px; margin: 0 auto; display: flex; flex-direction: column; gap: 14px; }
      .dst-title { margin: 0; font-size: 20px; line-height: 28px; font-weight: 500; }
      .dst-page :focus-visible { outline: none; }
      .dst-page button:focus-visible { box-shadow: 0 0 0 2px var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); }

      .dst-addBox { display: flex; align-items: center; gap: 8px; padding: 4px 4px 4px 14px; border: 0.5px solid var(--dsw-alias-border-l4, var(--dsw-alias-border-l1)); border-radius: var(--dsw-radius-md, 10px); background: var(--dsw-alias-bg-layer-3, var(--dsw-alias-bg-layer-1)); transition: border-color .15s ease, box-shadow .15s ease; }
      .dst-addBox:focus-within { border-color: var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary)); box-shadow: inset 0 0 0 0.5px var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary)); }
      .dst-addFields { flex: 1; min-width: 0; display: flex; flex-direction: column; justify-content: center; gap: 1px; padding: 4px 0; }
      .dst-titleInput, .dst-noteInput { display: block; width: 100%; padding: 0; border: 0; outline: 0; background: transparent; color: inherit; font: inherit; }
      .dst-titleInput { font-size: 14px; line-height: 22px; font-weight: 500; }
      .dst-noteInput { min-height: 18px; max-height: 120px; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); resize: none; overflow-y: auto; }
      .dst-titleInput::placeholder, .dst-noteInput::placeholder { color: var(--dsw-alias-label-secondary); }
      @media (pointer: coarse) { .dst-titleInput, .dst-noteInput { font-size: 16px; line-height: 22px; } }
      .dst-addBtn { flex: none; align-self: center; height: 36px; min-width: 60px; padding: 0 14px; border: 0; border-radius: var(--dsw-radius-sm, 8px); background: var(--dsw-alias-button-primary-fill, var(--dsw-alias-label-primary)); color: var(--dsw-alias-label-primary-foreground, var(--dsw-alias-bg-base)); font: inherit; font-size: 13px; font-weight: 500; cursor: pointer; }
      .dst-addBtn:hover:not(:disabled) { background: var(--dsw-alias-button-primary-hover, var(--dsw-alias-button-primary-fill, var(--dsw-alias-label-primary))); }
      .dst-addBtn:disabled { opacity: .4; cursor: default; }

      .dst-tabs { display: flex; align-items: center; gap: 2px; min-height: 34px; border-bottom: 1px solid var(--dsw-alias-border-l1); }
      .dst-tab { position: relative; border: 0; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 13px; line-height: 1; padding: 9px 10px 11px; cursor: pointer; border-radius: 8px 8px 0 0; display: inline-flex; align-items: center; gap: 6px; }
      .dst-tab:hover { color: var(--dsw-alias-label-primary); }
      .dst-tab[aria-pressed="true"] { color: var(--dsw-alias-label-primary); font-weight: 500; }
      .dst-tab[aria-pressed="true"]::after { content: ""; position: absolute; left: 10px; right: 10px; bottom: -1px; height: 2px; border-radius: 2px; background: var(--dsw-alias-brand-primary); }
      .dst-tabCount { font-size: 11px; color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; }
      .dst-tabsSpacer { flex: 1; }

      .dst-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 1px; }
      .dst-row { display: flex; align-items: flex-start; gap: 8px; padding: 9px 10px; border-radius: 10px; min-height: 44px; }
      @media (hover: hover) { .dst-row:hover { background: var(--dsw-alias-interactive-bg-hover, var(--dsw-alias-bg-layer-1)); } }
      .dst-row[data-pending] { opacity: .55; }
      .dst-check { flex: none; width: 24px; height: 24px; margin: 0 0 0 -3px; padding: 0; border: 0; border-radius: 7px; background: transparent; display: grid; place-items: center; cursor: pointer; }
      .dst-check:hover .dst-checkBox { border-color: var(--dsw-alias-state-success-primary); }
      .dst-check:disabled { cursor: default; }
      .dst-checkBox { width: 18px; height: 18px; border-radius: 6px; border: 1.5px solid var(--dsw-alias-border-l2); background: transparent; color: var(--dsw-alias-bg-base); display: grid; place-items: center; transition: background .12s ease, border-color .12s ease; }
      .dst-check[aria-checked="true"] .dst-checkBox { background: var(--dsw-alias-state-success-primary); border-color: var(--dsw-alias-state-success-primary); }
      .dst-itemText { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; padding-top: 1px; }
      .dst-itemTitle { font-size: 14px; line-height: 22px; font-weight: 500; overflow-wrap: anywhere; }
      .dst-row[data-done] .dst-itemTitle { text-decoration: line-through; color: var(--dsw-alias-label-secondary); }
      .dst-itemNote { font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; white-space: pre-wrap; overflow-wrap: anywhere; }
      .dst-itemWorkspace { font-size: 11px; line-height: 16px; color: var(--dsw-alias-label-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .dst-actions { flex: none; display: flex; align-items: center; gap: 1px; margin-top: -2px; opacity: 0; transition: opacity .12s ease; }
      @media (hover: none) { .dst-actions { opacity: 1; } }
      .dst-row:hover .dst-actions, .dst-row:focus-within .dst-actions { opacity: 1; }
      .dst-link { border: 0; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; line-height: 1; padding: 7px 8px; border-radius: 6px; cursor: pointer; white-space: nowrap; }
      .dst-link:hover { background: var(--dsw-alias-interactive-bg-hover, var(--dsw-alias-bg-layer-1)); color: var(--dsw-alias-label-primary); }
      .dst-link.dst-danger { color: var(--dsw-alias-state-error-primary); }
      .dst-confirm { display: inline-flex; align-items: center; gap: 1px; }
      .dst-iconbtn { display: grid; place-items: center; width: 28px; height: 28px; border: 0; border-radius: 7px; background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer; }
      .dst-iconbtn:hover { background: var(--dsw-alias-interactive-bg-hover, var(--dsw-alias-bg-layer-1)); color: var(--dsw-alias-label-primary); }
      .dst-quiet { border: 0; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; line-height: 1; padding: 7px 8px; border-radius: 6px; cursor: pointer; white-space: nowrap; }
      .dst-quiet:hover { background: var(--dsw-alias-interactive-bg-hover, var(--dsw-alias-bg-layer-1)); color: var(--dsw-alias-label-primary); }

      .dst-empty { padding: 48px 16px; text-align: center; font-size: 13px; line-height: 20px; color: var(--dsw-alias-label-secondary); }
      .dst-loading { padding: 24px 10px; font-size: 13px; line-height: 20px; color: var(--dsw-alias-label-secondary); }
      .dst-banner { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 12px; border-radius: 10px; border: 1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 45%, transparent); color: var(--dsw-alias-state-error-primary); font-size: 13px; line-height: 1.45; }
      .dst-banner button { flex: none; }
      .dst-banner .dst-retry { border: 1px solid currentColor; background: transparent; color: inherit; font: inherit; font-size: 12px; line-height: 1; padding: 6px 10px; border-radius: 6px; cursor: pointer; }
      .dst-note { font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); padding: 0 2px; }

      .dst-pickerTrigger { display: inline-flex; align-items: center; gap: 4px; max-width: 180px; height: 28px; padding: 0 6px 0 8px; border: 0; border-radius: var(--dsw-radius-sm, 8px); background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 13px; line-height: 20px; font-weight: 500; cursor: pointer; }
      @media (hover: hover) { .dst-pickerTrigger:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); } }
      .dst-pickerTrigger:focus-visible { outline: none; box-shadow: 0 0 0 2px var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); }
      .dst-pickerTrigger:disabled { color: var(--dsw-alias-label-dimmed, var(--dsw-alias-label-secondary)); opacity: .6; cursor: default; }
      .dst-pickerIcon { display: inline-flex; flex: none; }
      .dst-pickerIcon svg { width: 14px; height: 14px; }
      .dst-pickerLabel { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      @container (max-width: 460px) { .dst-pickerLabel { display: none; } }
      .dst-pickerCount { flex: none; font-size: 11px; line-height: 16px; color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); font-variant-numeric: tabular-nums; }
      .dst-pickerChevron { display: inline-flex; flex: none; color: var(--dsw-alias-label-caption, var(--dsw-alias-label-secondary)); transition: transform .12s ease; }
      .dst-pickerChevron[data-open] { transform: rotate(180deg); }

      .dst-pickerMenu { position: fixed; z-index: 1100; display: flex; flex-direction: column; gap: 1px; padding: 4px; overflow-y: auto; border: 0; border-radius: var(--dsw-radius-lg, 12px); background: var(--dsw-menu-surface-fill, var(--dsw-alias-bg-layer-1)); backdrop-filter: var(--dsw-menu-backdrop-filter, none); --dsw-elevation-stroke-color: var(--dsw-alias-border-l1); --dsh-scrollbar-thumb: var(--dsw-alias-scrollbar-bg-l2); --dsh-scrollbar-thumb-hover: var(--dsw-alias-scrollbar-hover-l2); box-shadow: var(--dsw-elevation-prominent, var(--dsw-shadow-lv3, 0 8px 24px rgb(0 0 0 / 18%))); color: var(--dsw-alias-label-primary); }
      .dst-pickerItem { display: flex; flex-direction: column; gap: 2px; width: 100%; padding: 7px 8px; border: 0; border-radius: var(--dsw-radius-sm, 8px); background: transparent; color: inherit; text-align: left; font: inherit; cursor: pointer; }
      .dst-pickerItem:hover, .dst-pickerItem:focus-visible { background: var(--dsw-alias-interactive-bg-hover); outline: none; }
      .dst-pickerTitle { font-size: 13px; line-height: 20px; overflow-wrap: anywhere; }
      .dst-pickerNote { font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; white-space: pre-wrap; overflow-wrap: anywhere; }
      .dst-pickerWorkspace { font-size: 11px; line-height: 16px; color: var(--dsw-alias-label-secondary); }
      .dst-panelIcon { display: block; }
    `

    const CheckGlyph = () => h('svg', { width: 11, height: 11, viewBox: '0 0 16 16', 'aria-hidden': true, focusable: 'false' },
      h('path', { d: 'M3.2 8.4l3 3 6.6-7', fill: 'none', stroke: 'currentColor', strokeWidth: 2.2, strokeLinecap: 'round', strokeLinejoin: 'round' }))

    const TrashGlyph = () => h('svg', { width: 14, height: 14, viewBox: '0 0 16 16', 'aria-hidden': true, focusable: 'false' },
      h('path', { d: 'M3 4.5h10M6.5 4.5V3.2h3v1.3M4.7 4.5l.6 8.1c0 .5.4.9.9.9h3.6c.5 0 .9-.4.9-.9l.6-8.1', fill: 'none', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round' }))

    const ListGlyph = () => h('svg', { width: 18, height: 18, viewBox: '0 0 20 20', 'aria-hidden': true, focusable: 'false' },
      h('path', { d: 'M4 6h4.2M4 10h4.2M4 14h4.2', fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round' }),
      h('path', { d: 'M11.6 5.9l1.1 1.1 2.1-2.3M11.6 10l1.1 1.1 2.1-2.3', fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round' }))

    const ChevronGlyph = () => h('svg', { width: 12, height: 12, viewBox: '0 0 16 16', 'aria-hidden': true, focusable: 'false' },
      h('path', { d: 'M4 6.2L8 10l4-3.8', fill: 'none', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round' }))

    /** One observable list shared by the page and the composer picker. */
    function createStore() {
      let state = { phase: 'idle', items: [], loadFailed: false, actionFailed: false, duplicate: false }
      const listeners = new Set()
      let request = null
      let timer = null
      let chain = Promise.resolve()
      let actionTimer = null
      let duplicateTimer = null
      let counter = 0
      let generation = 0

      const publish = (patch) => {
        state = { ...state, ...patch }
        for (const listener of listeners) listener()
      }

      const read = async (url, init) => {
        const response = await fetch(url, { cache: 'no-store', credentials: 'same-origin', ...init })
        let payload = null
        try { payload = await response.json() } catch { payload = null }
        if (!response.ok || !payload || payload.ok !== true) {
          throw new Error(payload && payload.error && payload.error.message ? payload.error.message : `Request failed (${response.status})`)
        }
        return payload.value
      }

      const refresh = () => {
        if (request) return request
        if (state.phase === 'idle') publish({ phase: 'loading' })
        const at = generation
        request = read('api/dsh-todo/list')
          .then((value) => {
            if (at !== generation) return
            publish({ phase: 'ready', items: Array.isArray(value.items) ? value.items : [], loadFailed: false })
          })
          .catch(() => {
            if (at !== generation) return
            if (state.phase !== 'ready') publish({ phase: 'error', loadFailed: true })
          })
          .finally(() => { request = null })
        return request
      }

      const retry = () => {
        publish({ phase: 'loading', loadFailed: false })
        return refresh()
      }

      const clearActionFailure = () => {
        if (actionTimer !== null) clearTimeout(actionTimer)
        actionTimer = setTimeout(() => {
          actionTimer = null
          if (state.actionFailed) publish({ actionFailed: false })
        }, 4000)
      }

      const clearDuplicate = () => {
        if (duplicateTimer !== null) clearTimeout(duplicateTimer)
        duplicateTimer = setTimeout(() => {
          duplicateTimer = null
          if (state.duplicate) publish({ duplicate: false })
        }, 4000)
      }

      const optimistic = (op) => {
        if (op.op === 'add') {
          return [{
            id: `pending-${++counter}`,
            title: op.title,
            ...(op.note ? { note: op.note } : {}),
            ...(op.workspaceId ? {
              workspaceId: op.workspaceId,
              workspacePath: op.workspacePath,
              workspaceTitle: op.workspaceTitle,
            } : {}),
            done: false,
            createdAt: new Date().toISOString(),
            pending: true,
          }, ...state.items]
        }
        if (op.op === 'toggle' || op.op === 'set_done') {
          const current = state.items.find(item => item.id === op.id)
          const done = op.op === 'toggle' ? !(current && current.done) : op.done === true
          return state.items.map(item => (item.id === op.id ? { ...item, done } : item))
        }
        if (op.op === 'remove') return state.items.filter(item => item.id !== op.id)
        if (op.op === 'clear_done') return state.items.filter(item => !item.done)
        if (op.op === 'update') {
          return state.items.map(item => {
            if (item.id !== op.id) return item
            const next = { ...item }
            if (op.title !== undefined) next.title = op.title
            if (op.note !== undefined) {
              if (op.note === '') delete next.note
              else next.note = op.note
            }
            return next
          })
        }
        return state.items
      }

      const mutate = (op) => {
        const run = chain.then(async () => {
          const before = state.items
          generation += 1
          publish({ items: optimistic(op), actionFailed: false, duplicate: false })
          try {
            const value = await read('api/dsh-todo/mutate', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify(op),
            })
            // A list read issued while this write was in flight must not publish over it.
            generation += 1
            const duplicate = value.duplicate === true
            publish({
              items: Array.isArray(value.items) ? value.items : state.items,
              phase: 'ready',
              loadFailed: false,
              duplicate,
            })
            if (duplicate) clearDuplicate()
            return { ok: true, duplicate }
          } catch {
            publish({ items: before, actionFailed: true })
            clearActionFailure()
            return { ok: false, duplicate: false }
          }
        })
        chain = run.then(() => {}, () => {})
        return run
      }

      const onFocus = () => { void refresh() }
      const onVisibility = () => { if (document.visibilityState === 'visible') void refresh() }

      const start = () => {
        if (timer !== null) return
        void refresh()
        timer = setInterval(() => {
          if (document.visibilityState === 'visible') void refresh()
        }, POLL_MS)
        window.addEventListener('focus', onFocus)
        document.addEventListener('visibilitychange', onVisibility)
      }

      const stop = () => {
        if (timer === null) return
        clearInterval(timer)
        timer = null
        window.removeEventListener('focus', onFocus)
        document.removeEventListener('visibilitychange', onVisibility)
        if (actionTimer !== null) { clearTimeout(actionTimer); actionTimer = null }
        if (duplicateTimer !== null) { clearTimeout(duplicateTimer); duplicateTimer = null }
      }

      return {
        getSnapshot: () => state,
        subscribe(listener) {
          listeners.add(listener)
          if (listeners.size === 1) start()
          return () => {
            listeners.delete(listener)
            if (listeners.size === 0) stop()
          }
        },
        refresh,
        retry,
        mutate,
      }
    }

    function TodoRow({ item, workspace, confirming, triggerRef, onToggle, onStart, onAskDelete, onCancelDelete, onDelete, t }) {
      const pending = item.pending === true
      return h('li', {
        className: 'dst-row',
        'data-done': item.done ? '' : undefined,
        'data-pending': pending ? '' : undefined,
      },
        h('button', {
          type: 'button',
          role: 'checkbox',
          'aria-checked': item.done,
          'aria-label': t(item.done ? 'row.markOpen' : 'row.markDone', { title: item.title }),
          className: 'dst-check',
          disabled: pending,
          onClick: onToggle,
        }, h('span', { className: 'dst-checkBox' }, item.done ? h(CheckGlyph) : null)),
        h('span', { className: 'dst-itemText' },
          h('span', { className: 'dst-itemTitle' }, item.title),
          item.note ? h('span', { className: 'dst-itemNote', title: item.note }, item.note) : null,
          workspace ? h('span', { className: 'dst-itemWorkspace', title: workspace }, workspace) : null),
        h('div', { className: 'dst-actions' },
          !pending && !item.done && !confirming
            ? h('button', { type: 'button', className: 'dst-link', onClick: onStart, title: t('row.startAria', { title: item.title }) }, t('row.start'))
            : null,
          pending
            ? null
            : confirming
              // Cancel sits where the trash button was, so a double-click cancels instead of deleting.
              ? h('span', { className: 'dst-confirm' },
                h('button', { type: 'button', className: 'dst-link dst-danger', onClick: onDelete }, t('row.confirmDelete')),
                h('button', { type: 'button', className: 'dst-link', autoFocus: true, onClick: onCancelDelete }, t('row.cancel')))
              : h('button', {
                type: 'button',
                className: 'dst-iconbtn',
                ref: triggerRef,
                'aria-label': t('row.deleteAria', { title: item.title }),
                title: t('row.delete'),
                onClick: onAskDelete,
              }, h(TrashGlyph))))
    }

    function TodoPage({ store, onStart, useWorkspaces, t }) {
      const state = useSyncExternalStore(store.subscribe, store.getSnapshot)
      const workspaces = useWorkspaces(snapshot => snapshot.items)
      const [draftTitle, setDraftTitle] = useState('')
      const [draftNote, setDraftNote] = useState('')
      const [filter, setFilter] = useState('open')
      const [deleting, setDeleting] = useState(null)
      const [clearArmed, setClearArmed] = useState(false)
      const titleRef = useRef(null)
      const noteRef = useRef(null)
      const triggerRefs = useRef(new Map())
      const clearTriggerRef = useRef(null)
      const open = state.items.filter(item => !item.done)
      const done = state.items.filter(item => item.done)
      const visible = filter === 'open' ? open : done
      const loading = state.phase === 'idle' || state.phase === 'loading'
      const canAdd = draftTitle.trim() !== ''
      const ownerWorkspaceOf = (item) => {
        if (item.workspaceId) {
          const byId = workspaces.find(workspace => workspace.workspaceId === item.workspaceId)
          if (byId) return byId
        }
        return item.workspacePath
          ? workspaces.find(workspace => workspace.path === item.workspacePath)
          : undefined
      }

      useEffect(() => {
        setDeleting(null)
        setClearArmed(false)
      }, [filter])

      // Grow the multi-line description field up to four lines, then scroll.
      useEffect(() => {
        const node = noteRef.current
        if (!node) return
        node.style.height = 'auto'
        node.style.height = `${Math.min(node.scrollHeight, 120)}px`
      }, [draftNote])

      const submit = (event) => {
        event.preventDefault()
        const title = draftTitle.trim()
        const note = draftNote.trim()
        if (title === '') return
        const previousNote = draftNote
        setDraftTitle('')
        setDraftNote('')
        void store.mutate({
          op: 'add',
          title,
          ...(note === '' ? {} : { note }),
        }).then((result) => {
          if (result.ok) setFilter('open')
          else {
            setDraftTitle(title)
            setDraftNote(previousNote)
          }
        })
        if (titleRef.current) titleRef.current.focus()
      }

      const confirmDelete = (item) => {
        if (!deleting || deleting.id !== item.id) return
        setDeleting(null)
        void store.mutate({ op: 'remove', id: item.id })
      }

      const cancelDelete = (item) => {
        setDeleting(null)
        // Return keyboard focus to the row's trash button.
        requestAnimationFrame(() => {
          const trigger = triggerRefs.current.get(item.id)
          if (trigger) trigger.focus()
        })
      }

      const rememberTrigger = (id) => (node) => {
        if (node) triggerRefs.current.set(id, node)
        else triggerRefs.current.delete(id)
      }

      const cancelClear = () => {
        setClearArmed(false)
        requestAnimationFrame(() => {
          if (clearTriggerRef.current) clearTriggerRef.current.focus()
        })
      }

      const tabs = h('div', { className: 'dst-tabs' },
        h('button', {
          type: 'button', 'aria-pressed': filter === 'open', className: 'dst-tab',
          onClick: () => setFilter('open'),
        }, t('filter.open'), h('span', { className: 'dst-tabCount' }, String(open.length))),
        h('button', {
          type: 'button', 'aria-pressed': filter === 'done', className: 'dst-tab',
          onClick: () => setFilter('done'),
        }, t('filter.done'), h('span', { className: 'dst-tabCount' }, String(done.length))),
        h('span', { className: 'dst-tabsSpacer' }),
        done.length > 0
          ? clearArmed
            ? h('span', { className: 'dst-confirm' },
              h('button', {
                type: 'button', className: 'dst-link dst-danger',
                onClick: () => { setClearArmed(false); void store.mutate({ op: 'clear_done' }) },
              }, t('clear.confirm')),
              h('button', { type: 'button', className: 'dst-link', autoFocus: true, onClick: cancelClear }, t('clear.cancel')))
            : h('button', {
              type: 'button', className: 'dst-quiet', ref: clearTriggerRef,
              onClick: () => setClearArmed(true),
            }, t('clear.done'))
          : null)


      let body
      if (state.loadFailed) {
        body = h('div', { className: 'dst-banner', role: 'alert' },
          h('span', null, t('error.load')),
          h('button', { type: 'button', className: 'dst-retry', onClick: () => { void store.retry() } }, t('retry')))
      } else {
        body = h(React.Fragment, null,
          state.duplicate ? h('div', { className: 'dst-note', role: 'status' }, t('notice.duplicate')) : null,
          state.actionFailed
            ? h('div', { className: 'dst-banner', role: 'alert' }, h('span', null, t('error.action')))
            : null,
          tabs,
          loading && state.items.length === 0
            ? h('div', { className: 'dst-loading', role: 'status' }, t('status.loading'))
            : visible.length === 0
              ? h('div', { className: 'dst-empty' }, filter === 'open' ? t('empty.open') : t('empty.done'))
              : h('ul', { className: 'dst-list', role: 'list' }, visible.map(item => {
                const owner = ownerWorkspaceOf(item)
                return h(TodoRow, {
                  key: item.id,
                  item,
                  t,
                  workspace: owner ? owner.title : item.workspaceTitle || null,
                  confirming: deleting !== null && deleting.id === item.id,
                  triggerRef: rememberTrigger(item.id),
                  onToggle: () => { void store.mutate({ op: 'toggle', id: item.id }) },
                  onStart: () => onStart(item, owner ? owner.workspaceId : undefined),
                  onAskDelete: () => setDeleting({ id: item.id }),
                  onCancelDelete: () => cancelDelete(item),
                  onDelete: () => confirmDelete(item),
                })
              })))
      }

      return h('div', { className: 'dst-page' },
        h('style', null, CSS),
        h('div', { className: 'dst-column' },
          h('h1', { className: 'dst-title' }, t('title')),
          state.loadFailed ? null : h('form', { className: 'dst-addBox', onSubmit: submit },
            h('div', { className: 'dst-addFields' },
              h('input', {
                ref: titleRef,
                className: 'dst-titleInput',
                value: draftTitle,
                maxLength: 200,
                enterKeyHint: 'done',
                placeholder: t('add.titlePlaceholder'),
                'aria-label': t('add.titleAria'),
                onChange: event => setDraftTitle(event.target.value),
              }),
              h('textarea', {
                ref: noteRef,
                className: 'dst-noteInput',
                value: draftNote,
                rows: 1,
                maxLength: 1000,
                placeholder: t('add.notePlaceholder'),
                'aria-label': t('add.noteAria'),
                onChange: event => setDraftNote(event.target.value),
                onKeyDown: (event) => {
                  if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                    event.preventDefault()
                    submit(event)
                  }
                },
              })),
            h('button', { type: 'submit', className: 'dst-addBtn', disabled: !canAdd }, t('add.button'))),
          body))
    }

    function TodoPicker({ store, inputActions, useInput, useWorkspaces, sessionId, t }) {
      const state = useSyncExternalStore(store.subscribe, store.getSnapshot)
      const workspaces = useWorkspaces(snapshot => snapshot.items)
      const phase = useInput(snapshot => snapshot.phase)
      const draftEmpty = useInput(snapshot => snapshot.draft.trim() === '')
      const [open, setOpen] = useState(false)
      const [rect, setRect] = useState(null)
      const triggerRef = useRef(null)
      const menuRef = useRef(null)
      const openItems = state.items.filter(item => !item.done)
      const currentWorkspace = workspaces.find(workspace => workspace.sessionIds.includes(sessionId))
      const currentWorkspaceId = currentWorkspace ? currentWorkspace.workspaceId : undefined
      // TODOs from this conversation's workspace come first; then other workspaces; then unassociated ones.
      const rank = item => currentWorkspaceId !== undefined && item.workspaceId === currentWorkspaceId
        ? 0
        : item.workspaceId ? 1 : 2
      const ordered = openItems
        .map((item, index) => ({ item, index }))
        .sort((left, right) => rank(left.item) - rank(right.item) || left.index - right.index)
        .map(entry => entry.item)
      const workspaceTagOf = (item) => {
        if (!item.workspaceId) return null
        if (currentWorkspaceId !== undefined && item.workspaceId === currentWorkspaceId) return null
        const workspace = workspaces.find(candidate => candidate.workspaceId === item.workspaceId)
        return workspace ? workspace.title : item.workspaceTitle || null
      }
      // `claimed` still accepts edits so a TODO can fill a claimed command's arguments.
      const disabled = phase === 'adjudicating' || phase === 'submitting' || phase === 'sending'

      useEffect(() => {
        if (!open) return
        const close = () => setOpen(false)
        const onPointerDown = (event) => {
          if (menuRef.current && menuRef.current.contains(event.target)) return
          if (triggerRef.current && triggerRef.current.contains(event.target)) return
          close()
        }
        const onKeyDown = (event) => {
          if (event.key !== 'Escape') return
          event.preventDefault()
          close()
          if (triggerRef.current) triggerRef.current.focus()
        }
        const onResize = () => close()
        document.addEventListener('mousedown', onPointerDown, true)
        document.addEventListener('keydown', onKeyDown)
        window.addEventListener('resize', onResize)
        return () => {
          document.removeEventListener('mousedown', onPointerDown, true)
          document.removeEventListener('keydown', onKeyDown)
          window.removeEventListener('resize', onResize)
        }
      }, [open])

      useEffect(() => {
        if (!open) return
        const frame = requestAnimationFrame(() => {
          const first = menuRef.current && menuRef.current.querySelector('button[role="menuitem"]')
          if (first) first.focus()
        })
        return () => cancelAnimationFrame(frame)
      }, [open])

      // The picker disappears when nothing is left to pick, or when the composer locks.
      useEffect(() => {
        if (open && openItems.length === 0) setOpen(false)
      }, [open, openItems.length])
      useEffect(() => {
        if (disabled) setOpen(false)
      }, [disabled])

      if (openItems.length === 0) return null

      const toggle = () => {
        if (disabled) return
        if (open) {
          setOpen(false)
          return
        }
        const trigger = triggerRef.current
        if (!trigger) return
        setRect(trigger.getBoundingClientRect())
        setOpen(true)
      }

      const choose = (item) => {
        if (disabled) return
        const text = item.note ? `${item.title}\n\n${item.note}` : item.title
        let filled = true
        if (draftEmpty) {
          inputActions.setDraft(text)
        } else {
          // The draft already has content: append instead of replacing it.
          filled = inputActions.insertText(`\n\n${text}`, inputActions.captureInsertion())
          if (!filled) filled = inputActions.insertText(`\n\n${text}`, inputActions.captureInsertion())
        }
        // A refused insertion (locked or stale editor) keeps the menu open for another try.
        if (!filled) return
        setOpen(false)
        if (triggerRef.current) triggerRef.current.focus()
      }

      let menu = null
      if (open && rect) {
        const width = Math.min(340, window.innerWidth - 24)
        const left = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12))
        const spaceAbove = Math.max(0, rect.top - 16)
        const spaceBelow = Math.max(0, window.innerHeight - rect.bottom - 16)
        const above = spaceAbove >= spaceBelow
        const maxHeight = Math.min(320, above ? spaceAbove : spaceBelow)
        const style = above
          ? { left, width, bottom: window.innerHeight - rect.top + 8, maxHeight }
          : { left, width, top: rect.bottom + 8, maxHeight }
        const panel = h('div', {
          ref: menuRef,
          className: 'dst-pickerMenu',
          'data-menu-material': '',
          role: 'menu',
          'aria-label': t('picker.aria'),
          style,
          onKeyDown: (event) => {
            if (event.key === 'Tab') { setOpen(false); return }
            if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
            event.preventDefault()
            const rows = Array.from(menuRef.current ? menuRef.current.querySelectorAll('button[role="menuitem"]') : [])
            if (rows.length === 0) return
            const index = rows.indexOf(document.activeElement)
            const next = event.key === 'ArrowDown' ? Math.min(rows.length - 1, index + 1) : Math.max(0, index <= 0 ? 0 : index - 1)
            rows[next].focus()
          },
        }, ordered.map((item) => {
          const workspace = workspaceTagOf(item)
          return h('button', {
            key: item.id,
            type: 'button',
            role: 'menuitem',
            className: 'dst-pickerItem',
            onClick: () => choose(item),
          },
          h('span', { className: 'dst-pickerTitle' }, item.title),
          item.note ? h('span', { className: 'dst-pickerNote', title: item.note }, item.note) : null,
          workspace ? h('span', { className: 'dst-pickerWorkspace' }, workspace) : null)
        }))
        menu = createPortal ? createPortal(panel, document.body) : panel
      }

      return h(React.Fragment, null,
        h('style', null, CSS),
        h('button', {
          ref: triggerRef,
          type: 'button',
          className: 'dst-pickerTrigger',
          'aria-haspopup': 'menu',
          'aria-expanded': open,
          disabled,
          title: t('picker.aria'),
          onClick: toggle,
          onKeyDown: (event) => { if (open && event.key === 'Tab') setOpen(false) },
        },
        h('span', { className: 'dst-pickerIcon' }, h(ListGlyph)),
        h('span', { className: 'dst-pickerLabel' }, t('picker.label')),
        h('span', { className: 'dst-pickerCount' }, String(openItems.length)),
        h('span', { className: 'dst-pickerChevron', 'data-open': open ? '' : undefined }, h(ChevronGlyph))),
        menu)
    }

    function TodoPanelIcon({ size }) {
      return h('svg', {
        className: 'dst-panelIcon',
        width: size,
        height: size,
        viewBox: '0 0 36 36',
        'aria-hidden': true,
        focusable: 'false',
      },
      h('rect', { x: 7.25, y: 5.25, width: 21.5, height: 25.5, rx: 4.6, fill: 'none', stroke: 'currentColor', strokeWidth: 2.1 }),
      h('path', { d: 'M12.9 12.3l2 2 3.5-3.7', fill: 'none', stroke: 'currentColor', strokeWidth: 2.1, strokeLinecap: 'round', strokeLinejoin: 'round' }),
      h('path', { d: 'M12.9 20.6h10.2M12.9 25.2h6.9', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', opacity: '.55' }))
    }

    return {
      inject: ['slots', 'locale', 'uiWorkspace'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, 'zh', zh), 'dsh-todo: zh dictionary')
        ctx.effect(() => ctx.locale.register(NS, 'en', en), 'dsh-todo: en dictionary')
        const t = ctx.locale.bind(NS)
        const store = createStore()

        const onStart = (item, workspaceId) => {
          const prompt = item.note
            ? `${t('start.prompt', { title: item.title })}\n\n${item.note}`
            : t('start.prompt', { title: item.title })
          ctx.uiWorkspace.startSession(workspaceId, { prompt, whenDraftExists: 'append' })
        }

        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: PANEL_ID,
          order: 5,
          locale: NS,
          label: () => t('panel'),
        }, TodoPanelIcon))

        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: PANEL_ID,
          locale: NS,
          inject: () => ({ store, onStart, t }),
        }, TodoPage))

        ctx.slots.inject('conversation.input.left', () => ctx.slots.register({
          name: 'conversation.input.left',
          id: 'dsh-todo-picker',
          order: 10,
          locale: NS,
          inject: () => ({ store, t }),
        }, TodoPicker))
      },
    }
  },
})
