#!/usr/bin/env node
/**
 * Write a short title (short_text) for every badge requirement that has none.
 *
 * Badge steps show their short title as the step's name: in the app, and on
 * the printed contents page of a badge booklet. About two thirds of the
 * library has no short title, so those steps print their whole requirement
 * instead. Requirements of 60 characters or less already read as a title and
 * are skipped (override with --min).
 *
 * One model call titles a batch of distinct requirement texts. A title is
 * written onto EVERY row with that exact text (the same wording is shared by
 * many badges and levels), and only where short_text is still empty, so the
 * script is re-runnable and never overwrites a title someone has set.
 *
 * Titles live in the database. The badge library importer takes short_text
 * from seed/badge-library.json, so also pass --out and apply the results to
 * the seed (scripts/applyShortTextToSeed.mjs), or the next library refresh
 * drops them. Then run backfillStepShortText.mjs so badges already in
 * progress pick the titles up.
 *
 *   node server/scripts/generateShortText.mjs --dry --limit=40       # print one batch, write nothing
 *   node server/scripts/generateShortText.mjs --out=/data/short-text.json
 *
 * Flags: --min=N (default 60), --limit=N, --batch=N (default 40), --concurrency=N (default 4), --out=FILE, --dry
 */
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { writeFileSync } from 'fs';
import Database from 'better-sqlite3';
import Anthropic from '@anthropic-ai/sdk';

const __dirname = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (n, d) => args.find((a) => a.startsWith(`--${n}=`))?.split('=').slice(1).join('=') ?? d;
const MIN = Number(opt('min', 60));
const LIMIT = Number(opt('limit', 0)) || null;
const BATCH = Number(opt('batch', 40));
const CONCURRENCY = Number(opt('concurrency', 4));
const OUT = opt('out', null);
const DRY = args.includes('--dry');
const MAX_TITLE = 70;

if (!process.env.ANTHROPIC_API_KEY) { console.error('ANTHROPIC_API_KEY is not set.'); process.exit(1); }
const db = new Database(process.env.DATABASE_PATH || join(__dirname, '../../data/family.db'));
db.pragma('journal_mode = WAL');
const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
// Haiku 4.5 by default (same as classifyBadgeSteps.js); --model to compare others.
const MODEL = opt('model', 'claude-haiku-4-5-20251001');
// Newer models refuse a forced tool choice: ask for the tool in the prompt instead.
const FORCE = MODEL.startsWith('claude-haiku-4-5');
const PRICE = { 'claude-haiku-4-5': [1, 5], 'claude-haiku-5-5': [0.1, 0.5], 'claude-sonnet-5-5': [2, 10], 'claude-opus-5-5': [4, 20] };
const [P_IN, P_OUT] = Object.entries(PRICE).find(([k]) => MODEL.startsWith(k))?.[1] || [1, 5];

const TOOL = {
  name: 'titles',
  description: 'Give each requirement its short title.',
  input_schema: {
    type: 'object',
    properties: {
      items: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            n: { type: 'integer', description: 'The number of the requirement.' },
            title: { type: 'string', description: 'The short title.' },
          },
          required: ['n', 'title'],
        },
      },
    },
    required: ['items'],
  },
};

const SYSTEM = `
You write short titles for the requirements of children's achievement badges (Curiosity Untamed).
A title is the name of a step on a checklist: a child or parent scans down the list and should
know at a glance which step is which. The full requirement is printed elsewhere.

Rules:
- 3 to 7 words, ideally under 45 characters, never over 60.
- Start with the verb the child does: Learn, Make, Visit, Draw, Read, Teach, Cook, Explain, Name…
- Keep the specifics that tell steps apart: numbers ("ten Norse gods"), named things, the subject.
- Never use a "Word: phrase" pattern (not "Serve: help a park" but "Help care for a local park").
- Only use what the requirement says. Never add a detail it does not contain.
- Sentence case. No full stop at the end. "&" is fine to save room.
- Drop instructions about how to present it, age notes, links and examples.
- If the requirement offers choices, name the activity, not every option.

Examples:
"Find coloring pages of the Seven Wonders and color them. Some coloring pages can be found at…" → Color pages of the Seven Wonders
"Learn about commercial modern day looms. How do they differ from old fashioned looms? How do they work?…" → Compare modern and old-fashioned looms
"Learn about at least 10 Norse gods. Share what you learned either by creating a Norse god family tree…" → Learn ten Norse gods and share what you found
"Read or listen to a story where diligence plays a key role. Draw a picture of a specific scene…" → Read a diligence story & draw or report on it
"Potions are explored throughout the series, some good and some bad. Name at least ten potions, what they do…" → Name ten potions & their ingredients
"What are the different responsibilities of the people in your family? Make a chart showing each member…" → Chart your family's responsibilities
`.trim();

// Distinct texts still without a title, longest first so the ones that most need it go first.
const pending = db.prepare(`
  SELECT text FROM badge_level_requirements WHERE (short_text IS NULL OR short_text = '') AND length(text) > ?
  UNION
  SELECT text FROM badge_optional_requirements WHERE (short_text IS NULL OR short_text = '') AND length(text) > ?
`).all(MIN, MIN).map((r) => r.text).filter((t) => t && t.trim()).sort((a, b) => b.length - a.length);
const work = LIMIT ? pending.slice(0, LIMIT) : pending;
console.log(`${pending.length} distinct requirement text(s) over ${MIN} chars without a title; processing ${work.length}.`);
if (!work.length) process.exit(0);

const setLevel = db.prepare(`UPDATE badge_level_requirements SET short_text = ? WHERE text = ? AND (short_text IS NULL OR short_text = '')`);
const setOpt = db.prepare(`UPDATE badge_optional_requirements SET short_text = ? WHERE text = ? AND (short_text IS NULL OR short_text = '')`);
const results = {};      // text → title, for the seed
let titled = 0, rowsSet = 0, rejected = 0, failed = 0, tokIn = 0, tokOut = 0;

const clean = (t) => String(t || '').replace(/\s+/g, ' ').trim().replace(/[.。]+$/, '');
const ok = (title, text) => title.length >= 3 && title.length <= MAX_TITLE && title.length < text.trim().length;

async function runBatch(batch, idx, total) {
  const listing = batch.map((t, i) => `${i + 1}. ${t.replace(/\s+/g, ' ').trim().slice(0, 700)}`).join('\n');
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await client.messages.create({
        model: MODEL, max_tokens: 4000, system: SYSTEM,
        messages: [{ role: 'user', content: `Title all ${batch.length} requirements, answering with the titles tool:\n\n${listing}` }],
        tools: [TOOL], tool_choice: FORCE ? { type: 'tool', name: 'titles' } : { type: 'auto' },
        ...(FORCE ? {} : { output_config: { effort: 'low' } }),
      });
      tokIn += res.usage?.input_tokens || 0; tokOut += res.usage?.output_tokens || 0;
      const items = res.content.find((c) => c.type === 'tool_use')?.input?.items || [];
      if (DRY) {
        console.log(`\n--- batch ${idx + 1} (dry run, nothing written) ---`);
        for (const it of items) console.log(`  ${clean(it.title).padEnd(48)} ← ${String(batch[it.n - 1] || '').replace(/\s+/g, ' ').slice(0, 90)}`);
        return;
      }
      db.transaction(() => {
        for (const it of items) {
          const text = batch[it.n - 1]; const title = clean(it.title);
          if (!text) continue;
          if (!ok(title, text)) { rejected++; continue; }
          results[text] = title; titled++;
          rowsSet += setLevel.run(title, text).changes + setOpt.run(title, text).changes;
        }
      })();
      if ((idx + 1) % 10 === 0 || idx === total - 1) console.log(`  batch ${idx + 1}/${total} — ${titled} titled, ${rowsSet} rows, ${rejected} rejected, ${failed} failed`);
      return;
    } catch (e) {
      if (attempt === 2) { failed += batch.length; console.error(`  batch ${idx + 1} failed: ${e.message}`); return; }
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
    }
  }
}

const batches = [];
for (let i = 0; i < work.length; i += BATCH) batches.push(work.slice(i, i + BATCH));
let cursor = 0;
await Promise.all(Array.from({ length: Math.min(CONCURRENCY, batches.length) }, async () => {
  while (cursor < batches.length) { const i = cursor++; await runBatch(batches[i], i, batches.length); if (DRY) return; }
}));

if (OUT && !DRY) writeFileSync(OUT, JSON.stringify(results, null, 1));
const cost = (tokIn / 1e6) * P_IN + (tokOut / 1e6) * P_OUT;   // list price
console.log(`\nTitled ${titled} text(s) on ${rowsSet} row(s); rejected ${rejected}; failed ${failed}.`);
console.log(`Tokens: ${tokIn} in / ${tokOut} out ≈ $${cost.toFixed(3)}`);
if (work.length < pending.length) console.log(`Projected for all ${pending.length}: ≈ $${(cost * pending.length / work.length).toFixed(2)}`);
if (OUT && !DRY) console.log(`Wrote ${Object.keys(results).length} titles to ${OUT}`);
