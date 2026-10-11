// Types for the page's classic scripts (theme, renderer, motion, piles, preview, settings): they share one global scope, which
// jsconfig.json makes the editor see as one program. main.js and preload.js are CommonJS modules and stay out of it.
// The page's side of the IPC is written by hand: keep Api in step with the main.js HANDLERS (preload.js makes a call of each) and
// preload.js's EVENTS.

/** A picture, as main.js enrich() hands it over. */
interface Item {
  file: string; src: string; page: string; time: string; project: string
  url: string; thumb: string // file: URLs; thumb falls back to url
  size: { width: number; height: number } | null // from the file's header; null: one it can't read (AVIF, BMP)
  site: string; ai: boolean
  rating: 'g' | 's' | 'q' | 'e' | '' // '' = no booru match yet
  artist?: string; character?: string; copyright?: string; tags?: string // comma-joined, underscores kept (artist: 'a, @b')
  quality?: string // written by hand, or the profile's word for the booru score
  tagged: 'booru' | 'unsure' | 'tagger' | 'none' // tagger: no booru has it, the tagger guessed
  candidates?: { score?: number; tagger?: boolean; rating: Item['rating']; url?: string; head: string; tags: string; post?: string; plus: string[] }[] // close matches waiting for a pick, then the tagger's guess
  from?: { site: string; url?: string } // the booru post the tags came from
  replace?: true // onSaved: same picture, fresher facts
}

interface Profile { caption: string; qualities: string; scores: string; spaces: boolean }

interface Settings {
  project: string; quote: string; lookup: boolean; sites: string[]; engine: string; accept: number; autotag: boolean; aliases: boolean; scored: boolean; safe?: boolean; debug?: boolean; ethereal?: boolean
  profile: string; overrides: Partial<Record<keyof Profile, string | boolean>>
  folders: Record<string, string> // projects opened from elsewhere (Projects > Open folder): name -> path
  hideInLobby: string[] // projects the Lobby leaves out
  instruments: Record<string, true> // the installed ones (instruments/README.md)
  viewer?: { token: string; all?: boolean } // instruments/viewer: the link's token; all: not General only
}

interface Api {
  list(): Promise<Item[]>
  projects(): Promise<string[]>
  newProject(name: string): Promise<void>
  getSettings(): Promise<Settings>
  setSettings(s: Settings): Promise<void>
  profiles(): Promise<Record<string, Profile>>
  getCaption(item: Item): Promise<{ head: string; tags: string }> // head: the profile's part, from the sidecar; tags: the .txt
  setCaption(item: Item, text: string): Promise<Item> // the .txt only, a rebuild from the sidecar replaces it; the picture anew, no 'saved'
  addTags(items: Item[], text: string): Promise<void> // comma-separated, after what each .txt has
  setField(items: Item[], field: 'quality' | 'copyright' | 'character' | 'artist', text: string): Promise<void> // comma-separated names, over the booru's or the tagger's
  open(url: string): Promise<void>
  capybara(): Promise<void>
  oldLayout(): Promise<boolean> // 0.1.2 and the next: a project still in the layout before (main.js migrate)
  migrate(): Promise<void>
  editTemplate(): Promise<string>
  templateInfo(): Promise<{ text: string; custom: boolean }>
  resetTemplate(): Promise<void>
  lookup(item: Item): Promise<unknown>
  lookupAll(items: Item[]): Promise<void>
  pick(item: Item, candidate: number): Promise<void>
  projectMenu(name: string): Promise<void>
  removeProject(name: string): Promise<void> // smoke.mjs; the page goes through projectMenu
  carry(items: Item[], to: string, move: boolean): Promise<void> // smoke.mjs; the page goes through menu (Move to, Copy to)
  openFolder(d?: string): Promise<string | null> // the project's name; no folder given, a dialog asks
  searchSites(): Promise<string[]>
  search(site: string, q: string): Promise<void> // opens the site's search in the browser
  tagMenu(tag: string): Promise<void>
  menu(items: Item[]): Promise<void> // right-click: the selection the picture is in, or just it
  quoteSources(): Promise<string[]>
  quote(): Promise<string | null>
  getCreds(): Promise<Record<string, Record<string, string>>>
  setCred(site: string, key: string, value: string): Promise<void>
  oauth(site: string): Promise<void>
  checkUpdate(say?: boolean): Promise<{ current: string; latest: string | null; how: 'portable' | 'installed' | 'dev' }>
  update(): Promise<void>
  instruments(): Promise<Record<string, { status: string; action: string }>>
  instrumentList(): Promise<{ name: string; about?: string; files: string[] }[]> // instruments/README.md
  instrument(name: string, fn: string, ...args: unknown[]): Promise<any> // a call an instrument's main.js hands back
  exportExtension(): Promise<void>
  installGdl(): Promise<string>
  export(items: Item[]): Promise<void>
  tagWiki(tag: string): Promise<string | null> // null: no wiki, or not reachable now
  tagsFor(word: string): Promise<{ tag: string; said: string }[]> // a word in another language: danbooru's tags for it, said the name it matched
  safe(): Promise<boolean> // launched with -safe: safe mode on, whatever Settings say
  tag(items: Item[]): Promise<void>
  installTagger(): Promise<void>
  removeTagger(): Promise<void>
  devtools(): Promise<void>
  restart(): Promise<void>
  theme(theme: 'system' | 'light' | 'dark', bar: { color: string; symbolColor: string; height: number }): void
  pathOf(file: File): string // a dropped file's path
  onSaved(cb: (item: Item) => void): void
  onRemoved(cb: (file: string) => void): void
  onProjectRemoved(cb: (name: string) => void): void
  onTasks(cb: (running: { id: number | string; text: string; stop: boolean; anim?: string }[]) => void): void // every task's current line, oldest first; id: a string for the extension's
  stopTask(id: number | string): Promise<void> // a task with stop: true
  paste(text: { text: string; html: string }): Promise<void> // pasted or dropped text: takes in shared pictures (share.js), imports the files a path names, or pulls its web addresses
  importFiles(paths: string[]): Promise<void> // pictures dropped from the file manager
  share(item: Item): Promise<void> // the picture's share line, onto the clipboard
  onNote(cb: (note: { text: string; error: boolean }) => void): void
  onSearch(cb: (tag: string) => void): void
  onOpenProject(cb: (name: string) => void): void
  onLobbyToggle(cb: (name: string) => void): void // right-click > Show in Lobby
  onEdit(cb: (e: { items: Item[]; field: 'quality' | 'copyright' | 'character' | 'artist' | 'tags'; label: string; options?: string[]; add?: true }) => void): void // right-click > Edit; add: Add tags
}
declare const api: Api

interface HTMLImageElement { item: Item } // grid pictures carry their item (renderer.js decorate)

/** Where something sits (motion.js pose): its layout box, and for a print the pose its pile gives it. */
interface Pose { el: HTMLElement; box: DOMRect; translate: string; rotate: string; frame?: boolean }

/** A swap in the air (piles.js swap): what it animates, the ghosts it left, and the change, to take it back (motion.js rewind). */
interface Flight {
  anims: Animation[]; ghosts: HTMLElement // its own layer in #ghosts
  key?: 'piles' // only the piles toggle can be taken back
  dir: 1 | -1; change: () => void; root: HTMLElement; top: number
  gen?: number // settle's generation: a rewind re-settles, the older wait must not land it
}
