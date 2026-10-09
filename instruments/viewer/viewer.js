// The app's page in a browser (main.js serves it): the api preload.js gives the app, answered from the viewer's server. What the
// page reads comes from there; what it would change, pull, look up or ask a site does nothing, a few answers as if empty since
// the page reads them. Before the app's scripts, with two Chromium has that a phone's browser may not (piles.js).
{
const get = u => fetch(u).then(r => r.json())
const API = {
  list: () => get('api/list'), projects: () => get('api/projects'), getSettings: () => get('api/settings'), profiles: () => get('api/profiles'),
  getCaption: item => get('caption/' + item.file), // file: its id here
  quote: () => null, quoteSources: () => [], searchSites: () => [], tagsFor: () => [], getCreds: () => ({}), instrumentList: () => [], checkUpdate: () => ({}), templateInfo: () => ({}),
  open: u => void window.open(u, '_blank', 'noopener')
}
window.api = new Proxy(API, { get: (o, k) => k.startsWith('on') ? () => {} : async (...a) => o[k]?.(...a) }) // on*: no events come
window.requestIdleCallback ??= f => setTimeout(f)
window.cancelIdleCallback ??= clearTimeout
window.navigation ??= { addEventListener() {} } // a page switch while piling then shows its grid for a frame
}
