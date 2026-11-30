#!/usr/bin/env node
/**
 * Scrape CuriosityUntamed badge detail pages and merge them into
 * CuriosityUntamed/badges.json + the image folder.
 *
 *   CU_COOKIE='wordpress_logged_in_xxx=…' node server/scripts/scrapeCuBadges.js [--mode=missing|emoji|slugs] [--slugs=a,b,c] [--dry]
 *
 * Modes
 *   missing  (default)  Fetch every slug in the sitemap that's not in our JSON
 *                       (i.e. the 96 the audit script surfaces).
 *   emoji               Re-fetch every badge in the DB that has no image_file
 *                       so we can backfill the 151 emoji-only rows.
 *   slugs               Fetch a comma-separated list of slugs (one-off use).
 *   snapshot            Fetch EVERY badge page into a dated folder,
 *                       CuriosityUntamed/raw-YYYY-MM-DD/, and do nothing else:
 *                       no parsing, no badges.json, no DB, no images. This is
 *                       step one of a library refresh — CU edits and adds
 *                       badges every month, and a refresh has to be reviewed
 *                       as a diff before anything is applied. Resumable: pages
 *                       already in the folder are skipped. --date=YYYY-MM-DD
 *                       continues an earlier day's folder.
 *
 * Auth
 *   Badge detail pages are behind CU's member auth. Set CU_COOKIE to the full
 *   `Cookie:` header value from a logged-in browser session. The simplest way:
 *     1. Open any badge page logged in.
 *     2. DevTools → Network → click any /badges/… request.
 *     3. Copy the Cookie request header value (whole string).
 *     4. Export it: `export CU_COOKIE='…'`.
 *   The cookie usually lasts a few weeks. If scrapes start returning the
 *   "Unauthorized Access" title, refresh it the same way.
 *
 * What gets written
 *   - Raw HTML cached to CuriosityUntamed/raw/{slug}.html (so re-parsing is
 *     free and we don't re-hit the site).
 *   - Parsed badge merged into CuriosityUntamed/badges.json (idempotent — if
 *     the slug already exists, fields are updated).
 *   - Image downloaded to CuriosityUntamed/images/{slug}.{ext}.
 *
 * After it runs, follow up with `node server/scripts/importBadges.js` to push
 * the new entries into the dev DB. See WORK_LOG for the prod runbook.
 *
 * Throttle: ~1 req/sec by default. Override with REQUEST_DELAY_MS env.
 */

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import Database from 'better-sqlite3';
import { parseLevels, normalize } from './parseScrapedTexts.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const CU_DIR       = join(__dirname, '../../../CuriosityUntamed');
const BADGES_JSON  = join(CU_DIR, 'badges.json');
const IMAGES_JSON  = join(CU_DIR, 'badge_images.json');
const IMAGES_DIR   = join(CU_DIR, 'images');
const RAW_DIR      = join(CU_DIR, 'raw');
const DB_PATH      = join(__dirname, '../../data/family.db');

const SITEMAP_URLS = [
  'https://curiosityuntamed.com/page-sitemap.xml',
  'https://curiosityuntamed.com/page-sitemap2.xml',
];

const REQUEST_DELAY_MS = parseInt(process.env.REQUEST_DELAY_MS || '1000', 10);

const args = process.argv.slice(2).reduce((m, a) => {
  if (a.startsWith('--')) {
    const [k, v] = a.slice(2).split('=');
    m[k] = v === undefined ? true : v;
  }
  return m;
}, {});

const MODE     = args.mode || 'missing';
const SNAPSHOT_DIR = join(CU_DIR, `raw-${args.date || new Date().toISOString().slice(0, 10)}`);
const DRY_RUN  = !!args.dry;
const SLUG_ARG = (args.slugs || '').split(',').map(s => s.trim()).filter(Boolean);

// Side-effect guards live in main() so the module stays importable from
// sibling scripts without requiring CU_COOKIE / mkdir-ing CU dirs at
// import time.

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

async function fetchSitemapSlugs() {
  const slugs = new Set();
  for (const url of SITEMAP_URLS) {
    const r = await fetch(url);
    const xml = await r.text();
    for (const m of xml.matchAll(/\/badges\/([a-z0-9-]+)\/?/g)) slugs.add(m[1]);
  }
  return slugs;
}

async function fetchBadgeHtml(slug, dir = RAW_DIR) {
  const cached = join(dir, `${slug}.html`);
  if (existsSync(cached) && !args.refetch) {
    return readFileSync(cached, 'utf8');
  }
  const url = `https://curiosityuntamed.com/badges/${slug}/`;
  const res = await fetch(url, {
    headers: {
      Cookie: process.env.CU_COOKIE,
      'User-Agent': 'Mozilla/5.0 FamilyDash badge scraper',
      Accept: 'text/html',
    },
    redirect: 'follow',
  });
  if (!res.ok) throw new Error(`${slug}: HTTP ${res.status}`);
  const html = await res.text();
  if (/<title>Unauthorized Access/i.test(html)) {
    throw new Error(`${slug}: still hitting unauth — refresh CU_COOKIE`);
  }
  writeFileSync(cached, html);
  return html;
}

// ─── Parser ───────────────────────────────────────────────────────────────
// The exact CU markup isn't known until we see an authenticated page. This
// parser is structured so each field is independent — if a heuristic misses,
// the rest of the badge still imports usefully and we can refine later.
export function parseBadgeHtml(slug, html) {
  const out = {
    name: null,
    slug,
    url: `https://curiosityuntamed.com/badges/${slug}/`,
    category: null,
    author: null,
    isSpecific: /-specific/.test(slug) || /Specific/.test(slug),
    note: null,
    disclaimer: null,
    levels: {},
    optionalRequirements: [],
    relatedBadges: [],
    imageUrl: null,
    imageFile: null,
  };

  // Name: prefer <h1 class="entry-title"> or first <h1>, then <title>
  const h1   = html.match(/<h1[^>]*class="[^"]*entry-title[^"]*"[^>]*>([^<]+)</i)?.[1]
            || html.match(/<h1[^>]*>([^<]+)</i)?.[1];
  const ogTitle = html.match(/<meta property="og:title"\s+content="([^"]+)"/i)?.[1];
  const docTitle = html.match(/<title>([^<]+)<\/title>/i)?.[1];
  out.name = (h1 || ogTitle || docTitle || '').replace(/\s*[-|]\s*Curiosity Untamed.*$/i, '').trim() || null;

  // Image: og:image is the most reliable place. Fall back to first image in
  // the post content that looks like a CU upload.
  const og = html.match(/<meta property="og:image"\s+content="([^"]+)"/i)?.[1];
  const inlineImg = html.match(/<img[^>]+src="(https:\/\/(?:www\.)?(?:curiosityuntamed|questclubs)\.com\/wp-content\/uploads\/[^"]+\.(?:jpg|jpeg|png))"/i)?.[1];
  out.imageUrl = og || inlineImg || null;

  // Category: usually breadcrumb "… › Discover X › Slug" or a sidebar tag.
  // Try several patterns; first match wins.
  const catPatterns = [
    /Area of Discovery[^<]*<[^>]*>\s*<[^>]*>\s*([^<]+)</i,
    />(Discover (?:Agriculture|Art|Character|Health[^<]*|the Home|Knowledge|the Outdoors|Science[^<]*|the World))</i,
  ];
  for (const p of catPatterns) {
    const m = html.match(p);
    if (m) { out.category = m[1].replace(/&amp;/g, '&').trim(); break; }
  }

  // Author byline: WordPress usually emits `<span class="author">` or
  // "Posted by Name".
  const author = html.match(/class="author[^"]*"[^>]*>\s*(?:<[^>]+>)?\s*([^<]+?)\s*</i)?.[1]
              || html.match(/Posted by[^>]*>\s*([^<]+)/i)?.[1];
  if (author) out.author = author.trim();

  // Levels + optionals: extract the entry-content, convert to a flat plain-
  // text dump (preserving line breaks so each <p>_____N. row lands on its
  // own line), then hand off to parseScrapedTexts.parseLevels which already
  // handles starred markers, multi-line continuations, the "Optional
  // Requirements;" section header, and the cross-area sentinel logic.
  // CU pages render each requirement as `<p>_____N.* text</p>` — the old
  // <li>-based heuristic in this file missed every single one of them.
  const contentMatch = html.match(/<div[^>]*class="[^"]*entry-content[^"]*"[^>]*>([\s\S]*?)<\/article>/i)
                    || html.match(/<div[^>]*class="[^"]*entry-content[^"]*"[^>]*>([\s\S]*?)<\/div>\s*<\/div>/i);
  // Try to scope down to the post body. Elementor pages (most newer CU
  // badges) use `theme-post-content` widget; older pages use entry-content.
  // Fall back to full HTML if neither matches.
  const contentHtml = contentMatch?.[1]
    || html.match(/<div[^>]*theme-post-content[^>]*>([\s\S]*?)<footer/i)?.[1]
    || html.match(/<main[^>]*>([\s\S]*?)<\/main>/i)?.[1]
    || html;
  const contentText = htmlToText(contentHtml);
  const parsedLevels = parseLevels(normalize(contentText));
  const { levels, optionalRequirements } = parsedLevels;
  // Post-process: strip any boilerplate the continuation logic absorbed
  // into the LAST requirement of each level + the LAST optional. Footer
  // chrome (Disclaimer, Copyright, Contact Us, JS snippets) tends to
  // follow the badge content with no clean DOM boundary on Elementor
  // pages, so we clip at the first sentinel.
  const clipFooter = (text) => clipAtSentinel(text || '');
  for (const lv of Object.values(levels)) {
    for (const r of lv.requirements || []) r.text = clipFooter(r.text);
  }
  for (const o of optionalRequirements) o.text = clipFooter(o.text);
  out.levels = levels;
  out.optionalRequirements = optionalRequirements;
  // Which page layout this was, anything the parser was unsure of, and — for a
  // page with no Instructions block — the rows it could read but not assign.
  out.layout = parsedLevels.layout || 'sections';
  out.warnings = parsedLevels.warnings || [];
  if (parsedLevels.unassigned) {
    out.unassigned = parsedLevels.unassigned.map((r) => ({ ...r, text: clipFooter(r.text) }));
  }

  return out;
}

// Trim a string at the first occurrence of a footer-chrome sentinel.
// These markers appear at the bottom of every CU badge page and the
// continuation-append logic was greedily absorbing them into the last
// req's text. Trim returns the substring before the sentinel.
const FOOTER_SENTINELS = [
  /\n\s*Disclaimer\s*:/i,
  /\n\s*Copyright\s+©/i,
  /\n\s*BADGE TRACKING/i,
  /\n\s*Quick Links/i,
  /\n\s*Contact Us\s*$/im,
  /\n\s*Curiosity Untamed LLC/i,
  /\n\s*Curious about our badges/i,
  /\n\s*Designed with a love/i,
  /\n\s*Ask Anything, Explore Everything/i,
  /\n\s*const lazyloadRunObserver/, // inline JS
];
function clipAtSentinel(text) {
  let cutAt = text.length;
  for (const re of FOOTER_SENTINELS) {
    const m = text.match(re);
    if (m && m.index < cutAt) cutAt = m.index;
  }
  return text.slice(0, cutAt).trim();
}

// Convert a chunk of HTML to a plain-text stream the way a browser's
// innerText would — block elements become newlines, inline whitespace
// collapses. Just enough to feed parseLevels which expects each row to
// be on its own line.
function htmlToText(html) {
  return html
    // Block elements → leading newline
    .replace(/<\/?(p|div|li|ul|ol|h[1-6]|br)[^>]*>/gi, '\n')
    // Drop all other tags
    .replace(/<[^>]+>/g, '')
    // Common entities
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#8211;/g, '–')
    .replace(/&#8212;/g, '—')
    .replace(/&#8217;/g, '’')
    .replace(/&#8220;|&#8221;/g, '"')
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    // Collapse runs of whitespace inside lines (but keep newlines)
    .split('\n').map(l => l.replace(/[ \t]+/g, ' ').trim()).join('\n')
    // Collapse blank line runs
    .replace(/\n{3,}/g, '\n\n');
}

async function downloadImage(slug, imageUrl) {
  if (!imageUrl) return null;
  const ext = (imageUrl.match(/\.(jpe?g|png)(?:\?|$)/i)?.[1] || 'jpg').toLowerCase().replace('jpeg', 'jpg');
  const target = join(IMAGES_DIR, `${slug}.${ext}`);
  if (existsSync(target)) return `images/${slug}.${ext}`;
  const r = await fetch(imageUrl);
  if (!r.ok) { console.warn(`  ! image ${imageUrl} → HTTP ${r.status}`); return null; }
  const buf = Buffer.from(await r.arrayBuffer());
  writeFileSync(target, buf);
  return `images/${slug}.${ext}`;
}

// ─── Slug source ──────────────────────────────────────────────────────────

async function resolveTargetSlugs() {
  if (MODE === 'slugs') {
    if (SLUG_ARG.length === 0) throw new Error('--mode=slugs requires --slugs=a,b,c');
    return SLUG_ARG;
  }
  const cu = JSON.parse(readFileSync(BADGES_JSON, 'utf8'));
  const known = new Set(cu.badges.map(b => b.slug));

  if (MODE === 'snapshot') {
    // Everything the sitemap lists, plus everything we hold — a slug of ours
    // that has left the sitemap is worth one request to learn whether it was
    // retired or renamed. Certificate pages live under /badges/ but are not
    // badges.
    const sitemap = await fetchSitemapSlugs();
    return [...new Set([...sitemap, ...known])]
      .filter((s) => s && !/certificates?(-level-\d)?$/.test(s) && !/-certificates-/.test(s))
      .sort();
  }
  if (MODE === 'missing') {
    const sitemap = await fetchSitemapSlugs();
    return [...sitemap].filter(s => !known.has(s)).sort();
  }
  if (MODE === 'emoji') {
    const db = new Database(DB_PATH, { readonly: true });
    const rows = db.prepare(
      `SELECT slug FROM badges WHERE is_award = 0 AND (image_file IS NULL OR image_file = '')`
    ).all();
    db.close();
    return rows.map(r => r.slug);
  }
  throw new Error(`unknown --mode=${MODE}`);
}

// ─── Main ─────────────────────────────────────────────────────────────────

async function main() {
  if (!process.env.CU_COOKIE && !DRY_RUN) {
    console.error('error: CU_COOKIE env var required (use --dry to test without it).');
    console.error("Hint: export CU_COOKIE='wordpress_logged_in_…=…; wp-…=…'");
    process.exit(1);
  }
  if (!existsSync(RAW_DIR))    mkdirSync(RAW_DIR,    { recursive: true });
  if (!existsSync(IMAGES_DIR)) mkdirSync(IMAGES_DIR, { recursive: true });
  console.log(`mode=${MODE}  dry=${DRY_RUN}`);
  const slugs = await resolveTargetSlugs();
  console.log(`targets: ${slugs.length}`);

  if (DRY_RUN) {
    slugs.slice(0, 20).forEach(s => console.log(`  ${s}`));
    if (slugs.length > 20) console.log(`  …and ${slugs.length - 20} more`);
    return;
  }

  if (MODE === 'snapshot') {
    if (!existsSync(SNAPSHOT_DIR)) mkdirSync(SNAPSHOT_DIR, { recursive: true });
    const failed = [];
    let fetched = 0, had = 0, unauthRun = 0;
    for (const slug of slugs) {
      if (existsSync(join(SNAPSHOT_DIR, `${slug}.html`))) { had++; continue; }
      try {
        await fetchBadgeHtml(slug, SNAPSHOT_DIR);
        fetched++; unauthRun = 0;
        if (fetched % 25 === 0) console.log(`  ${fetched + had}/${slugs.length}`);
      } catch (e) {
        failed.push({ slug, error: e.message });
        console.warn(`  ✗ ${e.message}`);
        // A dead cookie fails every page the same way — stop rather than
        // send eight hundred requests that cannot succeed.
        unauthRun = /unauth/i.test(e.message) ? unauthRun + 1 : 0;
        if (unauthRun >= 3) {
          console.error('\nThree pages in a row came back unauthorised. Refresh CU_COOKIE and re-run — pages already saved are kept.');
          break;
        }
      }
      await sleep(REQUEST_DELAY_MS);
    }
    writeFileSync(join(SNAPSHOT_DIR, '_manifest.json'), JSON.stringify({
      takenAt: new Date().toISOString(), targets: slugs.length,
      saved: fetched + had, fetchedThisRun: fetched, failed,
    }, null, 2));
    console.log(`\nSnapshot: ${fetched + had}/${slugs.length} pages in ${SNAPSHOT_DIR}`);
    console.log(`  fetched this run ${fetched}, already there ${had}, failed ${failed.length}`);
    return;
  }

  const cu        = JSON.parse(readFileSync(BADGES_JSON, 'utf8'));
  const imageMap  = existsSync(IMAGES_JSON) ? JSON.parse(readFileSync(IMAGES_JSON, 'utf8')) : {};
  const bySlug    = new Map(cu.badges.map(b => [b.slug, b]));

  let ok = 0, fail = 0;
  for (const slug of slugs) {
    try {
      const html   = await fetchBadgeHtml(slug);
      const parsed = parseBadgeHtml(slug, html);
      const file   = await downloadImage(slug, parsed.imageUrl);
      if (file) parsed.imageFile = file;
      if (parsed.imageUrl) imageMap[slug] = parsed.imageUrl;

      const existing = bySlug.get(slug);
      if (existing) {
        // Backfill missing fields without clobbering good data
        for (const k of Object.keys(parsed)) {
          if (parsed[k] && !existing[k]) existing[k] = parsed[k];
        }
        if (parsed.imageFile) existing.imageFile = parsed.imageFile;
        // optionalRequirements / levels: replace existing only when it
        // looks empty/short and the new parse found more. Don't clobber
        // anything else.
        const existingOpt = Array.isArray(existing.optionalRequirements) ? existing.optionalRequirements.length : 0;
        if (existingOpt === 0 && parsed.optionalRequirements.length > 0) {
          existing.optionalRequirements = parsed.optionalRequirements;
        }
        const existingLevels = Object.values(existing.levels || {});
        const existingHasAnyReq = existingLevels.some((lv) => (lv?.requirements?.length || 0) > 0);
        if (!existingHasAnyReq && Object.keys(parsed.levels).length > 0) {
          existing.levels = parsed.levels;
        }
      } else {
        cu.badges.push(parsed);
        bySlug.set(slug, parsed);
      }
      ok++;
      process.stdout.write(`. ${slug}\n`);
    } catch (e) {
      fail++;
      console.warn(`  ✗ ${slug}: ${e.message}`);
    }
    await sleep(REQUEST_DELAY_MS);
  }

  // Update metadata block + write
  cu.metadata = cu.metadata || {};
  cu.metadata.lastScrape = {
    date: new Date().toISOString().slice(0, 10),
    mode: MODE,
    attempted: slugs.length,
    succeeded: ok,
    failed: fail,
  };
  cu.metadata.totalBadges = cu.badges.length;
  writeFileSync(BADGES_JSON, JSON.stringify(cu, null, 2));
  writeFileSync(IMAGES_JSON, JSON.stringify(imageMap, null, 2));

  console.log(`\nDone. ok=${ok} fail=${fail}. Now run: node server/scripts/importBadges.js`);
}

// Only run main() when invoked directly as a CLI — keeps parseBadgeHtml
// safe to import from sibling scripts (e.g. reparseFromCache.js).
const IS_CLI = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (IS_CLI) {
  main().catch((e) => { console.error(e); process.exit(1); });
}
