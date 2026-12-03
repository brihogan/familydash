/**
 * Wikipedia and Wikimedia Commons, for the learning pages.
 *
 * While writing a page the model can look things up on Wikipedia and look at
 * freely licensed pictures on Commons (these are its tools; see teaching.js),
 * so what it writes, and what it draws, rests on a source rather than memory.
 * A picture it chooses is copied to this server (data/uploads/teaching) and
 * printed with the credit its licence asks for.
 *
 * Only these two sites are reached, through their public APIs, with a generic
 * client name.
 */
import { createHash } from 'crypto';
import { existsSync, mkdirSync, writeFileSync } from 'fs';
import { join } from 'path';

const UA = 'FamilyDash-badge-print/1.0 (self-hosted family app)';
const WIKI = 'en.wikipedia.org';
const COMMONS = 'commons.wikimedia.org';

async function api(host, params, timeout = 15000) {
  const url = `https://${host}/w/api.php?${new URLSearchParams({ ...params, format: 'json', formatversion: '2' })}`;
  const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(timeout) });
  if (!r.ok) throw new Error(`${host} answered ${r.status}`);
  return r.json();
}

export const plain = (html) => String(html || '')
  .replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"')
  .replace(/&#0?39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();

/** Articles matching a search: [{ title, snippet }] */
export async function wikiSearch(query) {
  const j = await api(WIKI, { action: 'query', list: 'search', srsearch: String(query).slice(0, 200), srlimit: '6' });
  return (j.query?.search || []).map((s) => ({ title: s.title, snippet: plain(s.snippet) }));
}

/** An article as plain text, cut to a length that is enough to check facts by. */
export async function wikiRead(title, max = 9000) {
  const j = await api(WIKI, { action: 'query', prop: 'extracts', explaintext: '1', redirects: '1', titles: String(title).slice(0, 200) });
  const p = j.query?.pages?.[0];
  if (!p || p.missing) return null;
  const text = String(p.extract || '');
  return { title: p.title, text: text.length > max ? `${text.slice(0, max)}\n[…the article goes on]` : text };
}

// Licences that allow printing with a credit. (Commons hosts only free files;
// this also keeps out anything marked otherwise.)
const FREE = /^(cc0|public domain|pd\b|pdm|cc[ -]by(-sa)?\b|cc by(-sa)? \d)/i;
const SHOWABLE = new Set(['image/jpeg', 'image/png', 'image/svg+xml', 'image/gif']);

function describe(p) {
  const ii = p.imageinfo?.[0];
  const m = ii?.extmetadata || {};
  const license = plain(m.LicenseShortName?.value);
  return ii && {
    file: p.title,
    description: plain(m.ImageDescription?.value).slice(0, 300),
    license,
    artist: plain(m.Artist?.value).slice(0, 100) || 'unknown',
    mime: ii.mime, width: ii.width, height: ii.height,
    thumb: ii.thumburl, page: ii.descriptionurl,
    free: FREE.test(license) || /^(cc0|pd)/i.test(plain(m.License?.value)),
  };
}

/** Freely licensed pictures matching a search: [{ file, description, license, artist, thumb, ... }] */
export async function commonsSearch(query, n = 6, width = 480) {
  const j = await api(COMMONS, {
    action: 'query', generator: 'search', gsrsearch: String(query).slice(0, 200), gsrnamespace: '6', gsrlimit: String(n * 2),
    prop: 'imageinfo', iiprop: 'url|extmetadata|mime|size', iiurlwidth: String(width),
  });
  return (j.query?.pages || []).sort((a, b) => (a.index ?? 0) - (b.index ?? 0)).map(describe)
    .filter((c) => c && c.free && SHOWABLE.has(c.mime) && c.thumb).slice(0, n);
}

/** One picture's bytes, for the model to look at or to keep. */
export async function fetchPicture(url, timeout = 20000) {
  const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(timeout) });
  if (!r.ok) throw new Error(`picture answered ${r.status}`);
  const type = (r.headers.get('content-type') || '').split(';')[0];
  if (!/^image\/(jpeg|png|gif|webp)$/.test(type)) throw new Error(`not a picture (${type})`);
  return { bytes: Buffer.from(await r.arrayBuffer()), type };
}

/**
 * Copy a Commons file to this server at print size.
 *   → { src: 'teaching/<hash>.jpg', credit, page }  (src is under /api/uploads)
 */
export async function keepCommonsPicture(file, dir) {
  const j = await api(COMMONS, { action: 'query', titles: file, prop: 'imageinfo', iiprop: 'url|extmetadata|mime|size', iiurlwidth: '1600' });
  const c = describe(j.query?.pages?.[0] || {});
  if (!c || !c.free || !c.thumb) throw new Error(`${file} is not a free picture`);
  const { bytes, type } = await fetchPicture(c.thumb);
  const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp' }[type];
  const name = `${createHash('sha1').update(file).digest('hex').slice(0, 20)}.${ext}`;
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, name), bytes);
  const credit = `${c.artist === 'unknown' ? 'Unknown author' : c.artist}, ${c.license}, via Wikimedia Commons`;
  return { src: `teaching/${name}`, credit: credit.slice(0, 220), page: c.page };
}
