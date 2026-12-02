import { describe, it, expect } from 'vitest';
import { emojiBubble } from '../src/services/badgePrint/guideFlavor.js';

describe('emoji-only bubbles', () => {
  it('accepts one to three emojis and nothing else', () => {
    expect(emojiBubble('🔥 ✋ 😮').ok).toBe(true);
    expect(emojiBubble('👩‍👧').emojis).toHaveLength(1);           // one family, not three
    expect(emojiBubble('🎉').ok).toBe(true);
    expect(emojiBubble('🎉👏🐢🌞').ok).toBe(false);                // four
    expect(emojiBubble('Hi 🐢').ok).toBe(false);                   // a word
    expect(emojiBubble('').ok).toBe(false);
    expect(emojiBubble('Go 🏃 to 🏠!').emojis).toEqual(['🏃', '🏠']);
  });
});

import { renderLevelsSheet, LEVELS } from '../src/services/badgePrint/levelsSheet.js';
describe('levels sheet', () => {
  it('lists every level and award, with who is at each level', () => {
    const html = renderLevelsSheet({
      awards: [{ name: 'Gem Award', description: 'The highest.', img: null }],
      people: [{ name: 'Mikey', avatar_emoji: '🦖', avatar_color: '#22c55e', badge_level: 'preschool' }],
    });
    for (const l of LEVELS) { expect(html).toContain(l.animal); expect(html).toContain(l.ages); }
    expect(html).toContain('Gem Award');
    expect(html).toMatch(/Penguin[\s\S]*Mikey[\s\S]*Otter/);
    expect(html.match(/class="sheet"/g)).toHaveLength(2);
  });

  it('prints two copies to a sheet on half letter, two-up', () => {
    const html = renderLevelsSheet({ awards: [], paper: 'letter-2up' });
    expect(html.match(/class="cell"/g)).toHaveLength(4);
    expect(html).toContain('size: 279.4mm 215.9mm');
  });

  it('leaves the binding edge clear for a hole punch: left on the front, right on the back', () => {
    const lefts = (html) => [...html.matchAll(/class="pg" style="left:([\d.]+)mm"/g)].map((m) => +m[1]);
    const [plainFront, plainBack] = lefts(renderLevelsSheet({ awards: [], paper: 'half-letter' }));
    const [front, back] = lefts(renderLevelsSheet({ awards: [], paper: 'half-letter', punch: true }));
    expect(plainFront).toBe(plainBack);
    expect(front).toBeGreaterThan(plainFront);
    expect(back).toBeLessThan(front);
  });
});
