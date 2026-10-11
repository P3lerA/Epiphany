// Shared state and helpers, the picture grid and its selection, filters and search, projects; starts the page. Loaded first:
// motion.js, piles.js, preview.js, settings.js follow and share its globals.

const $ = s => document.querySelector(s)
const esc = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`) // into HTML, text or attribute (a tag can be "<3")
let s, projects, items
const save = () => api.setSettings(s)

// Day-grouped image grid, newest first. Used by Lobby (all projects) and Projects (one).
const day = t => new Date(t).toLocaleDateString()
const groupIn = (root, t, front) => {
  const d = day(t)
  let g = root.querySelector(`[data-day="${d}"]`)
  if (!g) {
    g = document.createElement('div')
    g.dataset.day = d
    g.innerHTML = `<h3>${d}</h3><div class="grid"></div>`
    root[front ? 'prepend' : 'append'](g)
  }
  return g.lastElementChild
}
const add = (root, item, front) => {
  const grid = groupIn(root, item.time, front)
  const img = new Image()
  img.onload = () => { // rises in once; a CSS animation would replay whenever a filter or the piles hide and show it again
    img.classList.add('in')
    if (!calm.matches && !img.getAnimations().length) play(img, [{ opacity: 0, transform: 'translateY(8px) scale(.98)' }, {}], { duration: 350, delay: 100 + Math.random() * 200, easing: EASE, fill: 'backwards' }) // cached thumbs all land in the same frame; a little scatter reads as one-by-one. Not while a swap moves or holds it: a print landing on it already shows it
  }
  img.src = item.thumb || item.url
  img.loading = 'lazy'
  img.decoding = 'async'
  img.title = item.src
  grid[front ? 'prepend' : 'append'](img)
  decorate(img, item) // in its grid: hide asks whether it is the Lobby's
}
const decorate = (img, item) => {
  img.item = item
  img.onclick = e => e.shiftKey ? select(img, e) : toggling(e) ? null : preview(item, img.closest('section')) // Ctrl toggles on press, see paint
  img.oncontextmenu = () => api.menu(sel.has(item.file) ? items.filter(i => sel.has(i.file)) : [item]) // the selection it is in, or itself
  img.dataset.file = item.file
  img.dataset.q = `${item.artist || ''} ${item.character || ''} ${item.copyright || ''} ${item.tags || ''}`.toLowerCase()
  img.names = new Set(namesOf(item)) // for a search's whole names
  img.dataset.site = item.site
  if (item.ai) img.dataset.ai = 1
  img.dataset.rating = item.rating || 'e' // unrated (no booru match yet) is treated as explicit by the filter
  img.dataset.tagged = item.tagged || 'none'
  hide(img)
}

// Selection: Ctrl-click toggles, Ctrl-drag paints, Shift-click extends from the last toggle, Ctrl+A takes every visible picture, Esc clears.
// Cmd on macOS, where Ctrl-click is a right-click.
const sel = new Set()
const toggling = e => e.metaKey || e.ctrlKey && !navigator.platform.startsWith('Mac')
let anchor
const selUI = $('#selection')
let grid // the grid page on show; while Settings is up, the one shown last: piles, filters and pulls still act on it
const page = () => grid = location.hash === '#projects' ? pgrid : location.hash === '#lobby' || !grid ? $('#lobby') : grid
addEventListener('hashchange', page) // noted as it shows, asked or not
const scroller = () => page().closest('section')
const shown = root => [...root.querySelectorAll('.grid img')].filter(i => !i.hidden)
const visible = () => shown(page())
const drawSel = () => {
  document.querySelectorAll('.grid img').forEach(i => i.classList.toggle('sel', sel.has(i.dataset.file)))
  selUI.hidden = !sel.size
  selUI.firstElementChild.textContent = sel.size + ' selected'
}
const select = (img, e) => {
  const f = img.dataset.file
  if (e.shiftKey && anchor) {
    const imgs = visible(), a = imgs.findIndex(i => i.dataset.file === anchor), b = imgs.indexOf(img)
    imgs.slice(Math.min(a, b), Math.max(a, b) + 1).forEach(i => sel.add(i.dataset.file))
  } else { sel.has(f) ? sel.delete(f) : sel.add(f); anchor = f }
  drawSel()
}
// Ctrl-drag: every picture the pointer passes over takes the state the first one got.
let paint = null
addEventListener('mousedown', e => {
  paint = null
  const img = e.target.closest?.('.grid img')
  if (!img || e.button || e.shiftKey || !toggling(e)) return
  e.preventDefault() // no image drag-out while painting
  select(img, e)
  paint = sel.has(img.dataset.file)
})
addEventListener('mouseover', e => {
  const img = e.target.closest?.('.grid img')
  if (paint === null || !img) return
  if (!(e.buttons & 1)) return paint = null // released outside the window
  paint ? sel.add(img.dataset.file) : sel.delete(img.dataset.file)
  drawSel()
})
addEventListener('keydown', e => {
  if (dlg.open || e.target.matches?.('input, textarea')) return
  if ((e.ctrlKey || e.metaKey) && e.key === 'a') { e.preventDefault(); if (!piling) { visible().forEach(i => sel.add(i.dataset.file)); drawSel() } } // the piles hide the grid it would select
  if (e.key === 'Escape' && sel.size) { sel.clear(); drawSel() }
})
// Dropped on the window or pasted (Ctrl+V): files from the file manager are imported (copied there, they come as the page's files,
// every one with its path; Electron's own clipboard has only the first), text (a link, a share line, a path) goes to main.js
// (paste). Text dropped or pasted in a box is the box's.
const bring = d => {
  const paths = [...d.files].map(f => api.pathOf(f)).filter(Boolean) // a browser's picture can come as a file with no path: its link then
  if (paths.length) return api.importFiles(paths)
  api.paste({ text: d.getData('text/plain') || d.getData('text/uri-list'), html: d.getData('text/html') })
}
addEventListener('paste', e => { if (!dlg.open && !e.target.matches?.('input, textarea')) bring(e.clipboardData) })
// A picture dragged within the page is no drop; without preventDefault, Chromium opens a dropped file in the app's place.
let dragging = false
const theirs = e => e.target.matches?.('input, textarea') && !e.dataTransfer.types.includes('Files')
addEventListener('dragstart', () => dragging = true)
addEventListener('dragend', () => dragging = false)
addEventListener('dragover', e => theirs(e) || e.preventDefault()) // a box's own dragover places its caret
addEventListener('drop', e => {
  if (theirs(e)) return
  e.preventDefault()
  if (!dragging) bring(e.dataTransfer)
})
selUI.querySelector('.clear').onclick = () => { sel.clear(); drawSel() }
selUI.querySelector('.lookup').onclick = () => api.lookupAll(items.filter(i => sel.has(i.file))) // booru-pulled ones just re-render their caption
selUI.querySelector('.tag').onclick = () => api.tag(items.filter(i => sel.has(i.file)))
// Right-click > Edit > a field: one line where the menu was, what they all share filled in, the library's names to pick from.
// Enter writes it to every one of them; Esc or a click away leaves them be. Add tags: empty, added to what each has.
const editUI = $('#edit'), editIn = editUI.querySelector('input'), hints = editUI.querySelector('ul')
let menuAt = [0, 0], editing, choices = [], hi = -1
addEventListener('contextmenu', e => menuAt = [e.clientX, e.clientY])
const names = v => (v || '').split(', ').map(t => t.replace(/^@/, '').replace(/_/g, ' ')).filter(Boolean)
api.onEdit(e => {
  editing = e
  const now = new Set(e.items.map(i => names(i[e.field]).join(', ')))
  editIn.value = now.size === 1 && !e.add ? [...now][0] : ''
  editIn.placeholder = e.options ? e.label : `${e.label}, comma-separated`
  choices = e.options ?? [...new Set(items.flatMap(i => names(i[e.field])))].sort()
  editUI.style.left = Math.min(menuAt[0], innerWidth - 340) + 'px'
  editUI.style.top = Math.min(menuAt[1], innerHeight - 56) + 'px'
  editUI.classList.toggle('up', menuAt[1] > innerHeight / 2)
  editUI.showPopover()
  editIn.select()
  suggest(!editIn.value) // an empty box offers them all
})
// The names the piece being typed (after the last comma) could be, not yet in the box. Our list: a datalist's can't be styled.
const suggest = (all = true) => {
  const typed = editIn.value.split(',').map(t => t.trim()), piece = typed.pop().toLowerCase()
  const list = all ? choices.filter(c => c.toLowerCase().includes(piece) && c.toLowerCase() !== piece && !typed.includes(c)).slice(0, 8) : []
  hi = -1
  hints.replaceChildren(...list.map(c => Object.assign(document.createElement('li'), { textContent: c, onmousedown: e => { e.preventDefault(); take(c) } })))
}
const take = c => { editIn.value = [...editIn.value.split(',').slice(0, -1).map(t => t.trim()), c].join(', '); suggest() }
editIn.oninput = () => suggest()
editIn.onkeydown = e => {
  const li = hints.children
  if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && li.length) {
    e.preventDefault()
    hi = e.key === 'ArrowDown' ? Math.min(hi + 1, li.length - 1) : Math.max(hi - 1, -1)
    ;[...li].forEach((x, i) => x.classList.toggle('on', i === hi))
  } else if (e.key === 'Enter' && hi >= 0) { e.preventDefault(); take(li[hi].textContent) } // Enter on a name picks it; otherwise it writes
}
editUI.onsubmit = e => { e.preventDefault(); editing.add ? api.addTags(editing.items, editIn.value) : api.setField(editing.items, editing.field, editIn.value); editUI.hidePopover() }
// Pending: no tags yet (none), or close matches waiting for a pick (unsure). A pill that toggles the pending filter.
const pending = t => t === 'none' || t === 'unsure'
const pendingUI = $('#pending')
const drawPending = () => {
  const n = items.filter(i => pending(i.tagged)).length
  pendingUI.hidden = !n
  pendingUI.textContent = n + ' pending'
  pendingUI.classList.toggle('on', F.tagged === 'pending')
  // Nothing left pending (the last one tagged or picked): the empty page says so for a moment, in the face's place, then the
  // filter lets go. After this redraw, not inside it: it may run within a swap.
  if (!n && F.tagged === 'pending') setTimeout(() => {
    if (F.tagged !== 'pending' || items.some(i => pending(i.tagged))) return
    Object.assign(page().dataset, { face: 'No pending!', say: '' }) // face() picks a face again once pictures show
    setTimeout(() => { if (F.tagged === 'pending') swap(() => { pendingOff(); saveF(); applyFilters(); explain() }) }, 800)
  })
}
// The pill shows every pending picture: the search and the other filters step aside, and come back when it goes off (a click,
// or none left). Safe mode keeps Rating.
let aside = null
const pendingOn = () => {
  aside = { F: { ...F }, q: search.value, scope: scope.value }
  Object.assign(F, { ai: true, site: '', q: '', tagged: 'pending' }, safe === null && { rating: '' })
  search.value = ''
  drawInputs()
}
const pendingOff = () => {
  if (aside) { Object.assign(F, aside.F); search.value = aside.q; scope.value = aside.scope; aside = null } else F.tagged = ''
  drawInputs()
}
pendingUI.onclick = () => swap(() => { F.tagged === 'pending' ? pendingOff() : pendingOn(); saveF(); applyFilters(); explain() })

// View filters: never touch files, only what is shown. Kept per machine.
const F = JSON.parse(localStorage.filters || '{"ai":true,"rating":"","tagged":"","site":"","q":""}')
const filters = $('#filters')
// Safe mode (Settings > General, or -safe at launch): Rating locked on General; the rating saved before stays saved for when it's off.
let safe = null, safeCli = false // that saved rating, while locked; launched with -safe (Settings can't turn it off)
const ratingUI = filters.querySelector('[data-name=rating]'), ratingTip = ratingUI.title
const setSafe = on => {
  if (on === (safe !== null)) return
  if (on) { safe = F.rating; F.rating = 'g' } else { F.rating = safe; safe = null }
  ratingUI.inert = on
  ratingUI.title = on ? 'Safe mode' : ratingTip
}
const saveF = () => localStorage.filters = JSON.stringify({ ...F, q: '', ...safe !== null && { rating: safe } }) // the search box is not remembered
// A segment's filter: its choice, or '!' and the choice for everything but (right-click). A picture of no known rating is in none.
const passes = (f, is) => !f || (f[0] === '!' ? !is(f.slice(1)) : is(f))
// Piles' '!' kind: the pictures with none of it (no series...). Several choices (Ctrl in Statistics): any of them. Rating's are letters (gs), the others' comma-separated.
// The Lobby leaves out the projects Show in Lobby is off for (lobbyToggle).
const hide = img => img.hidden = !!((!F.ai && img.dataset.ai) || (s.hideInLobby.includes(img.item.project) && img.closest('#lobby')) || !passes(F.rating, v => !!img.dataset.rating && v.includes(img.dataset.rating)) || !passes(F.tagged, v => v.split(',').some(x => x === 'pending' ? pending(img.dataset.tagged) : img.dataset.tagged === x)) || (F.piles?.[0] === '!' && img.item[F.piles.slice(1)]) || (F.site && !F.site.split(',').includes(source(img.dataset.site))) || (F.q && !(Q().names.every(n => img.names.has(n)) && Q().text.every(t => img.dataset.q.includes(t)))))
const applyFilters = () => {
  document.querySelectorAll('.grid img').forEach(hide)
  filters.querySelectorAll('.seg').forEach(seg => seg.querySelectorAll('button').forEach(b => { const f = F[seg.dataset.name] || ''; b.classList.toggle('on', b.value === f); b.classList.toggle('not', f === '!' + b.value) }))
  if (piling) drawPiles(page())
  changed()
  if (!F.ai || F.site) filters.querySelector('details').open = true // a filter at work is never folded away
  $('.filter-toggle').classList.toggle('on', Object.entries(F).some(([k, v]) => k === 'ai' ? !v : (k !== 'piles' || v[0] === '!') && v)) // a kind of pile hides nothing; none of it does
}
// A source is one of the sites Settings lists (settings.js); any other (a right-click save's host) is 'other', listed last.
const source = site => SITES.includes(site) ? site : 'other'
const drawSites = () => {
  const sel = filters.querySelector('[name=site]')
  sel.innerHTML = '<option value="">All sources</option>' + [...new Set(items.map(i => i.site).filter(Boolean).map(source))].sort((a, b) => (a === 'other') - (b === 'other') || a.localeCompare(b))
    .map(x => `<option ${x === F.site ? 'selected' : ''}>${x}</option>`).join('') + (F.site?.includes(',') ? `<option value="${F.site}" selected>${F.site.replace(/,/g, ', ')}</option>` : '') // several, from Statistics
}
// Search box: on Enter, local scope filters the grid; a site scope opens that site's search in the browser.
const search = $('.search input'), scope = $('.search select')
const localQ = () => { F.q = scope.value ? '' : search.value.trim().toLowerCase().replace(/ /g, '_'); applyFilters(); explain() }
// What the search asks: comma-separated pieces, all of them. A piece that is a name in the library is that whole name; any other
// (one being typed) is looked for anywhere in the names.
const namesOf = item => [item.artist, item.character, item.copyright, item.tags].flatMap(v => (v || '').split(', ')).map(t => t.replace(/^@/, '').toLowerCase())
let asks = {}
const Q = () => {
  if (asks.q === F.q) return asks
  const known = new Set(items.flatMap(namesOf)), pieces = F.q.split(',').map(p => p.replace(/^_+|_+$/g, '')).filter(Boolean)
  return asks = { q: F.q, names: pieces.filter(p => known.has(p)), text: pieces.filter(p => !known.has(p)) }
}
// What is typed applies on Enter (as a site's search goes), or as a scope is chosen, the box cleared or a name picked: half a word
// filters nothing. Filter changes move the pictures, see swap.
const applyQ = () => swap(() => { localQ(); backToPiles() })
scope.onchange = applyQ
$('.search .clear-q').onclick = () => { search.value = ''; applyQ(); search.focus() }
// local, the search engine (Settings > General), the other sites in use.
const drawScope = () => api.searchSites().then(names => {
  scope.innerHTML = '<option value="">local</option>' + [s.engine, ...names.filter(n => s.sites.includes(n) && n !== s.engine)].map(n => `<option>${n}</option>`).join('')
})
// A word in Japanese, Chinese or Korean being typed (初音, 双马尾): danbooru's tags for it over the box, most used first (main.js
// tagsFor); local, only the ones in the library. Arrows and Enter, or a click, put one in the word's place.
const saidUI = $('#said'), CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u
let saying = 0, sayHi = -1, sayAfter
const sayTake = tag => {
  search.value = [...search.value.split(',').slice(0, -1).map(t => t.trim()), tag.replace(/_/g, ' ')].join(', ')
  saidUI.hidePopover()
  applyQ()
}
const askSaid = () => {
  const word = search.value.split(',').at(-1).trim(), n = ++saying
  if (!CJK.test(word)) return saidUI.hidePopover()
  api.tagsFor(word).then(list => {
    if (n !== saying) return // typed on meanwhile
    const have = !scope.value && new Set(items.flatMap(namesOf).map(x => x.replace(/ /g, '_')))
    list = list.filter(c => !have || have.has(c.tag)).slice(0, 8)
    sayHi = -1
    saidUI.replaceChildren(...list.map(({ tag, said }) => {
      const li = document.createElement('li')
      li.append(tag.replace(/_/g, ' '), Object.assign(document.createElement('small'), { textContent: said }))
      li.onmousedown = e => { e.preventDefault(); sayTake(tag) } // the box keeps the focus
      li.dataset.tag = tag
      return li
    }))
    saidUI.togglePopover(!!list.length && document.activeElement === search)
  })
}
search.addEventListener('input', e => { clearTimeout(sayAfter); if (!e.isComposing) sayAfter = setTimeout(askSaid, 200) })
search.addEventListener('compositionend', askSaid) // an IME's word, committed
search.addEventListener('blur', () => saidUI.hidePopover())
scope.addEventListener('change', askSaid)
search.onkeydown = e => {
  if (e.isComposing) return // the IME's arrows and Enter
  const li = saidUI.matches(':popover-open') ? saidUI.children : []
  if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && li.length) {
    e.preventDefault()
    sayHi = e.key === 'ArrowDown' ? Math.min(sayHi + 1, li.length - 1) : Math.max(sayHi - 1, -1)
    ;[...li].forEach((x, i) => x.classList.toggle('on', i === sayHi))
  } else if (e.key === 'Enter' && li[sayHi]) { e.preventDefault(); sayTake(li[sayHi].dataset.tag) } // a highlight only while the list is open; no search event then
  else if (e.key === 'Escape' && li.length) { e.preventDefault(); e.stopPropagation(); saidUI.hidePopover() } // the list goes, the box keeps its text
}
// type=search's own: Enter, or Esc clearing the box.
search.addEventListener('search', () => scope.value ? search.value.trim() && api.search(scope.value, search.value.trim()).catch(() => {}) : applyQ())
const drawInputs = () => filters.querySelectorAll('input').forEach(i => i.checked = F[i.name])
drawInputs()
// A segment's choice clicked again goes off: none chosen means any (piles: by tags). Choosing a kind of pile shows the piles.
// Right-click on Rating or Tags: everything but it (General: s, q, e; Sensitive, which reaches down to General: q, e); on a kind of
// pile: the pictures with none of it, on the grid, or piled by tags.
filters.querySelectorAll('.seg').forEach(seg => {
  const choose = (e, v) => { if (e.target.tagName === 'BUTTON' && !seg.inert) swap(() => {
    const k = seg.dataset.name
    F[k] = F[k] === v ? '' : v
    saveF(); applyFilters()
    if (k === 'piles' && F.piles && F.piles[0] !== '!' && !piling) setPiling(true)
  }) }
  seg.onclick = e => choose(e, e.target.value)
  seg.oncontextmenu = e => choose(e, '!' + e.target.value)
})
// Right-click the filter button: everything it lights up for goes off, the search too (Safe mode keeps Rating).
$('.filter-toggle').oncontextmenu = () => swap(() => {
  Object.assign(F, { ai: true, tagged: '', site: '', q: '' })
  if (F.piles?.[0] === '!') F.piles = '' // none of a kind hides; a kind of pile is how they show, and stays
  if (safe === null) F.rating = ''; else safe = ''
  search.value = ''
  drawInputs()
  saveF(); applyFilters(); explain()
})
filters.onchange = e => swap(() => { F[e.target.name] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; saveF(); applyFilters() })
const render = (root, list) => { root.innerHTML = ''; list.forEach(i => add(root, i)); if (root.classList.contains('piling')) drawPiles(root); changed() }
// Everything drawn from the library or from what is on show, redrawn after any change to either: the pending pill, the source list,
// the empty face, the foot. New ones go here. (The piles follow through applyFilters in a swap, or refreshPiles after a pull.)
const changed = () => { if (!items) return; drawPending(); drawSites(); face(); tally(); buildAhead(); dispatchEvent(new Event('library')) } // library: the instruments listen
// The Lobby's foot (style.css): what is on show, every filter applied. The grid: its pictures and the distinct tags they carry;
// piles: the pictures in them (one with no tag is in none) and the piles.
const plural = (n, w) => `${n.toLocaleString()} ${w}${n === 1 ? '' : 's'}`
const tally = () => {
  const lobby = $('#lobby'), piles = lobby.classList.contains('piling') && lobby.querySelector(':scope > .piles')
  const imgs = piles ? [...piles.shows] : shown(lobby)
  const tags = piles ? piles.children.length : new Set(imgs.flatMap(i => i.item.tags?.split(', ') ?? []).filter(Boolean)).size
  if (imgs.length) lobby.dataset.tally = `${plural(imgs.length, 'image')}, ${plural(tags, 'tag')}`
  else delete lobby.dataset.tally
}
// Nothing on show (no pictures yet, a search that finds none, no piles): a face in the middle, no words (style.css). Picked anew
// while it is hidden, so each time it comes up it is another one.
const face = () => { for (const r of [$('#lobby'), pgrid]) if (!r.dataset.face || r.querySelector(r.classList.contains('piling') ? '.pile' : '.grid img:not([hidden])')) { r.dataset.face = anyOf(FACES); delete r.dataset.say } }

// Projects: sidebar picks the active project (where pulls land) and shows its grid. One the Lobby leaves out reads faint.
const plist = $('#plist'), pgrid = $('#pgrid')
const drawProjects = force => {
  plist.innerHTML = projects.map(p => `<a href="#projects" data-p="${esc(p)}"${p === s.project ? ' class="on" title="New pictures land here"' : ''}>${esc(p)}</a>`).join('')
    + '<input placeholder="New project" spellcheck="false"><button>Open folder</button>'
  plist.querySelectorAll('a').forEach(a => a.classList.toggle('away', s.hideInLobby.includes(a.dataset.p)))
  if (force || pgrid.dataset.p !== s.project) { pgrid.dataset.p = s.project; render(pgrid, items.filter(i => i.project === s.project)) } // redrawing the same grid would only replay the fade-in
}
const openProject = p => { s.project = p; save(); drawProjects(); location.hash = '#projects' }
// Open folder: any folder as a project, its pictures where they are (main.js). Main wrote the settings: s is read anew, not saved over.
// The library read anew, after main.js moved it about (a folder opened, the old layout moved over).
const reread = async () => {
  ;[items, projects, s] = await Promise.all([api.list().then(l => l.sort((a, b) => b.time.localeCompare(a.time))), api.projects(), api.getSettings()])
  render($('#lobby'), items); applyFilters(); drawProjects(true)
}
const openFolder = d => api.openFolder(d).then(async name => { if (name) { await reread(); openProject(name) } })
plist.onclick = e => { if (e.target.dataset.p) openProject(e.target.dataset.p); else if (e.target.tagName === 'BUTTON') openFolder() }
plist.oncontextmenu = e => { if (e.target.dataset.p) api.projectMenu(e.target.dataset.p) }
// Right-click > Show in Lobby (main.js projectMenu): the Lobby leaves a project's pictures out, or takes them back.
const lobbyToggle = name => { s.hideInLobby = s.hideInLobby.includes(name) ? s.hideInLobby.filter(p => p !== name) : [...s.hideInLobby, name]; save(); applyFilters(); drawProjects() }
api.onLobbyToggle(lobbyToggle)
api.onProjectRemoved(async name => {
  items = items.filter(i => i.project !== name)
  document.querySelectorAll('.grid img').forEach(i => { if (i.item.project === name) { sel.delete(i.dataset.file); i.remove() } })
  drawSel(); changed()
  ;[projects, s] = await Promise.all([api.projects(), api.getSettings()])
  drawProjects(true)
  refreshPiles()
})
plist.onkeydown = e => {
  const v = e.target.value?.trim()
  if (e.key !== 'Enter' || !v || projects.includes(v)) return
  api.newProject(v).then(() => { projects.push(v); openProject(v) })
}

// Once every script is in: an IPC answer can land between two of them, before piles.js has run.
addEventListener('DOMContentLoaded', () => Promise.all([api.list(), api.projects(), api.getSettings(), api.profiles(), api.safe()]).then(([list, ps, settings, profiles, cli]) => {
  safeCli = cli
  setSafe(cli || !!settings.safe) // before anything shows
  items = list.sort((a, b) => b.time.localeCompare(a.time))
  projects = ps
  s = settings
  render($('#lobby'), items)
  drawProjects()
  drawScope()
  applyFilters()
  settingsUI(profiles)
}))
api.onOpenProject(openProject)
// They come in bursts (Add tags or Move to on hundreds of pictures, a pull): what is drawn from the whole library, once it has passed.
let redraw
const later = () => { clearTimeout(redraw); redraw = setTimeout(() => { drawSel(); changed(); refreshPiles() }, 50) }
const tiles = file => document.querySelectorAll(`.grid img[data-file="${CSS.escape(file)}"]`)
api.onRemoved(file => {
  items = items.filter(i => i.file !== file)
  sel.delete(file)
  tiles(file).forEach(i => i.remove())
  later()
})
// Same picture, fresher facts, over what it had: tags looked up ('saved'; a shared one there already comes as its file), or the
// preview's own caption (setCaption's answer, preview.js).
const fresher = i => {
  const k = items.findIndex(x => x.file === i.file); i = items[k] = { ...items[k], ...i }
  tiles(i.file).forEach(img => decorate(img, i))
  later()
  return i
}
api.onSaved(i => {
  if (i.replace) { i = fresher(i); if (dlg.open && cur.file === i.file) preview(i); return }
  items.unshift(i)
  add($('#lobby'), i, true)
  if (i.project === s.project) add(pgrid, i, true)
  later()
})

// Lobby has no title of its own: a random line is the title. Click for another. While the search is one tag of the library, its
// danbooru explanation is the title instead, and a click opens its wiki.
const h1 = $('h1 .t-lobby')
let line = '', explained = '', asked = '', showing = ''
const title = text => {
  if (showing === text) return // what it is fading to: mid-fade the old text still shows
  showing = text
  h1.getAnimations().forEach(a => a.cancel())
  if (calm.matches) return h1.textContent = h1.title = text
  h1.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, easing: 'ease-in' }).onfinish = () => { // not play(): a swap would take it for one of its fliers
    h1.textContent = h1.title = text
    h1.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: EASE })
  }
}
const explain = () => {
  const t = Q().names.length === 1 && !Q().text.length ? Q().names[0] : '' // one name; a word being typed is not a tag
  asked = t // before any return: a late answer for the last tag must not land
  if (t === explained) return
  if (!t) { explained = ''; return title(line) }
  api.tagWiki(t).then(text => { if (asked !== t) return; explained = text ? t : ''; title(text || line) })
}
const quote = () => api.quote().then(q => { if (q === null) return; line = q; if (!explained) title(line) }) // null: unreachable, the last one stays
h1.onclick = () => explained ? api.open(`https://danbooru.donmai.us/wiki_pages/${encodeURIComponent(explained)}`) : quote()
addEventListener('DOMContentLoaded', quote) // title() needs motion.js

const mark = () => document.querySelectorAll('#settings aside a').forEach(a => a.classList.toggle('on', a.hash === location.hash))
addEventListener('hashchange', mark)
// Settings' button is a toggle, as Filters' is: open, it closes Settings back to the page it was opened over.
let under = location.hash && !$('#settings :target') ? location.hash : '#lobby' // a reload keeps the page it was on
addEventListener('hashchange', () => { if (!$('#settings :target')) under = location.hash })
$('.fab a').onclick = e => { if ($('#settings :target')) { e.preventDefault(); location.hash = under } }
addEventListener('keydown', e => { if (e.key === 'Escape' && $('#settings :target') && !$(':popover-open, select:open, dialog[open]')) location.hash = under }) // Esc too, unless it is closing something over it
// A page keeps its scroll while another shows: display:none drops it.
const tops = new Map()
for (const sec of document.querySelectorAll('main > section')) sec.addEventListener('scroll', () => tops.set(sec, sec.scrollTop), { passive: true })
addEventListener('hashchange', () => { for (const [sec, top] of tops) if (sec.checkVisibility()) sec.scrollTop = top })
location.hash ||= '#lobby'
mark()
