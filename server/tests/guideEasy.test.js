import { describe, it, expect } from 'vitest';
import { hardWords } from '../src/services/badgePrint/guideFlavor.js';

describe('easy words', () => {
  it('finds words longer than three letters, ignoring emojis and the reader name', () => {
    expect(hardWords('Hi {{name}}! I 💚 a 🐢. Go dig in the mud!')).toEqual([]);
    expect(hardWords("Don't wreck pals' stuff 🙏")).toEqual(["Don't", 'wreck', 'pals', 'stuff']);
    expect(hardWords("It's fun!")).toEqual([]);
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
});
