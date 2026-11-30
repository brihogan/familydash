#!/usr/bin/env node
/**
 * Parse the raw text dumps captured by the Chrome-MCP scrape into structured
 * badge entries, matching the schema in CuriosityUntamed/badges.json.
 *
 *   node server/scripts/parseScrapedTexts.js /tmp/cu-scrape-raw-texts.json
 *
 * The browser's innerText extraction collapses line breaks unreliably (e.g.
 * "Preschool: Do three requirements..._____ 1.* …" appears without newline
 * between header and first requirement; "Discover the Homeby Kerry Cordy"
 * loses the space between category and author). This parser handles those
 * cases by:
 *   - Inserting synthetic newlines before each `_____` underscore-marker
 *   - Inserting newlines before each Level/Preschool/Optional section header
 *   - Matching star markers anywhere (before number `*N.`, after `N.*`,
 *     space-separated ` *N.`, etc.)
 *   - Accepting both "Do N requirements" and "Choose N requirements" header
 *     verbs (CU's authors use both)
 *
 * Output: writes /tmp/cu-parsed-badges.json with the same shape badges.json
 * expects, ready to feed into mergeScrapedBadges.js.
 */

import { readFileSync, writeFileSync } from 'fs';
import { fileURLToPath } from 'url';

// Run as CLI when invoked directly (`node parseScrapedTexts.js …`);
// importable as a library too (used by scrapeCuBadges.js for parseLevels +
// normalize). Module-level CLI behaviour gated below.
const IS_CLI = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];

const inFile  = process.argv[2] || '/tmp/cu-scrape-raw-texts.json';
const outFile = process.argv[3] || '/tmp/cu-parsed-badges.json';

const raws = IS_CLI ? JSON.parse(readFileSync(inFile, 'utf8')) : {};

const LEVEL_KEY = {
  'Preschool': 'preschool',
  'Level 1':   'level1',
  'Level 2':   'level2',
  'Level 3':   'level3',
  'Level 4':   'level4',
  'Level 5':   'level5',
};
const WORD_TO_N = { zero:0,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,
  thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19,twenty:20 };
function parseCount(w) {
  // Accept either a number word ("three") or a digit string ("3"). Returns
  // null on neither, so the caller falls back to actual.length.
  if (!w) return null;
  const k = String(w).toLowerCase();
  if (WORD_TO_N[k] != null) return WORD_TO_N[k];
  const n = parseInt(k, 10);
  return Number.isFinite(n) ? n : null;
}

// Categories CU uses; matched as standalone substring after the badge name.
const CATEGORIES = [
  'Discover Agriculture',
  'Discover Art',
  'Discover Character',
  'Discover Health & Safety',
  'Discover the Home',
  'Discover Knowledge',
  'Discover the Outdoors',
  'Discover Science & Technology',
  'Discover the World',
];

export function normalize(text) {
  // The browser's innerText smashes together lines that should be separate.
  // Re-insert newlines before each structural marker so the parser can split
  // cleanly. Order matters: insert before headers + requirements + optional
  // section, then collapse runs of newlines.
  let t = text;
  // Newline before each `_____` (requirement marker). Lookbehind excludes
  // BOTH newline (already on its own line) AND underscore (so the regex
  // doesn't re-match starting from position N of a long run, which would
  // split `_____` into `_` + `\n____`).
  t = t.replace(/(?<![\n_])(_{3,})/g, '\n$1');
  // The flat layout (see parseFlatLayout) puts level names INSIDE requirement
  // text — "Level 4 and Level 5: Find out more…" — and its real structure is
  // already one block per line. Splitting on level names there would break
  // those sentences in two, so the header pass below is for the old
  // per-level layout only.
  const flat = isFlatLayout(t);
  // Newline before each level / preschool / optional section header. Headers
  // may use ":", " – ", " — ", " - ", or no separator before "_____" (Optional
  // sometimes has none). We just need to spot the section name so the line
  // parser can take it from there. SKIP if the match falls inside an open
  // parenthetical — "Level 2 – 3" inside "(Level 2 – 3, Level 3 – 4)" is
  // continuation prose, not a section header.
  if (!flat) t = t.replace(
    /(?<!\n)(\s)(Preschool\s*[:–—-]|Level\s*[1-5]\s*[:–—-]|Optional Requirements?\s*[:–—-]?(?=\s|_))/g,
    (match, _sp, hdr, offset, full) => {
      const before = full.slice(0, offset);
      const opens  = (before.match(/\(/g) || []).length;
      const closes = (before.match(/\)/g) || []).length;
      if (opens > closes) return match;  // still inside parens — leave it
      return '\n' + hdr;
    }
  );
  // Newline before each category mention so it stands alone
  for (const c of CATEGORIES) {
    const esc = c.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
    t = t.replace(new RegExp(`(?<!\\n)(${esc})(?!\\n)`, 'g'), '\n$1\n');
  }
  // Collapse 3+ blank lines to 2
  t = t.replace(/\n{3,}/g, '\n\n');
  return t;
}

function parseRequirement(raw) {
  // Match patterns:
  //   *N. text     /  N.* text  /  N text (no period, no star — fallback)
  //   Sometimes the number/star pattern is `*1.` or `1*.` or `1.*` or ` *1`
  const m = raw.match(/^\s*\*?\s*(\d+)\s*\.?\s*\*?\s*(.+?)\s*$/);
  if (!m) return null;
  const number = parseInt(m[1], 10);
  // Starred if any '*' appears in the raw before the actual text content
  const starred = /^\s*\*?\s*\d+\s*\.?\s*\*/.test(raw) || /^\s*\*/.test(raw);
  return { number, starred, text: m[2].trim() };
}

// ─── Flat layout ──────────────────────────────────────────────────────────────
// Since mid-2026 CU publishes badges as ONE numbered list, with the levels
// described up front instead of sectioned:
//
//   Instructions:
//   Preschool (ages 3-5): Complete requirements #1 and #2 and choose one more. (Three total)
//   Level 1 (grades K-2): Complete requirements #1-3 and choose two more. (Five total)
//   …
//   _____1. …
//   _____2. …
//
// There are no "*" markers; which requirements are required is carried by the
// "#1-N" ranges. Three variants turn up:
//   range         the above
//   all           "Do all requirements listed below." — no levels at all; any
//                 that don't apply are named only in a prose note
//   unstructured  a numbered list with no instructions block (a page CU has
//                 not finished converting) — levels cannot be recovered
//
// Output keeps the shape the old per-level layout produced, because
// importBadges.js stores each level's NEWLY required rows and derives pick
// counts as totalRequired − starredCount:
//   levels[lvl].requirements  the rows that first become required at lvl
//   levels[lvl].starredCount  how many of those there are
//   levels[lvl].totalRequired starredCount + the level's "choose N more"
// plus cumulativeRequired / optionalPicks / siteTotal for anything that wants
// the page's own numbers.
const LEVEL_ORDER  = ['preschool', 'level1', 'level2', 'level3', 'level4', 'level5'];
const REQ_MARK_RE  = /^_{2,}\s*\*?\s*(\d+)\s*[.)]?\s*\*?\s*(.*)$/;
const RANGE_HINT   = /(?:Complete|Do)\s+requirements?\s+#\s*\d/i;
const DO_ALL_HINT  = /\bDo all (?:of the )?requirements?\b/i;
// An old-layout section header, wherever it sits: "Level 1: Do four requirements
// including the two starred". Some old pages only reach their first one after
// a few numbered rows (or misspell the first — "Preschools:"), so its absence
// ahead of the first requirement proves nothing; it has to be absent entirely.
const OLD_SECTION  = /(?:Preschools?|Level\s*[1-5])\s*[:–—-]\s*(?:the\s+)?(?:Do|Choose|Complete)\s+(?:the\s+)?\w+\s+(?:starred\s+)?requirements?/i;

function levelKeyOf(raw) {
  const name = raw.replace(/\s+/g, ' ').replace(/level/i, 'Level').replace(/preschool/i, 'Preschool');
  return LEVEL_KEY[name] || null;
}

function isFlatLayout(text) {
  const firstReq = text.search(/_{3,}\s*\*?\s*\d/);
  const head = firstReq < 0 ? text : text.slice(0, firstReq);
  if (RANGE_HINT.test(head)) return true;
  // "all" and "unstructured" have no old-style section header anywhere.
  return firstReq >= 0 && !OLD_SECTION.test(text);
}

// "Complete requirements #1 and #2 and choose one more. (Three total)"
function parseRangeInstruction(tail) {
  const m = tail.match(
    /(?:Complete|Do)\s+requirements?\s+(.*?)(?=\s*,?\s*and\s+(?:then\s+)?(?:choose|pick|select)\b|\s+plus\b|[.(]|$)/i
  );
  if (!m) return null;
  const required = new Set();
  const rest = m[1].replace(
    /#?\s*(\d+)\s*(?:[-–—]|through|thru|to)\s*#?\s*(\d+)/gi,
    (_, a, b) => { for (let i = +a; i <= +b; i++) required.add(i); return ' '; }
  );
  for (const x of rest.matchAll(/#?\s*(\d+)/g)) required.add(+x[1]);
  if (!required.size) return null;
  const choose = tail.match(/(?:choose|pick|select)\s+(?:any\s+)?(\w+)\s+(?:more|others?|additional|optional)/i);
  const total  = tail.match(/\(\s*(\w+)\s+total\s*\)/i);
  return {
    required,
    choose:    choose ? (parseCount(choose[1]) ?? 0) : 0,
    siteTotal: total ? parseCount(total[1]) : null,
  };
}

export function parseFlatLayout(lines) {
  const firstReq = lines.findIndex((l) => REQ_MARK_RE.test(l));
  if (firstReq < 0) return null;
  const head = lines.slice(0, firstReq);

  const instr = [];
  for (const l of head) {
    const h = l.match(/^(Preschool|Level\s*[1-5])\b[^:]*:\s*(.*)$/i);
    const parsed = h && parseRangeInstruction(h[2]);
    if (parsed) instr.push({ key: levelKeyOf(h[1]), ...parsed });
  }
  const sectioned = lines.some((l) => OLD_SECTION.test(l));
  const layout = instr.length ? 'range'
    : sectioned ? null
    : head.some((l) => DO_ALL_HINT.test(l)) ? 'all'
    : 'unstructured';
  if (!layout) return null;   // old per-level layout — parseLevels handles it

  // Every numbered row, with what follows it folded in. After the first
  // marker NOTHING is a section header: a line like "Level 2: What training
  // do you need?" is part of the requirement above it.
  //
  // Numbering that goes BACKWARDS is not a new requirement. Two things cause
  // it on live pages: a sub-list that reuses the marker ("_____14. Low salt"
  // under a requirement about diets), and the previous edition's rows left
  // pasted beneath the new ones (Kindness: #1-29, then the old #7-31). Either
  // way those rows are set aside and reported, never added to the badge. The
  // run ends when the main sequence picks up where it left off. A number that
  // merely REPEATS the one before it ("5, 5, 6") is a typo, and that row is a
  // requirement in its own right — and so is a LONE out-of-sequence row
  // ("14, 1, 15"), which is a real requirement with a mistyped number.
  const reqs = [];
  const setAside = [];
  const trailer = [];
  const restarts = [];
  let cur = null, inTrailer = false, maxMain = 0, inAside = false, lastAside = 0, seq = 0;
  for (const l of lines.slice(firstReq)) {
    const m = l.match(REQ_MARK_RE);
    if (m && !inTrailer) {
      const n = +m[1];
      cur = { number: n, text: m[2].trim(), seq: seq++ };
      const backwards = n < maxMain;
      if (inAside && n !== lastAside + 1 && n > maxMain) inAside = false;       // main sequence resumes
      if (!inAside && backwards) { inAside = true; restarts.push({ at: n, after: maxMain, rows: [] }); }
      if (inAside) { restarts[restarts.length - 1].rows.push(cur); lastAside = n; }
      else { reqs.push(cur); maxMain = Math.max(maxMain, n); }
      continue;
    }
    if (/^Optional Requirements?\s*[:;–—-]?\s*$/i.test(l)) continue;   // decorative divider
    // A links block after the list belongs to the page, not to whichever
    // requirement happens to come last. Everything from here on is kept
    // aside rather than folded into that requirement's text.
    if (/^Third[- ]Party Resources?\b/i.test(l)) { cur = null; inTrailer = true; }
    if (inTrailer) { trailer.push(l); continue; }
    if (cur) cur.text = (cur.text + '\n' + l).trim();
  }

  const out = { levels: {}, optionalRequirements: [], layout, warnings: [] };
  if (trailer.length) out.resources = trailer.join('\n');
  for (const run of restarts) {
    if (run.rows.length === 1) {
      // one stray row: keep it as a requirement, in its place on the page
      reqs.push(run.rows[0]);
      out.warnings.push(`requirement #${run.at} is out of sequence after #${run.after} — kept; its number is probably a typo`);
    } else {
      setAside.push(...run.rows);
      out.warnings.push(`numbering restarts at #${run.at} after #${run.after} — a sub-list or leftover rows; `
        + `${run.rows.length} rows set aside, not treated as requirements`);
    }
  }
  reqs.sort((a, b) => a.seq - b.seq);
  if (setAside.length) out.setAside = setAside.map((r) => ({ number: r.number, text: r.text }));
  // Required numbers resolve to the FIRST row carrying that number; a later
  // row with the same number is a separate requirement and stays optional.
  const byNumber = new Map();
  for (const r of reqs) {
    if (byNumber.has(r.number)) out.warnings.push(`requirement #${r.number} appears twice`);
    else byNumber.set(r.number, r);
  }

  if (layout === 'range') {
    const assigned = new Set();       // requirement numbers
    const usedRows = new Set();       // the rows those numbers resolved to
    instr.sort((a, b) => LEVEL_ORDER.indexOf(a.key) - LEVEL_ORDER.indexOf(b.key));
    for (const lv of instr) {
      if (!lv.key) continue;
      const fresh = [...lv.required].sort((a, b) => a - b).filter((n) => !assigned.has(n));
      const rows = [];
      for (const n of fresh) {
        assigned.add(n);
        const r = byNumber.get(n);
        if (r) { usedRows.add(r); rows.push({ number: n, starred: true, text: r.text }); }
        else out.warnings.push(`${lv.key} requires #${n}, which is not on the page`);
      }
      if (lv.siteTotal != null && lv.siteTotal !== lv.required.size + lv.choose) {
        out.warnings.push(
          `${lv.key}: page says ${lv.siteTotal} total but lists ${lv.required.size} required + ${lv.choose} to choose`
        );
      }
      out.levels[lv.key] = {
        totalRequired: rows.length + lv.choose,
        starredCount: rows.length,
        requirements: rows,
        cumulativeRequired: lv.required.size,
        optionalPicks: lv.choose,
        siteTotal: lv.siteTotal,
      };
    }
    out.optionalRequirements = reqs.filter((r) => !usedRows.has(r))
      .map((r) => ({ number: r.number, starred: false, text: r.text, level: null }));
  } else if (layout === 'all') {
    // Every requirement, at every level the badge is offered. Levels it is
    // NOT offered at are named only in prose: "…it is not offered to Preschool
    // and Level 1 members."
    const excluded = new Set();
    for (const l of head) {
      const m = l.match(/\bnot\s+(?:offered|available|open)\s+(?:to|for|at)\s+([^.]*)/i);
      if (!m) continue;
      for (const x of m[1].matchAll(/Preschool|Level\s*[1-5]/gi)) excluded.add(levelKeyOf(x[0]));
    }
    for (const key of LEVEL_ORDER) {
      if (excluded.has(key)) continue;
      out.levels[key] = {
        totalRequired: reqs.length,
        starredCount: reqs.length,
        requirements: reqs.map((r) => ({ number: r.number, starred: true, text: r.text })),
        cumulativeRequired: reqs.length,
        optionalPicks: 0,
        siteTotal: null,
      };
    }
  } else {
    // No instructions block: we can read the list but not who must do what.
    // Hand the rows back unassigned so a refresh can keep the level split it
    // already has rather than flattening the badge.
    out.unassigned = reqs.map((r) => ({ number: r.number, text: r.text }));
    out.warnings.push('no Instructions block — level assignment cannot be read from this page');
  }
  return out;
}

export function parseLevels(text) {
  // Walk the text and find each level section + the lines inside.
  //
  // Some badges (e.g. Marshmallow) use a "shared starred requirements"
  // layout where every level header appears in a row at the top, then a
  // single set of starred requirements applies to all of them, then the
  // optional pool. We detect that by remembering any level that opened
  // with zero requirements right before another level header arrives —
  // those get pushed into `sharedQueue` and every subsequent starred
  // requirement is duplicated into them until the optional section opens.
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
  const flat = parseFlatLayout(lines);
  if (flat) return flat;
  const out = { levels: {}, optionalRequirements: [], layout: 'sections', warnings: [] };
  let currentSection = null; // 'preschool' | 'level1' | … | '_optional'
  let currentTotal   = null;
  let currentStarred = null;
  const sharedQueue = [];   // sections that should receive subsequent reqs
  let pendingReq = null;    // current requirement still accumulating continuation lines

  // Flush the in-progress requirement into the current section (and any
  // shared sections). Used both inline (when the next req/header arrives)
  // and at end-of-loop.
  //
  // Non-starred items inside a LEVEL section get routed to the optional
  // pool instead. Some CU badges (Microsoft Office, Seven Teachings, Water
  // Games, …) list all their reqs under "Level 5" with the starred ones
  // intermixed with the optional ones — they just don't bother to add a
  // separate "Optional Requirements" header. Without this routing the
  // non-starred items would land as level reqs and the importer would drop
  // them (importBadges.js only persists starred reqs into the level table).
  function flushPending() {
    if (!pendingReq || !currentSection) { pendingReq = null; return; }
    if (currentSection === '_optional') {
      // Pool optionals (no level scoping) — shared across all the kid's levels.
      out.optionalRequirements.push({ ...pendingReq, level: null });
    } else if (!pendingReq.starred) {
      // Non-starred req inside a level section → treat as optional, but
      // tag it with the section's level so per-level optional UIs (Math)
      // can scope correctly.
      out.optionalRequirements.push({ ...pendingReq, level: currentSection });
    } else {
      // Starred req: fan out into shared sections + current section.
      for (const s of sharedQueue) out.levels[s].requirements.push({ ...pendingReq });
      out.levels[currentSection].requirements.push(pendingReq);
    }
    pendingReq = null;
  }

  for (const line of lines) {
    // Section header? Match the section name first; the count phrasing comes
    // in several flavors — we try a few alternatives against the rest of the
    // line. Supported phrases:
    //   "Do N requirements including the M starred"
    //   "Choose N requirements including the M starred"
    //   "Complete N requirements including the M starred"
    //   "Do the M starred requirements below plus N optional requirement(s)"
    //   "Do the M starred plus N optional"
    // Numbers may be words ("three") or digits ("3").
    const hdr = line.match(/^(Preschool|Level\s*[1-5]|Optional Requirements?)\s*[:–—-]?\s*(.*)$/i);
    if (hdr) {
      const rawName = hdr[1].replace(/\s+/g, ' ').replace(/level/i, 'Level').replace(/preschool/i, 'Preschool');
      const tail = hdr[2] || '';
      let totalCount = null;
      let starredCount = null;
      let matched = false;

      // Pattern A: "N requirements including the M starred"
      let m = tail.match(/(?:Do|Choose|Complete)\s+(?:the\s+)?(\w+)\s+requirements?(?:[\s,]*including\s+the\s+(\w+)\s+starred)?/i);
      if (m) {
        matched = true;
        totalCount   = parseCount(m[1]);
        starredCount = parseCount(m[2]);
      }
      // Pattern B: "the M starred requirements below plus N optional"
      // Apply this AFTER pattern A in case A only caught "starred" partially.
      const mB = tail.match(/(?:Do|Complete)\s+the\s+(\w+)\s+starred\s+requirements?(?:\s+below)?\s+plus\s+(\w+)\s+optional/i);
      if (mB) {
        matched = true;
        starredCount = parseCount(mB[1]);
        const extra  = parseCount(mB[2]);
        totalCount   = (starredCount != null && extra != null) ? starredCount + extra : totalCount;
      }
      // We need to distinguish "Level 1: …" with a proper count phrase from a
      // plain "Level 1:" line that just happens to start with a section name.
      // Only count this as a section header if the section name is followed
      // by either nothing meaningful OR a recognized count phrase.
      // EXCEPTION: "Optional Requirements" — CU pages often render this as
      // `<p><strong>Optional Requirements;</strong></p>` with just a semicolon
      // after. Always accept it as a header so the rest of the section can
      // be routed to the optional pool.
      const isOptionalHeader = /^Optional/i.test(rawName);
      // The verb check requires the verb at the START of the tail (not
      // anywhere in the first 30 chars). Previously "Try to choose" in
      // continuation prose like "). Try to choose from women..." was
      // falsely accepted as a header because "Choose" appeared in the
      // first 30 chars — even though it was mid-sentence.
      const looksLikeHeader = tail === '' || matched || /^\s*$/.test(tail) ||
                              /^\s*(?:the\s+)?(?:Do|Choose|Complete)\s+/i.test(tail) ||
                              isOptionalHeader;
      // If the regex matched the header pattern but the surrounding text
      // doesn't actually look like a header (e.g. continuation line like
      // "Level 3 – 4," inside a multi-line parenthetical), FALL THROUGH
      // to the req-marker / continuation-append handling below instead
      // of skipping the line. Skipping would drop the line silently and
      // truncate the pending requirement's text — the Women in Science
      // bug.
      if (looksLikeHeader) {
        // A new section header arrived — flush any in-progress requirement
        // before we switch contexts.
        flushPending();
        if (/Optional/i.test(rawName)) {
          // Optionals are global; the shared queue is irrelevant past here.
          sharedQueue.length = 0;
          currentSection = '_optional';
          currentTotal = null;
          currentStarred = null;
        } else {
          // If we're transitioning between level headers and the previous
          // one received zero requirements, treat it as "shared" — keep
          // accruing until reqs actually arrive (or until Optional starts).
          if (currentSection && currentSection !== '_optional' &&
              (out.levels[currentSection]?.requirements?.length ?? 0) === 0 &&
              !sharedQueue.includes(currentSection)) {
            sharedQueue.push(currentSection);
          }
          currentSection = LEVEL_KEY[rawName] || null;
          currentTotal   = totalCount;
          currentStarred = starredCount;
          if (currentSection) {
            out.levels[currentSection] = {
              totalRequired: currentTotal,
              starredCount: currentStarred,
              requirements: [],
            };
          }
        }
        continue;
      }
      // else: fall through to req-marker + continuation handling
    }

    // Requirement starter: line begins with at least two underscores. Flush
    // any in-progress req first, then start a new one.
    const reqMatch = line.match(/^_{2,}\s*(.+)$/);
    if (reqMatch && currentSection) {
      flushPending();
      pendingReq = parseRequirement(reqMatch[1]);
      continue;
    }

    // Continuation line: not a header, not a new requirement marker. If we
    // have a pending requirement, append this to its text. This catches the
    // common "URL on its own line right after the step text" pattern, plus
    // multi-line bodies (Math badge's number-scavenger-hunt step has sub-
    // bullets on separate lines that we want to preserve visually). We join
    // with newline rather than space so the UI can `whitespace-pre-line`
    // them; URLs on their own line still flow inline because the kid
    // page renders the field with proper text wrapping.
    if (pendingReq) {
      pendingReq.text = (pendingReq.text + '\n' + line).trim();
    }
  }
  // End of input — flush whatever was in progress.
  flushPending();

  // Backfill totalRequired/starredCount from observed counts if header didn't
  // supply them.
  for (const k of Object.keys(out.levels)) {
    const lv = out.levels[k];
    if (lv.totalRequired == null) lv.totalRequired = lv.requirements.length;
    if (lv.starredCount  == null) lv.starredCount  = lv.requirements.filter(r => r.starred).length;
  }
  return out;
}

function nameFromSlug(slug) {
  // Fallback for pages whose body text has no title row. Trim "-badge" suffix,
  // then title-case the remaining tokens. Handles "learn-about-goosebumps-badge"
  // → "Learn About Goosebumps" and "microwave-cooking-badge" → "Microwave
  // Cooking". "-specific" suffix becomes "(Specific)".
  let s = slug
    .replace(/-badge(-\d+)?$/i, '')
    .replace(/-specific$/i, '-(specific)');
  return s
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .replace(/\(Specific\)/i, '(Specific)')
    .trim();
}

// Slugs whose CU pages don't have a proper title row — body text either has
// no heading or has a section heading we'd mistake for the title. Skip the
// body-text heuristics and use the slug-derived name straight away.
const SLUG_ALWAYS_USE_FALLBACK = new Set([
  'learn-about-goosebumps-badge',
  'religion-specific-badge',
  'junior-ranger-specific-badge',
]);

function parseBadge(slug, raw) {
  const text = normalize(raw.text || '');
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);

  // Name detection. Heuristics in order of preference:
  //   1. First line that ends in "Badge" (e.g. "Charcuterie Badge",
  //      "Cuisine by Country (Specific) Badge") — most reliable.
  //   2. First line that is NOT: site chrome ("Skip to content"), an empty
  //      parenthetical ("(Badge sample.  …)"), a category line ("Discover X"),
  //      a "(Discover X)" parenthetical category, or a "by Author" byline.
  //   3. Slug-derived name (covers pages whose body lacks a title entirely —
  //      Learn About Goosebumps and Microwave Cooking both have only the
  //      category as the first text line, never the title).
  let name = null;
  if (SLUG_ALWAYS_USE_FALLBACK.has(slug)) {
    name = nameFromSlug(slug);
  }
  for (const l of name ? [] : lines) {
    if (/Skip to content/i.test(l)) continue;
    if (/^Curiosity Untamed$/i.test(l)) continue;
    if (l.length < 3) continue;
    // Match lines ending in "Badge" (with or without leading space — some
    // pages have "X)Badge" without separator). Don't match parenthetical
    // sample lines like "(Badge sample. …)".
    if (/Badge\s*$/i.test(l) && !/^\(/.test(l)) {
      name = l.replace(/\s*Badge\s*$/i, '').trim();
      break;
    }
  }
  if (!name) {
    for (const l of lines) {
      if (/Skip to content/i.test(l)) continue;
      if (/^Curiosity Untamed$/i.test(l)) continue;
      if (l.length < 3) continue;
      if (l.length > 80) continue;                   // too long — a paragraph, not a title (e.g. Goosebumps WARNING)
      if (/^\(/.test(l)) continue;                   // parenthetical aside / sample disclaimer
      if (/^Discover\s/i.test(l)) continue;          // category line
      if (/^by\s+[A-Z]/i.test(l)) continue;          // author byline
      if (/^(Preschool|Level\s*[1-5]|Optional)/i.test(l)) continue; // section header
      if (/^_/.test(l)) continue;                    // requirement
      if (/[–—]/.test(l)) continue;                  // subtitle ("Animal Category Badge – Birds") — defer to slug
      if (/:$/.test(l))  continue;                   // section label like "Resources:" or "Note:"
      if (/^(Note|Warning|Resources|Materials|Optional)/i.test(l)) continue; // common in-content labels
      name = l.replace(/\s+Badge\s*$/i, '').trim();
      break;
    }
  }
  if (!name) name = nameFromSlug(slug);

  // Category: scan for any CATEGORIES substring (case-sensitive)
  const category = CATEGORIES.find(c => text.includes(c)) || null;

  // Author: try patterns "by Name" or "By Name" — Chrome's PII filter
  // typically masks this in our pipeline so it's often missing.
  // We try anyway in case the local Node side sees it.
  // Author: "by Name" on its own line (after normalize, names sit alone).
  // Stop at newline or "Preschool"/"Level" so we don't suck up the next
  // section. Trim trailing punctuation.
  const authorMatch = text.match(/\bby\s+([A-Z][\w'.-]+(?:\s+[A-Z][\w'.-]+){0,3})(?=\s*(?:\n|Preschool|Level|$))/i);

  const { levels, optionalRequirements } = parseLevels(text);

  return {
    name,
    slug,
    url: `https://curiosityuntamed.com/badges/${slug}/`,
    category,
    author: authorMatch?.[1] || null,
    isSpecific: /-specific/i.test(slug) || /Specific/.test(name || ''),
    note: null,
    disclaimer: null,
    levels,
    optionalRequirements,
    relatedBadges: [],
    imageUrl: raw.imageUrl || null,
    imageFile: null,
  };
}

if (IS_CLI) {
  const parsed = {};
  for (const [slug, raw] of Object.entries(raws)) {
    if (raw.error) { parsed[slug] = { slug, error: raw.error }; continue; }
    parsed[slug] = parseBadge(slug, raw);
  }

  writeFileSync(outFile, JSON.stringify(Object.values(parsed), null, 2));

  // Print a summary so we can see what the parser caught vs missed
  const stats = {
    total:        Object.keys(parsed).length,
    withImage:    0,
    withCategory: 0,
    withAuthor:   0,
    withLevels:   0,
    withOptional: 0,
    levelCounts: { preschool: 0, level1: 0, level2: 0, level3: 0, level4: 0, level5: 0 },
    noLevels: [],
  };
  for (const b of Object.values(parsed)) {
    if (b.error) continue;
    if (b.imageUrl)             stats.withImage++;
    if (b.category)             stats.withCategory++;
    if (b.author)               stats.withAuthor++;
    if (Object.keys(b.levels).length) stats.withLevels++; else stats.noLevels.push(b.slug);
    if (b.optionalRequirements?.length) stats.withOptional++;
    for (const k of Object.keys(b.levels || {})) stats.levelCounts[k]++;
  }
  console.log('Summary:');
  console.log(JSON.stringify(stats, null, 2));
  console.log(`Wrote ${outFile}`);
}
