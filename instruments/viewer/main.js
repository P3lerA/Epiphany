// Viewer, the app's side: while installed, the library on the network, read-only, for a browser on a phone or another computer.
// The app's own page over HTTP, viewer.js answering its api from here. A server of its own on the port after the extension's:
// that one starts pulls, so it listens on this computer only.
// Who gets in: a browser that opened the link (?k=, settings.viewer.token), which leaves it a cookie; to any other, nothing is
// here (404). What it gets: the pictures list() gives, General only unless the user says otherwise (Safe mode has it so whatever
// they say), each under an id; the files index.html links, by exact name; of settings.json what the page needs, General only no
// project's name that list showed no picture of. No path, sidecar or credential. GET only.
const http = require('http')
const fs = require('fs')
const path = require('path')
const os = require('os')
const crypto = require('crypto')
const { once } = require('events')
const { pipeline } = require('stream')
const { fileURLToPath } = require('url')

const ROOT = path.join(__dirname, '..', '..')
const HOST = process.env.EPIPHANY_VIEWER_HOST // unset: every interface; tests keep it on 127.0.0.1, where no firewall asks
const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json' }
// A picture goes out as one; any other file of the library (a pull's video, a save that was a page) as bytes, never run here.
const PIC = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif', '.avif': 'image/avif', '.bmp': 'image/bmp' }
const KEEP = ['time', 'project', 'site', 'ai', 'rating', 'artist', 'character', 'copyright', 'tags', 'quality', 'tagged', 'size', 'from'] // of an item, what goes out as it is
const web = u => /^https?:\/\//i.test(u ?? '')

module.exports = ({ list, projects, getCaption, settings, safe, PROFILES, PORT }) => {
  const port = PORT + 1, cookie = `epiphany${port}` // a host's cookies go to all its ports: one name per viewer
  // The page, its pictures from here (CSP), viewer.js before theme.js (which calls api at once), a phone's width, the caption
  // read-only.
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')
  const page = html.replace('img-src file:', "img-src 'self'").replace('<textarea', '<textarea readonly').replace('<script src="theme.js">',
    '<meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="instruments/viewer/viewer.css"><script src="instruments/viewer/viewer.js"></script>$&')
  const FILES = new Set([...html.match(/(?<=(?:src|href)=")[\w/.-]+\.(?:js|css)(?=")/g), 'instruments/viewer/viewer.js', 'instruments/viewer/viewer.css'])

  // The library as the last list gave it, by id: what pic/, thumb/ and caption/ can name. An id it doesn't know (the app started
  // anew since the page asked, a picture new to it) asks the list again, once for all asking meanwhile.
  let seen = new Map(), again
  const id = file => crypto.createHash('sha256').update(file).digest('base64url').slice(0, 12)
  const library = async general => {
    seen = new Map((await list(false)).filter(i => !general || i.rating === 'g').map(i => [id(i.file), i])) // unrated is explicit, as on the grid
    return [...seen].map(([k, i]) => ({ ...Object.fromEntries(KEEP.map(f => [f, i[f]])), file: k, url: `pic/${k}`, thumb: `thumb/${k}`,
      src: web(i.src) ? i.src : '', page: web(i.page) ? i.page : 'about:blank' })) // a dropped picture's is a file: URL; preview.js parses it
  }
  const known = async (k, general) => seen.get(k) ?? (await (again ??= library(general).finally(() => again = null)), seen.get(k))

  const send = (res, type, body) => res.writeHead(200, { 'Content-Type': type }).end(body)
  const json = (res, o) => send(res, TYPE['.json'], JSON.stringify(o))
  const serve = async (req, res) => {
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    if (req.method !== 'GET') return res.writeHead(405).end()
    const s = settings(), token = s.viewer?.token, general = !s.viewer?.all || !!s.safe || safe(), u = new URL(req.url, 'http://viewer')
    // The link: its token kept as a cookie, then the page, the token gone from the address bar. Not a redirect: a SameSite=Strict
    // cookie isn't sent along one that a link on another site (a chat's) started.
    if (token && u.searchParams.get('k') === token) return res.writeHead(200, { 'Content-Type': TYPE['.html'],
      'Set-Cookie': `${cookie}=${token}; Path=/; Max-Age=34560000; HttpOnly; SameSite=Strict` }).end('<meta http-equiv="refresh" content="0; url=/">') // 400 days, the most a browser keeps one
    if (!token || !req.headers.cookie?.split(/;\s*/).includes(`${cookie}=${token}`)) return res.writeHead(404).end()
    const p = u.pathname.slice(1)
    if (!p) return send(res, TYPE['.html'], page)
    if (FILES.has(p)) return send(res, TYPE[path.extname(p)], fs.readFileSync(path.join(ROOT, p)))
    if (p === 'api/list') return json(res, await library(general))
    // General only: of the projects, the ones that list showed a picture of (a project is named after its folder). viewer.js asks
    // for them after the list.
    const shown = n => !general || [...seen.values()].some(i => i.project === n)
    if (p === 'api/projects') return json(res, projects().filter(shown))
    if (p === 'api/profiles') return json(res, PROFILES)
    // What the page reads of the settings, the rest as if empty. safe: Rating locked on General while that is all there is.
    if (p === 'api/settings') return json(res, { project: shown(s.project) ? s.project : '', hideInLobby: s.hideInLobby.filter(shown), profile: s.profile, safe: general, sites: [], overrides: {}, instruments: {} })
    const [, kind, k] = p.match(/^(pic|thumb|caption)\/([\w-]+)$/) ?? [], item = k && await known(k, general)
    if (!item || (general && item.rating !== 'g')) return res.writeHead(404).end() // General only again since that list: not any more
    if (kind === 'caption') return json(res, await getCaption(item))
    const thumb = fileURLToPath(item.thumb), f = kind === 'thumb' && fs.existsSync(thumb) ? thumb : item.file // a square not made yet: the picture
    if (!fs.existsSync(f)) return res.writeHead(404).end()
    res.writeHead(200, { 'Content-Type': PIC[path.extname(f).toLowerCase()] ?? 'application/octet-stream' })
    pipeline(fs.createReadStream(f), res, () => {}) // the phone gone mid-way (on to the next picture): the file let go of too
  }

  // The addresses a phone can reach this computer at: one per adapter on a private network. Wi-Fi's or Ethernet's, but WSL's,
  // Hyper-V's and a VPN's have one too, and which network the phone is on only the user knows.
  const links = () => HOST ? [['', HOST]] : Object.entries(os.networkInterfaces()).flatMap(([name, l]) =>
    l.filter(a => a.family === 'IPv4' && /^(10|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(a.address)).map(a => [name, a.address]))
  let server // the port taken: none, the next start tries again
  const start = async () => {
    server ??= http.createServer((req, res) => serve(req, res).catch(e => { console.error(`viewer: ${e.message}`); res.headersSent ? res.destroy() : res.writeHead(500).end() }))
      .on('error', e => console.error(`viewer: ${e.message}`)).listen(port, HOST)
    try { server.listening || await once(server, 'listening') } catch { server = null; return { port, taken: true } }
    return { port, links: links() }
  }
  const stop = () => { server?.close(); server?.closeAllConnections(); server = null }
  return { start, stop }
}
