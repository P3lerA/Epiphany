// The app's page in a browser (main.js serves it): the api preload.js gives the app, answered from the viewer's server. What the
// page reads comes from there; what it would change, pull, look up or ask a site does nothing, a few answers as if empty since
// the page reads them. Before the app's scripts, with what a phone's browser lacks or shouldn't do (piles.js, the search box).
{
const get = u => fetch(u).then(r => r.json())
let listed // the projects and settings after the list: General only, they name only the projects it showed a picture of
const after = u => () => (listed ?? API.list()).then(() => get(u))
const API = {
  list: () => listed = get('api/list'), projects: after('api/projects'), getSettings: after('api/settings'), profiles: () => get('api/profiles'),
  getCaption: item => get('caption/' + item.file), // file: its id here
  quote: () => null, quoteSources: () => [], searchSites: () => [], tagsFor: () => [], getCreds: () => ({}), instrumentList: () => [], checkUpdate: () => ({}), templateInfo: () => ({}),
  open: u => void window.open(u, '_blank', 'noopener')
}
window.api = new Proxy(API, { get: (o, k) => k.startsWith('on') ? () => {} : async (...a) => o[k]?.(...a) }) // on*: no events come
window.requestIdleCallback = () => 0 // no piles built ahead: their prints would fetch hundreds of squares; built when shown
window.cancelIdleCallback = () => {}
window.navigation ??= { addEventListener() {} } // a page switch while piling then shows its grid for a frame
// Firefox has no search event (the box's Enter, renderer.js); an Enter the names over the box took (preventDefault) isn't one.
addEventListener('keydown', e => { if (e.key === 'Enter' && !e.defaultPrevented && !e.isComposing && e.target.type === 'search' && !('onsearch' in e.target)) e.target.dispatchEvent(new Event('search')) })
}
