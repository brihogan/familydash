// Shows a requirement's text, turning a bulleted section into a real list.
//
// Curiosity Untamed writes lists three ways, and all three should read as a
// list rather than a run-on sentence:
//   inline bullets     "…bar of soap: •   Push Cut – With your thumb… •   Score Line – …"
//   bulleted lines     "…such as:\n• Follow all hunting rules.\n• Only hunt what you plan to eat."
//   bare short lines   "…practice material:\nPush Cut\nScore Line\nStop Cut"
// The last has no marker, so it only counts when the first line ends in a colon
// and every following line is short. Plenty of requirements have hard line
// breaks in the middle of a sentence, and those must stay sentences.
//
// KEEP IN STEP with server/src/services/badgePrint/stepText.js — the same
// function, used for the printed sheets (and tested there).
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

/**
 * Drop-in for a `<p className="… whitespace-pre-line">{text}</p>`.
 *
 * Text with no list renders exactly as before, in the element named by `as`.
 * Text with a list renders in a <div> (a list cannot sit inside a <p> or
 * <span>) with the same classes, so colour, size and strike-through carry over.
 *
 * `decorate` wraps each run of plain text — used for the "Earn the X badge"
 * underline.
 */
export default function StepText({ text, as: Tag = 'p', className = '', decorate = (t) => t }) {
  const blocks = stepTextBlocks(text);
  if (!blocks.some((b) => b.type === 'ul')) {
    return <Tag className={`${className} whitespace-pre-line`}>{decorate(text)}</Tag>;
  }
  return (
    <div className={className}>
      {blocks.map((b, i) => (b.type === 'ul' ? (
        <ul key={i} className="list-disc pl-5 my-1 space-y-0.5 font-normal">
          {b.items.map((item, j) => <li key={j}>{decorate(item)}</li>)}
        </ul>
      ) : (
        <span key={i} className="block whitespace-pre-line">{decorate(b.text)}</span>
      )))}
    </div>
  );
}
