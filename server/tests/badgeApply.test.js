import { describe, it, expect } from 'vitest';
import { rebuildRows, newBadgeRow, decide, cleanBadgeName, nameKey } from '../scripts/lib/badgeApply.js';

const badge = { id: 7, level_opt_counts: '{"preschool":1,"level1":1}' };
const current = {
  levelRows: [
    { badge_id: 7, level: 'preschool', sort_order: 0, text: 'Learn what a tree is.', short_text: 'Learn what a tree is' },
    { badge_id: 7, level: 'level1', sort_order: 1, text: 'Name the parts of a tree.', short_text: 'Name tree parts' },
  ],
  optRows: [
    { badge_id: 7, req_number: 3, text: 'Visit a tree farm.', level: null, short_text: 'Visit a tree farm' },
    { badge_id: 7, req_number: 4, text: 'Draw the life cycle of a tree.', level: 'level1', short_text: 'Draw a tree life cycle' },
    { badge_id: 7, req_number: 5, text: 'Read a book on forestry and report on it to your family.', level: null, short_text: 'Read a forestry book' },
  ],
};
const shape = {
  reqs: [
    { level: 'preschool', text: 'Learn what a tree is.' },
    { level: 'level1', text: 'Name the five main parts of a tree.' },        // reworded
  ],
  opts: [
    { number: 8, text: 'Visit a tree farm.', level: null },                    // unchanged
    { number: 9, text: 'Draw the life cycle of a tree.', level: null },        // pooled
    { number: 10, text: 'Read a book about forestry and report on it to your family.', level: null }, // reworded
    { number: 11, text: 'Learn how a compass works.', level: null },           // new
  ],
  picks: { preschool: 1, level1: 2 }, layout: 'range', warnings: [], unassigned: null,
};

describe('rebuildRows', () => {
  const built = rebuildRows(badge, current, shape);

  it('numbers required rows in order and takes pick counts from the page', () => {
    expect(built.levelRows.map((r) => [r.level, r.sort_order])).toEqual([['preschool', 0], ['level1', 1]]);
    expect(JSON.parse(built.level_opt_counts)).toEqual({ preschool: 1, level1: 2 });
    expect(built.optRows.map((r) => r.req_number)).toEqual([8, 9, 10, 11]);
  });

  it('keeps a step title when the text is unchanged or only reworded', () => {
    expect(built.levelRows.map((r) => r.short_text)).toEqual(['Learn what a tree is', 'Name tree parts']);
    expect(built.optRows.map((r) => r.short_text)).toEqual(
      ['Visit a tree farm', 'Draw a tree life cycle', 'Read a forestry book', null]
    );
  });

  it('marks a reworded optional with what it used to say, and nothing else', () => {
    expect(built.optRows[2].was).toBe('Read a book on forestry and report on it to your family.');
    expect(built.optRows.filter((r) => 'was' in r)).toHaveLength(1);
    expect('was' in built.levelRows[1]).toBe(false);        // required rows carry no pick links
  });
});

describe('decide', () => {
  it('updates anything that changed and keeps what did not', () => {
    expect(decide({ status: 'restructured' }).action).toBe('update');
    expect(decide({ status: 'boilerplate' }).action).toBe('update');
    expect(decide({ status: 'unchanged' }).action).toBe('keep');
  });
  it('deactivates only on a real 404', () => {
    expect(decide({ status: 'gone', reason: 'x-badge: HTTP 404' }).action).toBe('deactivate');
    expect(decide({ status: 'gone', reason: 'fetch failed' }).action).toBe('skip');
    expect(decide({ status: 'gone', reason: 'no page in the snapshot' }).action).toBe('skip');
  });
  it('never restructures from a page with no Instructions block', () => {
    expect(decide({ status: 'changed', unstructured: true, needsReview: true }).action).toBe('skip');
    expect(decide({ status: 'unchanged', unstructured: true, needsReview: false }).action).toBe('keep');
  });
  it('leaves an unreadable page alone', () => {
    expect(decide({ status: 'unreadable', reason: 'no rows' }).action).toBe('skip');
  });
});

describe('new badges', () => {
  it('cleans names the way ours read', () => {
    expect(cleanBadgeName('Crocodile &amp; Alligator Badge')).toBe('Crocodile & Alligator');
    expect(cleanBadgeName('Field Trips Badge (Specific)')).toBe('Field Trips (Specific)');
    expect(nameKey('College (speciﬁc)')).toBe(nameKey('College (Specific)'));   // "fi" ligature
  });
  it('are added switched off, with no art or description yet', () => {
    const row = newBadgeRow({ id: 2000, slug: 'owl-badge', snapshotDate: '2026-11-30', active: false,
      parsed: { name: 'Owl Badge', category: 'Discover the Outdoors', author: 'A. Writer' }, shape: { picks: { level1: 2 } } });
    expect(row).toMatchObject({ id: 2000, name: 'Owl', slug: 'owl-badge', category: 'Discover the Outdoors',
      is_active: 0, is_award: 0, image_file: null, description: '', scraped_at: '2026-11-30',
      source_url: 'https://curiosityuntamed.com/badges/owl-badge/', level_opt_counts: '{"level1":2}' });
  });
  it('drops a category that is not one of the nine areas', () => {
    const row = newBadgeRow({ id: 1, slug: 'x', snapshotDate: '2026-11-30', active: true,
      parsed: { name: 'X', category: 'Discover the Wrold' }, shape: { picks: {} } });
    expect(row.category).toBe('');
    expect(row.is_active).toBe(1);
  });
});
