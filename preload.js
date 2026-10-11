const { contextBridge, ipcRenderer, webUtils } = require('electron')

// One call per main.js handler, their names as main.js hands them over (--calls); events the main side pushes get an on* listener.
const CALLS = process.argv.find(a => a.startsWith('--calls=')).slice(8).split(',')
const EVENTS = ['saved', 'removed', 'projectRemoved', 'tasks', 'note', 'search', 'openProject', 'edit', 'lobbyToggle']
const api = { theme: (t, bar) => ipcRenderer.send('theme', t, bar), pathOf: file => webUtils.getPathForFile(file) } // pathOf: a dropped file's path
for (const n of CALLS) api[n] = (...a) => ipcRenderer.invoke(n, ...a)
for (const n of EVENTS) api['on' + n[0].toUpperCase() + n.slice(1)] = cb => ipcRenderer.on(n, (_, v) => cb(v))
contextBridge.exposeInMainWorld('api', api)
