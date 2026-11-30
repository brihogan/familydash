/**
 * Splits a requirement's text into paragraphs and bulleted lists.
 *
 * Curiosity Untamed writes lists three ways, and all three should read as a
 * list rather than a run-on sentence:
 *   inline bullets     "…bar of soap: •   Push Cut – With your thumb… •   Score Line – …"
 *   bulleted lines     "…such as:\n• Follow all hunting rules.\n• Only hunt what you plan to eat."
 *   bare short lines   "…practice material:\nPush Cut\nScore Line\nStop Cut"
 * The last has no marker, so it only counts when the first line ends in a colon
 * and every following line is short. Plenty of requirements have hard line
 * breaks in the middle of a sentence, and those must stay sentences.
 *
 * KEEP IN STEP with client/src/utils/stepText.jsx, which is the same function
 * for the app.
 *
 * → [{ type: 'p', text } | { type: 'ul', items: [text, …] }, …]
 */
const BULLETS = /[•●▪◦‣⁃∙]/;
const BULLETS_G = /[ \t]*[•●▪◦‣⁃∙][ \t]*/g;
const BARE_ITEM_MAX = 80;

export function stepTextBlocks(text) {
  const raw = String(text ?? '').replace(/\r/g, '').trim();
  if (!raw) return [];
  const whole = [{ type: 'p', text: raw }];

  if (BULLETS.test(raw)) {
    const lines = raw.replace(BULLETS_G, '\n• ').split(/\n+/).map((l) => l.trim()).filter(Boolean);
    const blocks = [];
    for (const line of lines) {
      const last = blocks[blocks.length - 1];
      if (line.startsWith('•')) {
        const item = line.slice(1).trim();
        if (!item) continue;
        if (last && last.type === 'ul') last.items.push(item); else blocks.push({ type: 'ul', items: [item] });
      } else if (last && last.type === 'p') last.text += `\n${line}`;
      else blocks.push({ type: 'p', text: line });
    }
    return blocks.some((b) => b.type === 'ul') ? blocks : whole;
  }

  const lines = raw.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  if (lines.length >= 3 && /:$/.test(lines[0]) && lines.slice(1).every((l) => l.length <= BARE_ITEM_MAX)) {
    return [{ type: 'p', text: lines[0] }, { type: 'ul', items: lines.slice(1) }];
  }
  return whole;
}

export const hasList = (blocks) => blocks.some((b) => b.type === 'ul');
