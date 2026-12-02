/**
 * The kind of a step (know, make, go, do, social, media, meta) when the library
 * cannot say.
 *
 * Normally a step's kind is the library row with the same words
 * (scripts/classifyBadgeSteps.js classified the whole library). But a step
 * keeps the words it was enrolled with, and a library refresh can reword it
 * since. Such a step is classified here, once, with the same model and the
 * same kinds as the library, and remembers the answer on task_steps.ai_mode.
 *
 * This spends the family's Anthropic key, a fraction of a cent a time.
 */
import Anthropic from '@anthropic-ai/sdk';

export const STEP_MODES = ['know', 'make', 'go', 'do', 'social', 'media', 'meta'];
const MODEL = 'claude-haiku-4-5-20251001';   // as classifyBadgeSteps.js

const SYSTEM = `You classify requirements from children's achievement badges, by the action the child must take.

- know   Learning or finding something out. Questions in the text, "learn about", "research".
- make   Producing something: build, draw, write, cook, sew, design.
- go     Going somewhere: visit, attend, tour, a museum or a farm.
- do     Practising a physical or performed skill: demonstrate, memorise, play a round.
- social Involving other people: teach someone, interview, volunteer, host.
- media  Reading, watching or listening to something.
- meta   Bookkeeping, not an activity: "Earn the X badge first", "Choose 4 of the following".

Many requirements do more than one thing: pick the mode for the main ACTION.
"Make two paper airplanes. Which flies better?" is make, not know.`;

const TOOL = {
  name: 'classify',
  description: 'Classify each requirement.',
  input_schema: {
    type: 'object',
    properties: {
      items: {
        type: 'array',
        items: {
          type: 'object',
          properties: { n: { type: 'integer' }, mode: { type: 'string', enum: STEP_MODES } },
          required: ['n', 'mode'],
        },
      },
    },
    required: ['items'],
  },
};

/**
 * Give every row without a kind one, and remember it on its step.
 *   rows  pack rows from buildPacks (each has stepId, text, ai_mode)
 *   → number classified. Never throws: a row it cannot classify just prints without a pill.
 */
export async function classifyMissing(db, rows, { client } = {}) {
  const todo = rows.filter((r) => !r.ai_mode && r.stepId && String(r.text || '').trim());
  if (!todo.length) return 0;
  const api = client || (process.env.ANTHROPIC_API_KEY ? new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY }) : null);
  if (!api) return 0;
  try {
    const listing = todo.map((r, i) => `${i + 1}. ${String(r.text).replace(/\s+/g, ' ').trim().slice(0, 600)}`).join('\n');
    const res = await api.messages.create({
      model: MODEL, max_tokens: 2000, system: SYSTEM,
      messages: [{ role: 'user', content: `Classify all ${todo.length} requirements:\n\n${listing}` }],
      tools: [TOOL], tool_choice: { type: 'tool', name: 'classify' },
    });
    const items = res.content.find((c) => c.type === 'tool_use')?.input?.items || [];
    const save = db.prepare('UPDATE task_steps SET ai_mode = ? WHERE id = ?');
    let n = 0;
    for (const it of items) {
      const row = todo[it.n - 1];
      if (!row || !STEP_MODES.includes(it.mode)) continue;
      save.run(it.mode, row.stepId);
      for (const r of rows) if (r.stepId === row.stepId) r.ai_mode = it.mode;
      n++;
    }
    return n;
  } catch {
    return 0;
  }
}
