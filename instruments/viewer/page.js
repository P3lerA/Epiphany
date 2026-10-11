{
// Viewer: the library in a browser on the network (a phone, another computer), to look at only; main.js serves it while installed.
// Its page: the link, one per address this computer has there (main.js links); General only; New link, which turns away every
// browser the old one let in. Removed, the server stops.
$('#settings aside').append(Object.assign(document.createElement('a'), { href: '#viewer', textContent: 'Viewer' }))
$('#settings').insertAdjacentHTML('beforeend', '<div id="viewer"><h2>Viewer</h2><ul class="panel"></ul></div>')
const ul = $('#viewer ul')
// 10 letters of base32, 50 bits: typed on a phone, no 0 to take for an O.
const newLink = () => { s.viewer = { ...s.viewer, token: [...crypto.getRandomValues(new Uint8Array(10))].map(b => 'abcdefghijklmnopqrstuvwxyz234567'[b & 31]).join('') }; save() }
const drawViewer = async () => {
  const on = !!s.instruments.viewer
  $('#settings aside a[href="#viewer"]').hidden = !on
  if (!on) { if (location.hash === '#viewer') location.hash = '#instruments'; return api.instrument('viewer', 'stop') }
  if (!s.viewer?.token) newLink()
  const { port, taken, links } = await api.instrument('viewer', 'start'), locked = !!s.safe || safeCli // Safe mode: General only here too (main.js)
  ul.innerHTML = (taken ? `<li><span>Port ${port} is taken</span></li>` : links.map(([name, ip]) => `<li><span>${esc(name)}</span><code>http://${ip}:${port}/?k=${s.viewer.token}</code></li>`).join('') || '<li><span>No network</span></li>')
    + `<li><span>General only</span><input type="checkbox"${s.viewer.all && !locked ? '' : ' checked'}${locked ? ' disabled' : ''}></li><li><span>New link<small>Old links stop working</small></span><button>New link</button></li>`
}
ul.onchange = e => { s.viewer.all = !e.target.checked; save() }
ul.onclick = e => { if (e.target.tagName === 'BUTTON') { newLink(); drawViewer() } }
addEventListener('hashchange', () => location.hash === '#viewer' && drawViewer()) // the addresses as they are now
drawViewer()
addEventListener('instrument', e => e.detail === 'viewer' && drawViewer())
}
