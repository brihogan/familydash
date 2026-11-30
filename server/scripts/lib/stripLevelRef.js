/**
 * Strip a leading cross-reference to another level's requirement.
 *
 * CU's badges were written level by level, each level restating the one
 * below ("Do Preschool requirements 1 & 2. Find ten things…"). We store each
 * level's NEW content and enrollment flattens every level up to the kid's own,
 * so the reference is redundant — and once flattened it points at numbering
 * that no longer exists. CU's move to the flat "#1-N" layout left many of
 * these behind in the live text ("Do Level 1 #2. Where does each level…"),
 * so the strip is still needed for pages in the new layout.
 *
 * Forms handled:
 *   Do Preschool requirements 1 & 2.
 *   Do Preschool requirements 1 and 2.
 *   Do Level 4 requirement #1.
 *   Do Level 3 requirements # 1 & 2, but identify four constellations.
 *   Do Level 3 requirements number 1 & 2.
 *   . Do Level 1 requirements 1 & 2      (leading punctuation from a list dash)
 *   Do Level 1 #2. Where does each…      (no "requirements" — the live flat layout)
 *   Do Level 3 #3, but cut all pieces…   → "Cut all pieces…"
 *   Do Eagle requirements 1 & 2 & 3      (level nicknames: Eagle is Level 4)
 *   Complete Level 1 requirements 1 and 2. What are the pros…   ("Complete" for "Do")
 *
 * Left alone, because the reference is the instruction:
 *   Complete Level 1 requirements 1 & 2 except color 10 pictures instead of 5
 *
 * A requirement that is nothing BUT a cross-reference strips to '' — callers
 * drop those rows.
 *
 * Shared by importBadges.js and refreshScrapedBadges.js, whose private copies
 * had drifted apart.
 */
const LEVEL = '(?:Preschool|Level\\s*\\d+|Penguin|Otter|Dolphin|Butterfly|Eagle|Owl)';
const REF = new RegExp(
  `^(?:Do|Complete)\\s+${LEVEL}\\s+(?:requirements?\\s*)?(?:#\\s*|number\\s+)?\\d+`
  + `(?:\\s*(?:&|and|,)\\s*#?\\s*\\d+)*\\s*[,.]?\\s*`,
  'i',
);

export function stripLevelRef(text) {
  let t = (text || '').trim();
  // Leading punctuation that snuck in from list-marker leftovers.
  t = t.replace(/^[.,;:]\s*/, '');
  // The cross-reference clause itself — unless what follows only makes sense
  // with it ("…requirements 1 & 2 except color 10 pictures").
  const rest = t.replace(REF, '');
  if (/^except\b/i.test(rest)) return t;
  t = rest;
  // Fragment left by a partial author edit: "and 2", "& 2", "but #3".
  t = t.replace(/^(and|or|but|&)\s+#?\d+\s*[,.]?\s*/i, '');
  // "…, but identify at least 5 species" → "Identify at least 5 species".
  t = t.replace(/^(and|but|also|or)\s+(\w)/i, (_, _conj, ch) => ch.toUpperCase());
  return t.trim();
}
