import { describe, it, expect } from 'vitest';
import { diffBadge, toImportShape, fromLibraryRows, similarity } from '../scripts/lib/badgeDiff.js';

const shape = (reqs, opts = [], picks = {}, extra = {}) => ({
  reqs: reqs.map(([level, text]) => ({ level, text })),
  opts: opts.map((text) => ({ text, level: null })),
  picks, layout: 'range', warnings: [], unassigned: null, ...extra,
});
const TEACH_OLD = 'Teach someone how to do a skill from this badge or teach some knowledge about this badge to someone. You can teach kids, your spouse, seniors, anyone. If for some reason you cannot teach what you have learned to someone else, you may choose an additional 2 optional requirements instead.';
const TEACH_NEW = 'Teach someone how to do a skill from this badge or teach some knowledge about this badge to someone. You can teach kids, your spouse, seniors, anyone.';

describe('diffBadge', () => {
  const base = shape(
    [['preschool', 'Learn what a tree is.'], ['level1', 'Name the parts of a tree.']],
    ['Visit a tree farm.', 'Draw the life cycle of a tree.'],
    { preschool: 1, level1: 2 },
  );

  it('ignores punctuation, case and spacing', () => {
    const next = shape(
      [['preschool', 'learn what a tree is'], ['level1', 'Name the parts of a  tree.']],
      ['Visit a tree farm.', 'Draw the life‑cycle of a tree.'],
      { preschool: 1, level1: 2 },
    );
    expect(diffBadge(base, next).status).toBe('unchanged');
  });

  it('counts the site-wide teach rewording as boilerplate, not an edit', () => {
    const a = shape([['level5', TEACH_OLD]], [], { level5: 7 });
    const b = shape([['level5', TEACH_NEW]], [], { level5: 7 });
    const d = diffBadge(a, b);
    expect(d.status).toBe('boilerplate');
    expect(d.teachReworded).toBe(true);
    expect(d.edited).toEqual([]);
  });

  it('pairs a reworded requirement as one edit rather than a remove plus an add', () => {
    const next = shape(
      [['preschool', 'Learn what a tree is.'], ['level1', 'Name the five main parts of a tree.']],
      ['Visit a tree farm.', 'Draw the life cycle of a tree.'], { preschool: 1, level1: 2 },
    );
    const d = diffBadge(base, next);
    expect(d.status).toBe('edited');
    expect(d.edited).toHaveLength(1);
    expect(d.edited[0].from).toBe('Name the parts of a tree.');
    expect(d.added).toEqual([]);
    expect(d.removed).toEqual([]);
  });

  it('reads a requirement that lost a swallowed links block as an edit', () => {
    const long = 'Find out what role dogs played in the aftermath of the storm. Third Party Resources: Museum website: https://example.org/teach-learn/a-very-long-address-that-outweighs-the-sentence-itself';
    const a = shape([['preschool', 'Learn what a tree is.']], [long], { preschool: 1 });
    const b = shape([['preschool', 'Learn what a tree is.']], ['Find out what role dogs played in the aftermath of the storm.'], { preschool: 1 });
    const d = diffBadge(a, b);
    expect(d.status).toBe('edited');
    expect(d.added).toEqual([]);
    expect(d.removed).toEqual([]);
  });

  it('reports unrelated text as added and removed', () => {
    const next = shape(
      [['preschool', 'Learn what a tree is.'], ['level1', 'Name the parts of a tree.']],
      ['Visit a tree farm.', 'Find out what role dogs played in the rescue.'], { preschool: 1, level1: 2 },
    );
    const d = diffBadge(base, next);
    expect(d.status).toBe('changed');
    expect(d.added.map((a) => a.text)).toEqual(['Find out what role dogs played in the rescue.']);
    expect(d.removed.map((r) => r.text)).toEqual(['Draw the life cycle of a tree.']);
  });

  it('calls it restructured when a row changes level or pick counts change', () => {
    const next = shape(
      [['preschool', 'Learn what a tree is.']],
      ['Visit a tree farm.', 'Draw the life cycle of a tree.', 'Name the parts of a tree.'],
      { preschool: 1, level1: 3 },
    );
    const d = diffBadge(base, next);
    expect(d.status).toBe('restructured');
    expect(d.moved).toEqual([{ text: 'Name the parts of a tree.', from: 'req:level1', to: 'opt' }]);
    expect(d.picks).toEqual([{ level: 'level1', from: 2, to: 3 }]);
  });

  it('treats a row repeated at every level as one row in several places', () => {
    const all = (levels) => shape(levels.map((l) => [l, 'Earn the Fire Safety badge at your level.']), [],
      Object.fromEntries(levels.map((l) => [l, 0])), { layout: 'all' });
    expect(diffBadge(all(['level2', 'level3']), all(['level2', 'level3'])).status).toBe('unchanged');
    const widened = diffBadge(all(['level2', 'level3']), all(['level1', 'level2', 'level3']));
    expect(widened.status).toBe('restructured');
    expect(widened.moved[0]).toMatchObject({ from: 'req:level2,req:level3', to: 'req:level1,req:level2,req:level3' });
  });

  it('flags a page without instructions for review instead of inventing moves', () => {
    const next = shape([], [], {}, {
      layout: 'unstructured',
      unassigned: [{ text: 'Learn what a tree is.' }, { text: 'Name the parts of a tree.' },
        { text: 'Visit a tree farm.' }, { text: 'Learn how a compass works.' }],
    });
    const d = diffBadge(base, next);
    expect(d.moved).toEqual([]);
    expect(d.picks).toEqual([]);
    expect(d.added.map((a) => a.text)).toEqual(['Learn how a compass works.']);
    expect(d.needsReview).toBe(true);
  });

  it('does not ask for review when an instruction-less page says the same thing', () => {
    const next = shape([], [], {}, {
      layout: 'unstructured',
      unassigned: [...base.reqs, ...base.opts].map((r) => ({ text: r.text })),
    });
    const d = diffBadge(base, next);
    expect(d.status).toBe('unchanged');
    expect(d.needsReview).toBe(false);
  });
});

describe('toImportShape mirrors importBadges.js', () => {
  const parsed = {
    layout: 'sections',
    levels: {
      preschool: { totalRequired: 3, starredCount: 2, requirements: [
        { number: 1, starred: true, text: 'Learn what wood is.' },
        { number: 2, starred: true, text: 'Look at three woods.' },
        { number: 3, starred: false, text: 'Not starred, so not a required row.' },
      ] },
      level1: { totalRequired: 4, starredCount: 2, requirements: [
        { number: 1, starred: true, text: 'Do Preschool requirements 1 & 2. Find ten wooden things.' },
        { number: 2, starred: true, text: 'Do Preschool requirement #1.' },
      ] },
    },
    optionalRequirements: [{ number: 5, text: ' Visit a mill. ', level: null }, { number: 6, text: '   ' }],
  };
  const s = toImportShape(parsed);

  it('keeps starred rows only, with cross-references stripped and empty rows dropped', () => {
    expect(s.reqs).toEqual([
      { level: 'preschool', text: 'Learn what wood is.' },
      { level: 'preschool', text: 'Look at three woods.' },
      { level: 'level1', text: 'Find ten wooden things.' },
    ]);
  });
  it('derives picks as totalRequired − starredCount and trims optionals', () => {
    expect(s.picks).toEqual({ preschool: 1, level1: 2 });
    expect(s.opts).toEqual([{ number: 5, text: 'Visit a mill.', level: null }]);
  });
});

describe('fromLibraryRows', () => {
  it('orders required rows and parses pick counts', () => {
    const s = fromLibraryRows(
      { level_opt_counts: '{"preschool":1}' },
      [{ level: 'level1', sort_order: 2, text: 'B' }, { level: 'preschool', sort_order: 0, text: 'A' }],
      [{ text: 'O', level: null }],
    );
    expect(s.reqs.map((r) => r.text)).toEqual(['A', 'B']);
    expect(s.picks).toEqual({ preschool: 1 });
  });
});

describe('similarity', () => {
  it('is 1 for the same text and low for unrelated text', () => {
    expect(similarity('Visit a tree farm.', 'visit a tree farm')).toBe(1);
    expect(similarity('Visit a tree farm.', 'Learn how a compass works.')).toBeLessThan(0.4);
    expect(similarity('Name the parts of a tree.', 'Name the five main parts of a tree.')).toBeGreaterThan(0.6);
  });
});
