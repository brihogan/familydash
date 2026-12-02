#!/usr/bin/env node
/**
 * Give every cached learning page its "Check yourself" question.
 *
 * Learning pages written before the question existed have none. Rather than
 * rewrite the page (one big model call each, and a different page), this asks
 * for the question alone, from the page as printed, and adds it to the cached
 * entry. Entries that already have one are left alone, so it is re-runnable.
 *
 *   node server/scripts/addTeachingChecks.mjs --dry --limit=3   # print questions, write nothing
 *   node server/scripts/addTeachingChecks.mjs
 */
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import Database from 'better-sqlite3';
import Anthropic from '@anthropic-ai/sdk';
import { AI_TIERS } from '../src/constants/aiTiers.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const DRY = args.includes('--dry');
const LIMIT = Number(args.find((a) => a.startsWith('--limit='))?.split('=')[1] || 0) || null;
// The model that writes the learning pages (services/badgePrint/teaching.js).
const MODEL = process.env.TEACHING_MODEL || 'claude-opus-5-5';

if (!process.env.ANTHROPIC_API_KEY) { console.error('ANTHROPIC_API_KEY is not set.'); process.exit(1); }
const db = new Database(process.env.DATABASE_PATH || join(__dirname, '../../data/family.db'));
db.pragma('journal_mode = WAL');
const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const SYSTEM = `You add one question to the end of a printed "learning page" for a children's badge programme.
The page explains the idea behind one badge step. Under it are a few lines for the reader to write an answer.

Write ONE question that checks the reader understood this page:
- answerable from what the page says, in a sentence or two;
- not yes/no, not a riddle, and not the badge task itself;
- pitched at the reader described;
- plain words, second person, at most 25 words;
- ask about the ideas themselves: never mention "the page", "the text" or "what you read".

Reply with the question only.`;

const pageText = (e) => [
  e.title,
  ...(e.body || []),
  ...(e.lists || []).flatMap((l) => [l.head, ...(l.items || []).map((i) => [i.name, i.note].filter(Boolean).join(' — '))]),
  ...(e.figures || []).map((f) => f.caption && `[Figure] ${f.caption}`),
].filter(Boolean).join('\n').replace(/\{\{name\}\}/g, 'you').replace(/\{\{guide\}\}/g, 'the guide');

const rows = db.prepare('SELECT rowid AS id, requirement, voice, content FROM badge_teaching').all()
  .map((r) => ({ ...r, entry: (() => { try { return JSON.parse(r.content); } catch { return null; } })() }))
  .filter((r) => r.entry && r.entry.kind !== 'none' && r.entry.title && !r.entry.check);
const work = LIMIT ? rows.slice(0, LIMIT) : rows;
console.log(`${rows.length} learning page(s) without a question; doing ${work.length}${DRY ? ' (dry run)' : ''}.`);

const save = db.prepare('UPDATE badge_teaching SET content = ? WHERE rowid = ?');
let done = 0, failed = 0, tokIn = 0, tokOut = 0;
for (const r of work) {
  const tier = AI_TIERS[String(r.voice || '').split('+')[0]] || AI_TIERS.middle;
  try {
    const res = await client.messages.create({
      model: MODEL, max_tokens: 4000, system: SYSTEM,
      output_config: { effort: 'low' },
      messages: [{ role: 'user', content: `Reader: ${tier.label} (${tier.ages}).\nBadge step: ${r.requirement}\n\nThe page:\n"""\n${pageText(r.entry)}\n"""` }],
    });
    tokIn += res.usage?.input_tokens || 0; tokOut += res.usage?.output_tokens || 0;
    if (res.stop_reason === 'refusal') { failed++; continue; }
    const q = (res.content || []).filter((b) => b.type === 'text').map((b) => b.text).join(' ')
      .replace(/\s+/g, ' ').trim().replace(/^["“]|["”]$/g, '').slice(0, 240);
    if (!q) { failed++; continue; }
    if (DRY) console.log(`  ${r.entry.title}\n    → ${q}`);
    else save.run(JSON.stringify({ ...r.entry, check: q }), r.id);
    done++;
  } catch (e) {
    failed++;
    console.error(`  failed: ${r.entry.title}: ${e.message}`);
  }
}
// Opus 5.5 list price; thinking tokens are counted in output.
const cost = (tokIn / 1e6) * 4 + (tokOut / 1e6) * 20;
console.log(`\n${DRY ? 'Wrote nothing; would add' : 'Added'} ${done} question(s); ${failed} failed. Tokens ${tokIn} in / ${tokOut} out ≈ $${cost.toFixed(3)}`);
if (work.length < rows.length) console.log(`Projected for all ${rows.length}: ≈ $${(cost * rows.length / work.length).toFixed(2)}`);
