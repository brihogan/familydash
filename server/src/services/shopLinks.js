/**
 * Where to order each badge's pin: its product page in the Curiosity Untamed
 * shop (shop.curiosityuntamed.com).
 *
 * The shop's product addresses don't follow the requirements pages' closely
 * enough to guess ("airplane-badge" sells as "airplanes-badge", "14881-2" as
 * "amusement-park-theme-park-badge"), so the shop's own product list is read
 * (its public store API) and each badge is matched, best evidence first:
 *   1. the product's description links to the badge's requirements page
 *   2. several do; the one with the badge's name
 *   3. the naming rule: the requirements slug, without or with "-badge"
 *   4. a product with the same name
 * The rest have no link stored, and shopUrlFor() falls back to a shop search
 * for the badge's name (which opens the product when there's one match).
 *
 * Refreshed when the server starts, if the links are over a week old.
 */
const SHOP = 'https://shop.curiosityuntamed.com';
const UA = 'FamilyDash-badge-links/1.0 (self-hosted family app)';
const WEEK = 7 * 24 * 3600 * 1000;

const path = (u) => {
  const m = /curiosityuntamed\.com(\/[^"\s<>?#]*)/.exec(u || '');
  return m ? `${m[1].replace(/\/+$/, '').toLowerCase()}/` : null;
};
const norm = (s) => String(s || '').toLowerCase().replace(/&#\d+;|&amp;/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
const core = (s) => norm(s).split(' ').filter((w) => w && !['badge', 'the', 'and', 'specific'].includes(w)).join(' ');

/** A badge's shop link: its product page, or a shop search for its name. */
export const shopUrlFor = (b) => b.shop_url
  || `${SHOP}/?s=${encodeURIComponent(String(b.name || '').replace(/\s*\(specific\)\s*/i, ' ').trim()).replace(/%20/g, '+')}&post_type=product`;

/** Match badges to shop products (pure; see the order above). → Map(badgeId → url) */
export function matchShopLinks(badges, products) {
  const byReq = new Map(), bySlug = new Map(), byName = new Map();
  for (const p of products) {
    const text = `${p.short_description || ''}${p.description || ''}`;
    for (const m of text.matchAll(/href=\\?"(https?:\/\/(?:www\.)?curiosityuntamed\.com\/[^"\\]+)/g)) {
      const k = path(m[1]);
      if (!byReq.has(k)) byReq.set(k, []);
      if (!byReq.get(k).includes(p)) byReq.get(k).push(p);
    }
    bySlug.set(p.slug, p);
    const n = core(p.name);
    if (!byName.has(n)) byName.set(n, []);
    byName.get(n).push(p);
  }
  const out = new Map();
  for (const b of badges) {
    const key = path(b.source_url);
    const slug = (key || '').replace(/\/$/, '').split('/').pop();
    const want = core(b.name);
    const back = (key && byReq.get(key)) || [];
    let pick = back.length === 1 ? back[0] : null;
    if (!pick && back.length > 1) {
      const named = back.filter((p) => core(p.name) === want);
      if (named.length === 1) [pick] = named;
    }
    if (!pick && slug) pick = [slug, slug.replace(/-badge$/, ''), `${slug}-badge`].map((s) => bySlug.get(s)).find(Boolean) || null;
    if (!pick && byName.get(want)?.length === 1) [pick] = byName.get(want);
    if (pick?.permalink) out.set(b.id, pick.permalink);
  }
  return out;
}

async function fetchProducts() {
  const all = [];
  for (let page = 1; page <= 40; page++) {
    const r = await fetch(`${SHOP}/wp-json/wc/store/v1/products?per_page=100&page=${page}`,
      { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(60000) });
    if (!r.ok) throw new Error(`the shop answered ${r.status}`);
    const batch = await r.json();
    all.push(...batch);
    const pages = Number(r.headers.get('x-wp-totalpages') || 0);
    if (!batch.length || (pages && page >= pages)) break;
    await new Promise((ok) => setTimeout(ok, 500));            // gently
  }
  return all;
}

/** Read the shop and store every badge's link. → { products, linked, badges } */
export async function refreshShopLinks(db, { products } = {}) {
  products ||= await fetchProducts();
  if (!products.length) throw new Error('the shop listed no products');
  const badges = db.prepare('SELECT id, name, source_url FROM badges').all();
  const links = matchShopLinks(badges, products);
  const set = db.prepare('UPDATE badges SET shop_url = ? WHERE id = ?');
  db.transaction(() => { for (const b of badges) set.run(links.get(b.id) || null, b.id); })();
  db.prepare(`INSERT INTO app_settings (key, value) VALUES ('shop_links_at', ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value`).run(new Date().toISOString());
  return { products: products.length, linked: links.size, badges: badges.length };
}

/** On start: refresh in the background if the links are missing or over a week old. */
export function refreshShopLinksIfStale(db) {
  const at = db.prepare(`SELECT value FROM app_settings WHERE key = 'shop_links_at'`).get()?.value;
  if (at && Date.now() - Date.parse(at) < WEEK) return;
  refreshShopLinks(db)
    .then((r) => console.log(`[shop] linked ${r.linked} of ${r.badges} badges to the Curiosity Untamed shop (${r.products} products)`))
    .catch((e) => console.log(`[shop] could not read the shop: ${e.message}`));
}
