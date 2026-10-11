// What the app knows of each site, as data: which are boorus, a post's page, a tag's search page, the page of just one picture,
// how much of a page a pull takes. No Electron, no files: main.js asks.

// The boorus, each with its tag search page (tags spelled with underscores; "a, b" as the search box takes several, sent as
// "a b"): their pictures keep their own tags. Other sources
// (pixiv, twitter...) carry no booru tags; their pictures get looked up on the boorus. yande.re is one of them: its words are its
// own (seifuku, pantsu, megane), ~9 a post. konachan's are danbooru's, many of them old names (main.js renames).
const q = t => encodeURIComponent(t.split(',').map(x => x.trim().replace(/ /g, '_')).filter(Boolean).join(' '))
const SEARCH = {
  danbooru: t => `https://danbooru.donmai.us/posts?tags=${q(t)}`,
  gelbooru: t => `https://gelbooru.com/index.php?page=post&s=list&tags=${q(t)}`,
  safebooru: t => `https://safebooru.org/index.php?page=post&s=list&tags=${q(t)}`,
  konachan: t => `https://konachan.com/post?tags=${q(t)}`,
  sankaku: t => `https://chan.sankakucomplex.com/?tags=${q(t)}`,
  e621: t => `https://e621.net/posts?tags=${q(t)}`,
  rule34: t => `https://rule34.xxx/index.php?page=post&s=list&tags=${q(t)}`
}
const BOORU = new Set(Object.keys(SEARCH))
// E-Hentai, ExHentai: 'ehentai' in the app, gallery-dl's 'exhentai' (one extractor, one config for both). Its namespaced tags
// (female:..., other:...) aren't booru words, so its pictures get looked up and tagged like pixiv's.
const EH = /(^|\.)(e-|ex)hentai\.org$/
const gdlName = site => site === 'ehentai' ? 'exhentai' : site

const POST = {
  danbooru: id => `https://danbooru.donmai.us/posts/${id}`,
  gelbooru: id => `https://gelbooru.com/index.php?page=post&s=view&id=${id}`,
  safebooru: id => `https://safebooru.org/index.php?page=post&s=view&id=${id}`,
  rule34: id => `https://rule34.xxx/index.php?page=post&s=view&id=${id}`,
  yandere: id => `https://yande.re/post/show/${id}`,
  konachan: id => `https://konachan.com/post/show/${id}`,
  sankaku: id => `https://chan.sankakucomplex.com/post/show/${id}`,
  e621: id => `https://e621.net/posts/${id}`
}
const postUrl = p => POST[p.category]?.(p.id)

// The page of just this picture, where its sidecar (j) tells: its booru post (the booru it was matched on too), a pixiv work or a
// tweet (range: which of its pictures), an E-Hentai image page (on the domain it came from, from: some are ExHentai's only).
const own = (j, from) => postUrl(j.booru ?? j) ? { page: postUrl(j.booru ?? j) }
  : j.category === 'pixiv' ? { page: `https://www.pixiv.net/artworks/${j.id}`, range: String((j.num ?? 0) + 1) }
  : j.category === 'twitter' && j.tweet_id ? { page: `https://x.com/i/status/${j.tweet_id}`, range: String(j.num ?? 1) } // its num counts from 1, pixiv's from 0
  : j.category === 'exhentai' ? { page: `https://${EH.test(new URL(from).host) ? new URL(from).host : 'e-hentai.org'}/s/${j.image_token}/${j.gid}-${j.num}` } : null

// A picture's source as danbooru's search takes it, from gallery-dl's metadata or the page a right-click save came from: its pixiv
// work (a pximg file's id, an illust's only: covers and avatars carry other numbers), its tweet. Not the source a booru's post names:
// it is often another picture than the post (an edit of it, another page of the work).
const sourceKey = j => {
  const pix = j.category === 'pixiv' ? j.id : j.page?.match(/(?:pixiv\.net\/(?:en\/)?artworks\/|illust_id=|pximg\.net\/\S*\/(?=\d+_(?:p\d|ugoira|master|square|custom)))(\d+)/)?.[1]
  const tw = j.category === 'twitter' ? j.tweet_id : j.page?.match(/(?:twitter|x)\.com\/\w+\/status\/(\d+)/)?.[1]
  return pix ? `pixiv_id:${pix}` : tw ? `source:*status/${tw}*` : null
}

// How much of a page a pull takes (gallery-dl --range). A page showing one picture of a gallery: that one (E-Hentai's /s/, which
// gallery-dl runs on from; hitomi's reader, #page). A gallery (E-Hentai's /g/, hitomi's .../<id>.html): all of it.
// ponytail: anything else (a search, a tag) caps at 50; make it a profile field if you want more.
const range = u => {
  const { host, pathname, hash } = new URL(u), eh = EH.test(host), hitomi = host.endsWith('hitomi.la')
  return eh && pathname.startsWith('/s/') ? '1'
    : hitomi && pathname.startsWith('/reader/') ? String(parseInt(hash.slice(1)) || 1)
    : (eh && pathname.startsWith('/g/')) || (hitomi && /\d+\.html$/.test(pathname)) ? '1-'
    : '1-50'
}

module.exports = { BOORU, EH, gdlName, postUrl, SEARCH, own, sourceKey, range }

if (require.main === module) {
  const assert = require('assert')
  assert.equal(SEARCH.danbooru('long hair, smile'), 'https://danbooru.donmai.us/posts?tags=long_hair%20smile')
  assert.deepEqual(own({ category: 'pixiv', id: 5, booru: { category: 'danbooru', id: 7 } }, 'https://www.pixiv.net/artworks/5'), { page: 'https://danbooru.donmai.us/posts/7' })
  assert.deepEqual(own({ category: 'pixiv', id: 5, num: 2 }, 'https://www.pixiv.net/users/1'), { page: 'https://www.pixiv.net/artworks/5', range: '3' })
  assert.deepEqual(own({ category: 'exhentai', gid: 9, num: 3, image_token: 'ab' }, 'https://exhentai.org/g/9/x/'), { page: 'https://exhentai.org/s/ab/9-3' })
  assert.deepEqual(own({ category: 'twitter', tweet_id: '12', num: 2 }, 'https://x.com/a/media'), { page: 'https://x.com/i/status/12', range: '2' })
  assert.equal(own({ category: 'twitter' }, 'https://x.com/a'), null)
  const saved = page => sourceKey({ category: 'i.pximg.net', page }) // a right-click save's: the page it came from
  assert.equal(saved('https://i.pximg.net/img-original/img/2023/01/02/03/04/05/12345678_p1.png'), 'pixiv_id:12345678')
  assert.equal(saved('https://i.pximg.net/c/250x250_80_a2/img-master/img/2020/01/01/00/00/00/56268141_master1200.jpg'), 'pixiv_id:56268141')
  assert.equal(saved('https://pixiv.pximg.net/fanbox/public/images/creator/1724002/profile/bggcjH0n4BJLheB4aXCpjzU3.jpeg'), null) // a user's
  assert.equal(saved('https://i.pximg.net/novel-cover-original/img/2020/01/01/00/00/00/ci12345_abc.jpg'), null)
  assert.equal(saved('https://www.pixiv.net/member_illust.php?mode=medium&illust_id=77'), 'pixiv_id:77')
  assert.equal(saved('https://x.com/a/status/9/photo/1'), 'source:*status/9*')
  assert.equal(sourceKey({ category: 'twitter', tweet_id: '1519480761749016577' }), 'source:*status/1519480761749016577*')
  assert.equal(sourceKey({ category: 'yandere', id: 3, source: 'https://www.pixiv.net/artworks/5' }), null) // a booru's post: not by its source
  assert.equal(range('https://e-hentai.org/s/ab/9-3'), '1')
  assert.equal(range('https://hitomi.la/reader/123.html#7'), '7')
  assert.equal(range('https://exhentai.org/g/9/ab12/'), '1-')
  assert.equal(range('https://hitomi.la/doujinshi/some-title-japanese-123456.html'), '1-')
  assert.equal(range('https://hitomi.la/artist/someone-all.html'), '1-50')
  assert.equal(range('https://gelbooru.com/index.php?page=post&s=list&tags=x'), '1-50')
  console.log('ok')
}
