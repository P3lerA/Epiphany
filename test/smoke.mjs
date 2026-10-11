// Smoke test: the whole app on a throwaway library, driven over DevTools, then closed and deleted. No network needed.
//   npm run smoke                     the source
//   npm run smoke -- dist             the packaged build (npm run dist first)
//   npm run smoke -- <models dir>     also run the tagger (the folder holding pixai-tagger-v1.0-fp16; linked, never touched)
//   EPIPHANY_SMOKE_AT=x,y             where the window goes (a second screen), else where Windows puts it
import { spawn } from 'child_process'
import { createRequire } from 'module'
import assert from 'assert'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { pathToFileURL } from 'url'

const root = path.join(import.meta.dirname, '..'), args = process.argv.slice(2)
const packed = args.includes('dist'), models = args.find(a => a !== 'dist')
const sleep = ms => new Promise(r => setTimeout(r, ms))

// The library: two danbooru pictures sharing tags (so piles form), a right-click save without a sidecar, one whose sidecar was cut off.
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'epiphany-smoke-')), data = path.join(home, 'project', 'default'), own = path.join(data, '.epiphany')
fs.mkdirSync(own, { recursive: true })
const booru = { category: 'danbooru', id: 1, tag_string_general: '1girl solo', tag_string_character: 'hatsune_miku', tag_string_copyright: 'vocaloid', tag_string_artist: 'someone', rating: 'g', score: 70 }
const pics = { 'booru1.webp': booru, 'booru2.webp': booru, 'saved.webp': null, 'broken.webp': '{' }
for (const [f, j] of Object.entries(pics)) {
  fs.copyFileSync(path.join(import.meta.dirname, 'half.webp'), path.join(data, f))
  if (j) fs.writeFileSync(path.join(own, f + '.json'), typeof j === 'string' ? j : JSON.stringify(j))
  if (j?.id) fs.writeFileSync(path.join(own, f + '.txt'), '1girl, solo')
  fs.appendFileSync(path.join(own, 'meta.jsonl'), JSON.stringify({ file: f, src: 'https://example.com/a.webp', page: 'https://example.com/post', time: new Date().toISOString() }) + '\n')
}
fs.writeFileSync(path.join(home, 'settings.json'), JSON.stringify({ lookup: false, autotag: false, quote: 'none', sites: [], aliases: true }))
fs.mkdirSync(path.join(home, 'cache'))
fs.writeFileSync(path.join(home, 'cache', 'tag-aliases.json'), JSON.stringify({ tags: { smile: 'smiling' }, artist: {}, character: {}, copyright: {} })) // fresh: no pull
fs.writeFileSync(path.join(home, 'cache', 'danbooru-tags.json'), JSON.stringify({ '': new Date().toISOString(), solo: ['Only one character.', 0] })) // '': pulled just now
// A project still in the layout before 0.1.2 (project/<name>/dataset): empty until Settings > General's Move.
const old = path.join(home, 'project', 'old', 'dataset')
fs.mkdirSync(old, { recursive: true }); fs.copyFileSync(path.join(import.meta.dirname, 'half.webp'), path.join(old, 'old.webp'))
fs.writeFileSync(path.join(old, 'meta.jsonl'), JSON.stringify({ file: path.join(old, 'old.webp'), src: 'https://example.com/old', page: 'https://example.com/old', time: new Date().toISOString() }) + '\n')
if (process.env.EPIPHANY_SMOKE_AT) { const [x, y] = process.env.EPIPHANY_SMOKE_AT.split(',').map(Number); fs.writeFileSync(path.join(home, 'window.json'), JSON.stringify({ bounds: { x, y, width: 1200, height: 800 } })) }
if (models) fs.symlinkSync(path.resolve(models), path.join(home, 'models'), 'junction') // rmSync below unlinks it, the model stays

const devtools = 9300 + Math.floor(Math.random() * 300), server = devtools + 1
const exe = packed ? path.join(root, 'dist', ...process.platform === 'darwin' ? ['mac-arm64', 'Epiphany.app', 'Contents', 'MacOS', 'Epiphany'] : ['win-unpacked', 'Epiphany.exe'])
  : createRequire(import.meta.url)('electron')
const app = spawn(exe, [...packed ? [] : [root], `--remote-debugging-port=${devtools}`, `--user-data-dir=${path.join(home, 'ud')}`],
  { env: { ...process.env, EPIPHANY_HOME: home, EPIPHANY_PORT: String(server), EPIPHANY_VIEWER_HOST: '127.0.0.1' }, stdio: ['ignore', 'ignore', 'pipe'] })
let log = ''
app.stderr.on('data', d => log += d)

// The page over DevTools: js(body) runs body in an async function there and returns its value; its errors are collected.
const errors = []
let ws, id = 0
const pending = {}
const send = (method, params = {}) => new Promise(r => { pending[++id] = r; ws.send(JSON.stringify({ id, method, params })) })
const js = async body => {
  const r = await send('Runtime.evaluate', { expression: `(async () => { ${body} })()`, awaitPromise: true, returnByValue: true, userGesture: true })
  if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? r.result.exceptionDetails.text)
  return r.result.result.value
}
const until = async (cond, what, ms = 10000) => { const t = Date.now(); while (!await js(`return ${cond}`)) { if (Date.now() - t > ms) throw new Error('timed out: ' + what); await sleep(100) } }

const steps = []
const step = (name, f) => steps.push([name, f])
step('library loads, a cut-off sidecar with it', async () => {
  await until('typeof items !== "undefined" && items?.length === 4', 'items')
  assert.equal(await js(`return $('#lobby').dataset.tally`), '4 images, 2 tags')
})
step('pending pill filters and lets go', async () => {
  assert.equal(await js('return pendingUI.textContent'), '2 pending')
  await js('pendingUI.click()'); await until('shown(page()).length === 2', 'pending shown')
  await js('pendingUI.click()'); await until('shown(page()).length === 4', 'all shown')
})
step('the pill sets the search aside, and puts it back', async () => {
  const booru = `shown(page()).length === 2 && shown(page()).every(i => i.dataset.file.includes('booru'))`
  await js(`search.value = 'solo'; localQ()`); await until(booru, 'searched')
  await js('pendingUI.click()'); await until(`shown(page()).length === 2 && !search.value && F.tagged === 'pending'`, 'pending, search aside')
  await js('pendingUI.click()'); await until(`${booru} && search.value === 'solo' && !F.tagged`, 'search back')
  await js(`search.value = ''; localQ()`); await until('shown(page()).length === 4', 'all shown')
})
step('right-click: everything but a choice; on the filter button, all off', async () => {
  const rc = sel => js(`${sel}.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true }))`)
  await rc(`filters.querySelector('[data-name=tagged] [value=pending]')`); await until(`shown(page()).length === 2 && F.tagged === '!pending'`, 'all but pending')
  await rc(`$('.filter-toggle')`); await until(`shown(page()).length === 4 && !F.tagged`, 'all off')
})
step('search filters, a tag gets its wiki in the title', async () => {
  await js(`search.value = 'solo'; search.dispatchEvent(new Event('input'))`); await sleep(400)
  assert.equal(await js('return shown(page()).length'), 4) // typed: nothing yet
  await js('search.focus()') // a real Enter: type=search's own search event applies it
  for (const type of ['rawKeyDown', 'char', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' })
  await until('shown(page()).length === 2', 'search result')
  await until(`h1.title === 'Only one character.'`, 'wiki in the title')
  await js(`search.value = '1girl, vocal'; localQ()`); await until('shown(page()).length === 2', 'a name and a piece of one')
  await js(`search.value = 'solo, smile'; localQ()`); await until('shown(page()).length === 0', 'every piece')
  await js(`$('.search .clear-q').click()`); await until('shown(page()).length === 4', 'search cleared')
})
step('piles by tags and by characters', async () => {
  await js('pilesUI.click()'); await until(`page().querySelectorAll('.pile').length === 2`, 'tag piles')
  await js(`filters.querySelector('[data-name=piles] [value=character]').click()`)
  await until(`[...page().querySelectorAll('.pile')].map(p => p.textContent).join() === 'hatsune miku2'`, 'character pile')
  await js(`filters.querySelector('[data-name=piles] [value=character]').click(); pilesUI.click()`)
  await until(`!page().querySelector('.piles') && !flight`, 'back to the grid')
})
step('right-click on Series: the pictures with none, on the grid; again, all', async () => {
  const rc = () => js(`filters.querySelector('[data-name=piles] [value=copyright]').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true }))`)
  await rc(); await until(`shown(page()).length === 2 && shown(page()).every(i => !i.item.copyright) && !piling && F.piles === '!copyright'`, 'no series')
  await rc(); await until(`shown(page()).length === 4 && !F.piles`, 'all again')
  await rc(); await until(`shown(page()).length === 2`, 'no series')
  await js(`$('.filter-toggle').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true }))`); await until(`shown(page()).length === 4 && !F.piles`, 'cleared by the filter button')
})
step('preview shows the tags, the head from the sidecar under them', async () => {
  await js(`shown(page()).find(i => i.dataset.file.endsWith('booru1.webp')).click()`); await until('dlg.open', 'preview open')
  await until(`dlg.querySelector('textarea').value === '1girl, solo'`, 'tags')
  assert.equal(await js(`return dlg.querySelector('.head').textContent`), 'best quality, general, hatsune miku, vocaloid, @someone')
  assert.equal(await js(`return dlg.querySelector('.tagged').textContent`), 'Tags from danbooruLook up / Tag')
  await js('dlg.close()')
})
step('after a pick, the next pending one: the other, from either', async () => {
  for (const [a, b] of [['saved', 'broken'], ['broken', 'saved']]) {
    await js(`preview(items.find(i => i.file.endsWith('${a}.webp')), page())`)
    assert.match(await js('return nextPending().dataset.file'), new RegExp(`${b}\\.webp$`))
  }
  await js('dlg.close()')
})
step('tags written by hand stay in the .txt, the sidecar untouched', async () => {
  await js(`await api.setCaption(items.find(i => i.file.endsWith('booru1.webp')), 'solo, smile')`)
  assert.equal(fs.readFileSync(path.join(own, 'booru1.webp.txt'), 'utf8'), 'solo, smile')
  assert.equal(await js('return pendingUI.textContent'), '2 pending')
})
step('a field written by hand for several: the page and the heads follow, the tags stay', async () => {
  await js(`await api.setField(items.filter(i => i.file.includes('booru')), 'character', 'kagamine rin, hatsune miku')`)
  await until(`items.filter(i => i.character === 'kagamine_rin, hatsune_miku').length === 2`, 'characters on the page')
  const c = await js(`return api.getCaption(items.find(i => i.file.endsWith('booru1.webp')))`)
  assert.match(c.head, /kagamine rin, hatsune miku/)
  assert.equal(c.tags, 'solo, smiling') // an old name read as the current one; the .txt as written (above)
})
step('tags added to several: after what each .txt has, and the page (search, piles) sees them, one with no sidecar too', async () => {
  await js(`await api.addTags(items.filter(i => /booru|saved/.test(i.file)), 'blue_sky, solo')`)
  assert.equal(fs.readFileSync(path.join(own, 'booru1.webp.txt'), 'utf8'), 'solo, smile, blue sky')
  assert.equal(fs.readFileSync(path.join(own, 'booru2.webp.txt'), 'utf8'), '1girl, solo, blue sky')
  await until(`items.filter(i => i.tags?.split(', ').includes('blue_sky')).length === 3`, 'the added tag on the page')
})
step('quality from the booru score, and off', async () => {
  const q = `items.find(i => i.file.endsWith('booru1.webp')).quality`
  await until(`${q} === 'best quality'`, 'from its score')
  await js(`location.hash = '#general'; const c = $('#general [name=scored]'); c.click(); c.dispatchEvent(new Event('change', { bubbles: true }))`)
  await until(`${q} === ''`, 'off: none')
  await js(`const c = $('#general [name=scored]'); c.click(); c.dispatchEvent(new Event('change', { bubbles: true })); location.hash = ''`)
  await until(`${q} === 'best quality'`, 'on again')
})
step("Settings' button opens it, and closes it back to the page under it", async () => {
  await js(`location.hash = '#projects'`); await until(`location.hash === '#projects'`, 'projects')
  await js(`$('.fab a').click()`); await until(`location.hash === '#general'`, 'settings open')
  await js(`$('.fab a').click()`); await until(`location.hash === '#projects'`, 'back to projects')
  await js(`$('.fab a').click()`); await until(`location.hash === '#general'`, 'settings again')
  await js(`dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))`); await until(`location.hash === '#projects'`, 'Esc closes it')
})
step('settings pages draw, Instruments lists the tools', async () => {
  for (const h of ['general', 'profile', 'sites']) { await js(`location.hash = '#${h}'`); await until(`$('#${h} ul:not(.move)').children.length > 1`, h) }
  await js(`location.hash = '#instruments'`); await until(`$('#instruments ul').children.length === 6`, 'instruments', 20000)
  await js(`location.hash = '#lobby'`)
})
step('an instrument: statistics installed, its page drawn from the library, removed', async () => {
  await js(`location.hash = '#instruments'`); await until(`$('#instruments [data-act=statistics]')`, 'its row')
  await js(`$('#instruments [data-act=statistics]').click()`); await until(`s.instruments.statistics && $('#instruments [data-act=statistics]')?.textContent === 'Remove'`, 'installed')
  await js(`location.hash = '#statistics'`); await until(`$('#statistics .chart')`, 'charts')
  assert.match(await js(`return $('#statistics p').textContent`), /4 pictures of 4/)
  await js(`location.hash = '#instruments'`); await until(`$('#instruments [data-act=statistics]')`, 'its row')
  await js(`$('#instruments [data-act=statistics]').click()`); await until(`!s.instruments.statistics && $('#settings aside a[href="#statistics"]').hidden`, 'removed')
  await js(`location.hash = '#lobby'`)
})
step('a picture dropped from the file manager is imported, its page where it was', async () => {
  const file = path.join(import.meta.dirname, 'half.webp')
  for (const type of ['dragEnter', 'dragOver', 'drop']) await send('Input.dispatchDragEvent', { type, x: 400, y: 400, data: { items: [], files: [file], dragOperationsMask: 1 } })
  await until(`items.length === 5`, 'imported')
  assert.equal(await js(`return items.find(i => i.file.endsWith('half.webp'))?.page`), pathToFileURL(file).href)
  assert.equal(JSON.parse(fs.readFileSync(path.join(own, 'meta.jsonl'), 'utf8').trim().split('\n').at(-1)).file, 'half.webp') // its line names it
})
step('a path pasted (Copy as path) is imported as the file dropped would be', async () => {
  const dt = `const d = new DataTransfer(); d.setData('text/plain', ${JSON.stringify(`"${path.join(import.meta.dirname, 'half.webp')}"`)}); document.body.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true }))`
  await js(dt)
  await until(`items.length === 6`, 'imported')
})
step('a share line for a picture there already: what its sharer wrote goes on it, nothing pulled; another of that name is left be', async () => {
  const paste = (o, cut = 9) => { const code = Buffer.from(JSON.stringify(o)).toString('base64url'); return js(`const d = new DataTransfer(); d.setData('text/plain', ${JSON.stringify(`${o.page} epiphany:${code.slice(0, cut)}​${code.slice(cut)}`)}); document.body.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true }))`) } // a chat app's invisible character in it
  await paste({ page: 'https://danbooru.donmai.us/posts/1', name: 'booru2.webp', edit: { character: 'shared_one' }, tags: 'shared, tags' }) // its own page (sites.js own)
  await until(`items.find(i => i.file.endsWith('booru2.webp')).character === 'shared_one'`, 'its field on the page')
  assert.equal(fs.readFileSync(path.join(own, 'booru2.webp.txt'), 'utf8'), 'shared, tags')
  assert.equal(await js(`return items.length`), 6) // nothing pulled
  await paste({ page: 'https://example.com/other', name: 'booru2.webp', tags: 'not, these' }) // pulled instead: no gallery-dl here
  await until(`taskLine.textContent.startsWith('Install gallery-dl')`, 'pulled, not taken for booru2')
  assert.equal(fs.readFileSync(path.join(own, 'booru2.webp.txt'), 'utf8'), 'shared, tags')
})
step('local server: only the extension, only web URLs', async () => {
  const post = (body, headers = {}) => fetch(`http://127.0.0.1:${server}/`, { method: 'POST', body: JSON.stringify(body), headers })
  assert.equal((await post({ page: 'https://example.com' })).status, 403)
  const r = await post({ page: 'file:///C:/Windows' }, { Origin: 'chrome-extension://smoke' })
  assert.deepEqual(JSON.parse(await r.text()), { why: 'Not a web URL: file:///C:/Windows' })
  assert.deepEqual(await fetch(`http://127.0.0.1:${server}/`).then(r => r.json()), { project: 'default' }) // the panel's line: its GET has no Origin
})
step('the viewer: the library to a browser with the link, General only, nothing else; removed, gone', async () => {
  await js(`location.hash = '#instruments'`); await until(`$('#instruments [data-act=viewer]')`, 'its row')
  await js(`$('#instruments [data-act=viewer]').click()`); await until(`$('#viewer code') && $('#instruments [data-act=viewer]')?.textContent === 'Remove'`, 'its link')
  const link = await js(`return $('#viewer code').textContent`), get = (p, o) => fetch(new URL(p, link), { redirect: 'manual', ...o })
  assert.equal((await get('/')).status, 404) // no cookie
  const cookie = (await get(link)).headers.get('set-cookie').split(';')[0], as = (p, o) => get(p, { ...o, headers: { cookie } })
  assert.match(await as('/').then(r => r.text()), /img-src 'self'[\s\S]*instruments\/viewer\/viewer\.js[\s\S]*theme\.js[\s\S]*<textarea readonly/) // index.html's patches took
  const list = await as('/api/list').then(r => r.text()), [one] = JSON.parse(list)
  assert.deepEqual(JSON.parse(list).map(i => i.rating), ['g', 'g']) // booru1, booru2; the rest unrated
  assert.deepEqual(await as('/api/projects').then(r => r.json()), ['default']) // not 'old': none of its pictures out
  await js(`s.viewer.all = s.safe = true; await save()`)
  assert.deepEqual(await as('/api/list').then(r => r.json()).then(l => l.map(i => i.rating)), ['g', 'g']) // Safe mode: General only all the same
  await js(`s.viewer.all = s.safe = false; await save()`)
  assert.ok(!/file:|[A-Z]:\\\\/i.test(list), 'a path in the list')
  assert.equal((await as(one.thumb)).headers.get('content-type'), 'image/jpeg')
  assert.equal((await as(one.url)).headers.get('content-type'), 'image/webp')
  for (const p of ['/settings.json', '/main.js', '/pic/..%2Fsettings.json', '/pic/AAAAAAAAAAAA']) assert.equal((await as(p)).status, 404, p)
  assert.equal((await as('/', { method: 'POST' })).status, 405)
  await js(`$('#instruments [data-act=viewer]').click()`)
  for (const t = Date.now(); await get('/').then(() => true, () => false); await sleep(100)) assert.ok(Date.now() - t < 5000, 'still serving')
  await js(`location.hash = '#lobby'`)
})
if (models) step('tagger tags a WebP', async () => {
  await js(`await api.tag([items.find(i => i.file.endsWith('saved.webp'))])`)
  await until(`items.find(i => i.file.endsWith('saved.webp')).tagged === 'tagger'`, 'tagged')
})
// A folder elsewhere, opened as a project the way Projects' Open folder does it; then out of the Lobby and back; then let go of.
let outside, opened
step('a folder opened as a project: its pictures in, .epiphany made, shown in the Lobby', async () => {
  outside = fs.mkdtempSync(path.join(os.tmpdir(), 'epiphany-outside-'))
  fs.copyFileSync(path.join(import.meta.dirname, 'half.webp'), path.join(outside, 'outside.webp'))
  const lobby = await js(`return shown($('#lobby')).length`), d = JSON.stringify(outside)
  opened = await js(`return api.openFolder(${d})`)
  await js(`await openFolder(${d})`)
  assert.ok(await js(`return projects.includes(${JSON.stringify(opened)}) && items.some(i => i.file === ${JSON.stringify(path.join(outside, 'outside.webp'))})`))
  assert.equal(JSON.parse(fs.readFileSync(path.join(outside, '.epiphany', 'meta.jsonl'), 'utf8')).file, 'outside.webp')
  assert.equal(await js(`return shown($('#lobby')).length`), lobby + 1)
})
step('a project left out of the Lobby, and back', async () => {
  const lobby = await js(`return shown($('#lobby')).length`), n = JSON.stringify(opened)
  await js(`lobbyToggle(${n})`)
  assert.equal(await js(`return shown($('#lobby')).length`), lobby - 1)
  assert.equal(await js(`return $('#plist .away')?.dataset.p`), opened)
  await js(`lobbyToggle(${n})`)
  assert.equal(await js(`return shown($('#lobby')).length`), lobby)
})
step('Copy to, Move to: a picture with its sidecar, caption and record into another project, a name taken there numbered', async () => {
  const n = JSON.stringify(opened), x = path.join(outside, '.epiphany')
  await js(`await api.carry(items.filter(i => i.project === 'default' && i.file.endsWith('booru1.webp')), ${n}, false)`)
  await until(`items.some(i => i.project === ${n} && i.file.endsWith('booru1.webp'))`, 'copied')
  assert.ok(fs.existsSync(path.join(data, 'booru1.webp')) && fs.existsSync(path.join(x, 'booru1.webp.json')) && fs.existsSync(path.join(x, 'booru1.webp.txt')))
  await js(`await api.carry(items.filter(i => i.project === ${n} && i.file.endsWith('booru1.webp')), 'default', true)`)
  await until(`items.some(i => i.file.endsWith('1_booru1.webp')) && !items.some(i => i.project === ${n} && i.file.endsWith('booru1.webp'))`, 'moved back, numbered')
  assert.ok(!fs.existsSync(path.join(outside, 'booru1.webp')) && !fs.existsSync(path.join(x, 'booru1.webp.json')) && fs.existsSync(path.join(own, '1_booru1.webp.json')))
  assert.ok(!fs.readFileSync(path.join(x, 'meta.jsonl'), 'utf8').includes('booru1'))
  assert.equal(await js(`return items.find(i => i.file.endsWith('1_booru1.webp')).page`), 'https://example.com/post')
})
step('an opened folder removed from Epiphany: the folder stays', async () => {
  const n = JSON.stringify(opened)
  await js(`await api.removeProject(${n})`)
  await until(`!projects.includes(${n}) && !items.some(i => i.project === ${n})`, 'gone from the page')
  assert.ok(fs.existsSync(path.join(outside, 'outside.webp')) && fs.existsSync(path.join(outside, '.epiphany', 'meta.jsonl')))
  fs.rmSync(outside, { recursive: true, force: true, maxRetries: 5 })
})
step('an old library moved over by General\'s Move: its picture back, with its page', async () => {
  assert.equal(await js(`return $('#general .move').hidden`), false)
  const before = await js('return items.length')
  await js(`$('#general .move button').click()`)
  await until(`items.length === ${before + 1} && $('#general .move').hidden`, 'moved')
  assert.equal(await js(`return items.find(i => i.project === 'old').page`), 'https://example.com/old')
  assert.ok(fs.existsSync(path.join(home, 'project', 'old', 'old.webp')) && !fs.existsSync(old))
})
step('nothing left running, no page errors', async () => {
  await until('running.length === 0', 'tasks done')
  assert.deepEqual(errors, [])
})

let failed = false
try {
  for (let t = Date.now(); !ws; await sleep(200)) {
    if (Date.now() - t > 30000) throw new Error('no page over DevTools')
    const page = await fetch(`http://127.0.0.1:${devtools}/json/list`).then(r => r.json()).then(l => l.find(p => p.url.includes('index.html')), () => null)
    if (page) { ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no }) }
  }
  ws.onmessage = e => {
    const m = JSON.parse(e.data)
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description?.split('\n')[0] ?? m.params.exceptionDetails.text)
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map(a => a.value ?? a.description).join(' '))
    pending[m.id]?.(m)
  }
  await send('Runtime.enable')
  for (const [name, f] of steps) {
    try { await f(); console.log('ok  ', name) }
    catch (e) { failed = true; console.log('FAIL', name, '\n    ', e.message) }
  }
} catch (e) { failed = true; console.log('FAIL', e.message) }
ws?.close()
app.kill()
await new Promise(r => app.once('exit', r))
if (failed && log.trim()) console.log('\nmain process:\n' + log.trim().split('\n').slice(-15).join('\n'))
await sleep(500) // the renderer lets go of the thumbs
fs.rmSync(home, { recursive: true, force: true, maxRetries: 5 })
console.log(failed ? 'smoke: failed' : `smoke: ok (${packed ? 'packaged' : 'source'}${models ? ', with the tagger' : ''})`)
process.exit(failed ? 1 : 0)
