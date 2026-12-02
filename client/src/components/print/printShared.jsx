import { useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faGripVertical } from '@fortawesome/free-solid-svg-icons';
import { DndContext, closestCenter, PointerSensor, KeyboardSensor, TouchSensor, useSensor, useSensors } from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { BADGE_LEVELS } from '../../constants/badgeLevels.js';

// What the Print page and the print window from a badge share: the choices,
// how a person's settings are kept, and the list of badges and awards.

// 'letter-2up' is two half-Letter pages side by side on a landscape Letter sheet, to cut down the middle.
export const PAPER = { a5: 'A5', 'letter-2up': 'Letter, two-up (cut in half)', 'half-letter': 'Half Letter', letter: 'Letter', a4: 'A4' };
export const TONE = { plain: 'Straightforward', funny: 'Friendly, sometimes funny', dry: 'Dry and a bit sarcastic' };
export const GUIDE = { none: 'No guide', kitten: 'A kitten', doodle: 'A notebook-doodle kid', bunny: 'A bunny', turtle: 'A goofy turtle' };
export const GUIDE_DEFAULT_NAME = { kitten: 'Pip', doodle: 'Gus', bunny: 'Clover', turtle: 'Pebble' };
// Examples shown in the empty "what the guide is like" box.
export const FLAVOR_HINT = { kitten: 'e.g. purrs a lot, loves naps', doodle: 'e.g. makes terrible puns', bunny: "e.g. says “what's up, doc?” now and then, extra sweet", turtle: 'e.g. slow and dreamy, loves a good nap' };

/** What the guide should be like, in the family's words: rewrites only its speech bubbles. */
export function GuideFlavorField({ prefs, setPref, person }) {
  if (!prefs.guide || prefs.guide === 'none') return null;
  return (
    <div className="w-full space-y-2">
      <label className="flex items-start gap-2 text-sm text-gray-700 dark:text-gray-200 cursor-pointer">
        <input type="checkbox" checked={guideEasy(prefs, person)} onChange={(e) => setPref({ guideEasy: e.target.checked })} className="accent-brand-500 w-4 h-4 mt-0.5" />
        <span>
          Emojis only, for a preschooler
          <span className="block text-xs text-gray-400">The guide “talks” in one to three emojis a bubble and no words, so a child who can’t read yet can follow along.</span>
        </span>
      </label>
      <div>
      <span className={label}>What {prefs.guideName || GUIDE_DEFAULT_NAME[prefs.guide] || 'the guide'} is like <span className="font-normal text-gray-400">(optional)</span></span>
      <input value={prefs.guideFlavor || ''} maxLength={200} placeholder={FLAVOR_HINT[prefs.guide] || 'e.g. extra sweet'}
        onChange={(e) => setPref({ guideFlavor: e.target.value })} className={`${field} w-full`} />
      <span className="block text-[11px] text-gray-400 mt-1">
        Only the guide’s speech bubbles change. The first time with a new wish it adds a little AI use (a fraction of a cent a page); after that it’s kept.
      </span>
      </div>
    </div>
  );
}

/** Emojis-only guide: on for a preschooler unless the family has said otherwise. */
export const guideEasy = (prefs, person) => prefs.guideEasy ?? person?.badgeLevel === 'preschool';

export const STYLE = { plain: 'Plain', comic: 'Playful', textbook: 'Fun textbook', scientific: 'Scientific' };
// `order`: the person's badges and awards (task set ids) in the order they print.
export const DEFAULT_PREFS = { lines: 2, includeTeaching: false, tone: 'plain', guide: 'none', guideName: '', guideFlavor: '', style: 'plain', layout: 'booklet', stepPages: false, order: [] };
// In a booklet the choice is one badge, or every award together.
export const AWARDS = '__awards__';

// How a person likes their pages is a convenience kept on this device; the
// page works the same if it cannot be read or written.
export const loadPrefs = (userId) => {
  try { return { ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem(`fd.print.prefs.${userId}`) || '{}') }; }
  catch { return { ...DEFAULT_PREFS }; }
};
export const savePrefs = (userId, prefs) => {
  try { localStorage.setItem(`fd.print.prefs.${userId}`, JSON.stringify(prefs)); } catch { /* private window */ }
};

/** A person's items in their chosen print order; any not yet placed keep their own order, after. */
export function orderItems(items, order = []) {
  const at = new Map(order.map((id, i) => [id, i]));
  return items.map((it, i) => ({ it, i }))
    .sort((a, b) => (at.get(a.it.taskSetId) ?? 1e6 + a.i) - (at.get(b.it.taskSetId) ?? 1e6 + b.i))
    .map(({ it }) => it);
}

/** The whole order after one group (badges, or awards) was rearranged. */
export function withGroupOrder(all, group, groupIds) {
  const inGroup = new Set(group.map((i) => i.taskSetId));
  const queue = [...groupIds];
  return all.map((i) => (inGroup.has(i.taskSetId) ? queue.shift() : i.taskSetId));
}

export const field = 'text-sm px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 text-gray-800 dark:text-gray-100 focus:ring-2 focus:ring-brand-400 outline-none';
export const primary = 'px-4 py-2 rounded-lg bg-brand-500 text-white text-sm font-semibold hover:bg-brand-600 disabled:opacity-40 disabled:cursor-not-allowed';
export const label = 'block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1';
export const shortLevel = (k) => (BADGE_LEVELS[k]?.label || k || '').split(' · ')[0];

export function Select({ value, onChange, options, className = '' }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} className={`${field} ${className}`}>
      {Object.entries(options).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
    </select>
  );
}

export function BadgeThumb({ file, isAward }) {
  const [bad, setBad] = useState(false);
  if (!file || bad) {
    return <span className="w-9 h-9 shrink-0 rounded-full bg-amber-50 dark:bg-gray-700 flex items-center justify-center text-base">{isAward ? '🏆' : '🏅'}</span>;
  }
  return <img src={`/api/uploads/badges/${file}`} alt="" onError={() => setBad(true)} className="w-9 h-9 shrink-0 rounded-full object-cover" />;
}

/** A person's avatar and name, as a pill. */
export function PersonPill({ person }) {
  const initials = (person?.name || '?').split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  return (
    <span className="inline-flex items-center gap-2 pl-1 pr-3 py-1 rounded-full border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800">
      <span className="w-7 h-7 rounded-full flex items-center justify-center text-white text-sm font-semibold" style={{ backgroundColor: person?.avatarColor || '#a8a29e' }}>
        {person?.avatarEmoji ? <span className="text-base leading-none">{person.avatarEmoji}</span> : initials}
      </span>
      <span className="text-sm font-semibold text-gray-900 dark:text-gray-100">{person?.name}</span>
    </span>
  );
}

function Row({ item, control, extra, sortable }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.taskSetId, disabled: !sortable });
  const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.6 : 1, zIndex: isDragging ? 20 : undefined, position: 'relative' };
  return (
    <li ref={setNodeRef} style={style} className="flex items-center gap-2 bg-white dark:bg-gray-800">
      <label className="flex-1 min-w-0 flex items-center gap-3 py-2 cursor-pointer">
        {control}
        <BadgeThumb file={item.imageFile} isAward={item.isAward} />
        <span className="flex-1 min-w-0">
          <span className="block text-sm font-medium text-gray-900 dark:text-gray-100 truncate">{item.name}</span>
          <span className="block text-xs text-gray-400 dark:text-gray-500">
            {item.isAward ? 'Award' : 'Badge'} · {shortLevel(item.level)}
            {item.done ? ' · finished' : item.stepCount ? ` · ${item.completedCount} of ${item.stepCount} done` : ''}
          </span>
        </span>
      </label>
      {extra}
      {sortable && (
        <button type="button" {...attributes} {...listeners} aria-label={`Drag ${item.name} to change the print order`} title="Drag to change the print order"
          className="shrink-0 px-2 py-2 rounded text-gray-300 dark:text-gray-600 hover:text-gray-500 dark:hover:text-gray-400 cursor-grab active:cursor-grabbing touch-none">
          <FontAwesomeIcon icon={faGripVertical} />
        </button>
      )}
    </li>
  );
}

/**
 * Badges or awards in print order, top first, each with a drag handle on its
 * right. `control(item)` is the box or radio on the left, `extra(item)` sits
 * before the handle; `onReorder(ids)` gets the group's new order.
 */
export function PrintItemList({ items, control = () => null, extra = () => null, onReorder, sortable = true }) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 120, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const ids = items.map((i) => i.taskSetId);
  const end = ({ active, over }) => {
    if (!over || active.id === over.id) return;
    onReorder?.(arrayMove(ids, ids.indexOf(active.id), ids.indexOf(over.id)));
  };
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={end}>
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <ul className="divide-y divide-gray-100 dark:divide-gray-700">
          {items.map((i) => <Row key={i.taskSetId} item={i} control={control(i)} extra={extra(i)} sortable={sortable && items.length > 1} />)}
        </ul>
      </SortableContext>
    </DndContext>
  );
}
