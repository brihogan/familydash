/**
 * Curiosity Untamed page layouts → structured levels.
 *
 * Fixtures are abridged from live pages (structure exact, requirement text
 * shortened). What matters is the shape each layout must produce, because
 * importBadges.js stores each level's NEWLY required rows and derives the
 * pick count as totalRequired − starredCount.
 */
import { describe, it, expect } from 'vitest';
import { parseLevels, normalize } from '../scripts/parseScrapedTexts.js';
import { stripLevelRef } from '../scripts/lib/stripLevelRef.js';

const parse = (t) => parseLevels(normalize(t));
const LEVELS = ['preschool', 'level1', 'level2', 'level3', 'level4', 'level5'];

const RANGE = `Woodworking Badge

(Discover Art)

By Doreen Olson

Instructions:
Preschool (ages 3-5): Complete requirements #1 and #2 and choose one more. (Three total)
Level 1 (grades K-2): Complete requirements #1-3 and choose two more. (Five total)
Level 2 (grades 3-5): Complete requirements #1-4 and choose three more. (Seven total)
Level 3 (grades 6-8): Complete requirements #1-5 and choose four more. (Nine total)
Level 4 (grades 9-12): Complete requirements #1-6 and choose five more. (Eleven total)
Level 5 (adults 18+): Complete requirements #1-7 and choose seven more. (Fourteen total)

_____1. What is woodworking?

_____2. Look at three different types of wood.

_____3. Be able to identify the following tools.

_____4. Be able to identify the following: vise, awl, nail set.

_____5. Practice on scrap lumber.

_____6. Plan, build, and finish a woodworking project from your own design.

_____7. Teach someone how to do a skill from this badge.

_____8. Practice measuring pieces of wood.

_____9. Choose two woodworking projects from a book.

_____10. Make or buy another item of unfinished wood.`;

describe('flat layout — "#1-N required, choose K more"', () => {
  const out = parse(RANGE);

  it('is recognised', () => {
    expect(out.layout).toBe('range');
    expect(out.warnings).toEqual([]);
  });

  it('gives each level only the rows that first become required there', () => {
    const numbers = LEVELS.map((k) => out.levels[k].requirements.map((r) => r.number));
    expect(numbers).toEqual([[1, 2], [3], [4], [5], [6], [7]]);
    expect(out.levels.level4.requirements[0].text).toMatch(/^Plan, build, and finish/);
    expect(out.levels.preschool.requirements.every((r) => r.starred)).toBe(true);
  });

  it('yields the page\'s pick counts through totalRequired − starredCount', () => {
    const picks = LEVELS.map((k) => out.levels[k].totalRequired - out.levels[k].starredCount);
    expect(picks).toEqual([1, 2, 3, 4, 5, 7]);
    expect(LEVELS.map((k) => out.levels[k].siteTotal)).toEqual([3, 5, 7, 9, 11, 14]);
    expect(out.levels.level5.cumulativeRequired).toBe(7);
  });

  it('puts everything past the required ladder in the shared optional pool', () => {
    expect(out.optionalRequirements.map((o) => o.number)).toEqual([8, 9, 10]);
    expect(out.optionalRequirements.every((o) => o.level === null && !o.starred)).toBe(true);
  });

  it('flags a page whose stated total does not add up', () => {
    const bad = parse(RANGE.replace('(Five total)', '(Six total)'));
    expect(bad.warnings.join(' ')).toMatch(/level1.*6 total/);
  });
});

describe('flat layout — a links block after the list', () => {
  const out = parse(RANGE + `

Third Party Resources:
Some museum website: https://example.org/learn`);

  it('is kept aside, not folded into the last requirement', () => {
    const last = out.optionalRequirements[out.optionalRequirements.length - 1];
    expect(last.text).toBe('Make or buy another item of unfinished wood.');
    expect(out.resources).toMatch(/^Third Party Resources:\nSome museum website/);
  });
});

describe('flat layout — numbering that goes backwards', () => {
  const HEAD = RANGE.split('_____1.')[0];
  const rows = (nums) => nums.map((n, i) => `_____${n}. Row ${i} numbered ${n}.`).join('\n\n');

  it('sets aside a previous edition left pasted under the new one', () => {
    // new edition 1-9, then the old edition's 7-11 still on the page
    const out = parse(HEAD + rows([1, 2, 3, 4, 5, 6, 7, 8, 9, 7, 8, 9, 10, 11]));
    expect(out.levels.level5.requirements[0].text).toBe('Row 6 numbered 7.');
    expect(out.optionalRequirements.map((o) => o.number)).toEqual([8, 9]);
    expect(out.setAside.map((r) => r.number)).toEqual([7, 8, 9, 10, 11]);
    expect(out.warnings.join(' ')).toMatch(/restarts at #7 after #9.*5 rows set aside/);
  });

  it('keeps a lone out-of-sequence row as a requirement, in page order', () => {
    const out = parse(HEAD + rows([1, 2, 3, 4, 5, 6, 7, 8, 1, 9, 10]));
    expect(out.setAside).toBeUndefined();
    expect(out.optionalRequirements.map((o) => o.text)).toEqual(
      ['Row 7 numbered 8.', 'Row 8 numbered 1.', 'Row 9 numbered 9.', 'Row 10 numbered 10.']
    );
    // the required #1 is still the first row carrying that number
    expect(out.levels.preschool.requirements[0].text).toBe('Row 0 numbered 1.');
    expect(out.warnings.join(' ')).toMatch(/#1 is out of sequence after #8/);
  });

  it('treats an immediately repeated number as a typo, keeping both rows', () => {
    const out = parse(HEAD + rows([1, 2, 3, 4, 5, 6, 7, 7, 8, 9]));
    expect(out.setAside).toBeUndefined();
    expect(out.levels.level5.requirements.map((r) => r.text)).toEqual(['Row 6 numbered 7.']);
    expect(out.optionalRequirements.map((o) => o.text)).toEqual(
      ['Row 7 numbered 7.', 'Row 8 numbered 8.', 'Row 9 numbered 9.']
    );
    expect(out.warnings).toEqual(['requirement #7 appears twice']);
  });
});

describe('flat layout — level notes inside a requirement are not section headers', () => {
  const out = parse(`U.S. Government Badge
(Discover Knowledge)
Instructions:
Preschool (ages 3-5): Complete requirements #1 and #2 and choose one more. (Three total)
Level 1 (grades K-2): Complete requirements #1-3 and choose two more. (Five total)

_____1. Understand the 3 jobs our government has.

_____2. Learn where some of your town's government offices are.

_____3. What are the four most common levels of government?

_____4. Interview a government official.
Level 2: What training or education do you need to do this job?
Level 4 and Level 5: Find out more about his/her responsibilities.

_____5. The military is part of which branch of government?
Level 3 – Level 5 in addition: Learn the history of the Pentagon.

_____6. Level 3 – Level 5 only: Volunteer for at least two hours.`);

  it('keeps them attached to the requirement they belong to', () => {
    expect(Object.keys(out.levels)).toEqual(['preschool', 'level1']);
    const four = out.optionalRequirements.find((o) => o.number === 4);
    expect(four.text).toBe(
      'Interview a government official.\n'
      + 'Level 2: What training or education do you need to do this job?\n'
      + 'Level 4 and Level 5: Find out more about his/her responsibilities.'
    );
    expect(out.optionalRequirements.find((o) => o.number === 5).text).toMatch(/Pentagon\.$/);
    expect(out.optionalRequirements.find((o) => o.number === 6).text).toMatch(/^Level 3 – Level 5 only: Volunteer/);
    expect(out.optionalRequirements).toHaveLength(3);
  });
});

describe('flat layout — "Do all requirements listed below"', () => {
  const out = parse(`Fire Building Badge
(Discover the Outdoors)
By Kerry Cordy
Note: Due to the advanced nature of this badge, it is not offered to Preschool and Level 1 members.
Instructions:
Do all requirements listed below. Adult supervision is required at all times when a fire is lit.

_____1. Earn the Fire Safety badge at your level.

_____2. Know the three types of fuel used to start a wood fire.

Tinder: any thin material that burns quickly.
Kindling: the next size up.

_____3. Learn how to properly extinguish a fire.`);

  it('makes every requirement required, at the levels the badge is offered', () => {
    expect(out.layout).toBe('all');
    expect(Object.keys(out.levels)).toEqual(['level2', 'level3', 'level4', 'level5']);
    for (const lv of Object.values(out.levels)) {
      expect(lv.requirements.map((r) => r.number)).toEqual([1, 2, 3]);
      expect(lv.totalRequired - lv.starredCount).toBe(0);
    }
    expect(out.optionalRequirements).toEqual([]);
  });

  it('folds sub-points into their requirement', () => {
    expect(out.levels.level2.requirements[1].text).toMatch(/wood fire\.\nTinder:.*\nKindling:/);
  });
});

describe('flat layout — no Instructions block', () => {
  const out = parse(`Etiquette Badge
(Discover Character)
By Kerry Cordy

_____1. Learn what etiquette means.

_____2. Learn proper table manners, such as:

Wash hands before eating.

_____3. Host or attend a party.`);

  it('returns the rows unassigned and says so, rather than guessing levels', () => {
    expect(out.layout).toBe('unstructured');
    expect(out.levels).toEqual({});
    expect(out.unassigned.map((r) => r.number)).toEqual([1, 2, 3]);
    expect(out.warnings.join(' ')).toMatch(/level assignment cannot be read/);
  });
});

describe('old per-level layout still parses as before', () => {
  const out = parse(`Sample Badge
Preschool: Do three requirements including the two starred.
_____ *1. Learn what a thing is.
_____ *2. Look at three things.
_____ 3. Draw a thing.
Level 1: Do four requirements including the two starred.
_____ *1. Do Preschool requirements 1 & 2. Find ten things.
_____ *2. Identify the tools.
Optional Requirements:
_____ 3. Visit a place.
_____ 4. Read a book.`);

  it('routes through the section parser', () => {
    expect(out.layout).toBe('sections');
    expect(out.levels.preschool.totalRequired).toBe(3);
    expect(out.levels.preschool.starredCount).toBe(2);
    expect(out.levels.preschool.requirements.map((r) => r.number)).toEqual([1, 2]);
    expect(out.levels.level1.requirements).toHaveLength(2);
    // the unstarred preschool row and the Optional section both land in the pool
    expect(out.optionalRequirements.map((o) => o.text)).toEqual(
      ['Draw a thing.', 'Visit a place.', 'Read a book.']
    );
  });
});

describe('stripLevelRef', () => {
  it.each([
    ['Do Preschool requirements 1 & 2. Find ten things.', 'Find ten things.'],
    ['Do Level 4 requirement #1.', ''],
    ['Do Level 3 requirements # 1 & 2, but identify four constellations.', 'Identify four constellations.'],
    ['Do Level 1 #2. Where does each level of government get its money?', 'Where does each level of government get its money?'],
    ['Do Level 3 #2 and practice cutting a board in half.', 'Practice cutting a board in half.'],
    ['Do Level 3 #3, but cut all pieces for the project yourself.', 'Cut all pieces for the project yourself.'],
    ['Do Eagle requirements 1 & 2 & 3', ''],
    ['Complete Level 1 requirements 1 and 2. What are the pros and cons?', 'What are the pros and cons?'],
    ['Complete Level 3 requirements 1 and 2.', ''],
    ['Complete Level 1 requirements 1 & 2 except color 10 pictures instead of 5',
      'Complete Level 1 requirements 1 & 2 except color 10 pictures instead of 5'],
    ['Complete a puzzle with 100 pieces.', 'Complete a puzzle with 100 pieces.'],
    ['Do a good turn daily.', 'Do a good turn daily.'],
    ['Level 2 and above: Read a book.', 'Level 2 and above: Read a book.'],
  ])('%s', (input, expected) => {
    expect(stripLevelRef(input)).toBe(expected);
  });
});
