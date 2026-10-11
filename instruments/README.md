# Instruments

What Epiphany can do besides, each installed or removed in Settings > Instruments. One folder each, its name the
instrument's (the Instruments row says it as it is). Nothing outside the folder names it.

- `page.js`: runs in the window once the library and settings are loaded, the app's scripts in reach (`items`, `F`,
  `s`, `api`, `$`...). Wrapped in a block (`{ ... }`) so its names stay its own: every script here shares one scope.
  It builds what it shows itself: a Settings page is a link appended to `#settings aside` and a `<div id="name">` in
  `#settings`, hidden while it is off.
- `page.css`: its styles, if any.
- `main.js`, if any: its side in the app's main process, for what needs Node (a server, files). It exports a function,
  called once at start with what it may use of the app (`{ list, projects, getCaption, settings, safe, PROFILES, PORT }`,
  main.js has them), that returns its calls; `page.js` makes them with `api.instrument(name, fn, ...args)`. Loaded
  installed or not: the page tells it when to start and stop.
- `instrument.json`, if any: `{ "about": "..." }`, a line under its name in Instruments (five words or so).

On or off: `s.instruments[name]` (settings.json's `instruments: { name: true }`), off until installed. Removed, an
instrument shows nothing and does nothing; its code is still loaded (it ships with the app).

What the window says, as events on `window`:
- `instrument`: one was installed or removed; `detail` is its name.
- `library`: the pictures, or what the filters let through, changed.
