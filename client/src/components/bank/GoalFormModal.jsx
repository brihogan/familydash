import { useState, useEffect, useRef } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowTrendUp, faClock } from '@fortawesome/free-solid-svg-icons';
import Modal from '../shared/Modal.jsx';
import { formatCents } from '../../utils/formatCents.js';
import { weeksUntil, isoWeeksFromNow, formatGoalDate } from '../../hooks/useGoals.js';

const FIELD_CLS = 'w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-400 dark:bg-gray-700 dark:text-gray-200';
const LABEL_CLS = 'block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1';

// Everything snaps to a quarter — the smallest coin a kid actually saves in, and
// it keeps the slider's steps countable rather than a smear of odd cents.
const QUARTER = 25;

// Nobody's pocket money is $50 a week, so there is no sense offering more —
// past this the slider is just a way to make the goal look instantly reachable.
const WEEKLY_CAP = 5000;

// Floor. On a goal small enough that half its price is under this there is
// nothing left to choose, so the slider gives way to a plain statement.
const WEEKLY_MIN = 300;

/** Top of the slider: half the goal's PRICE, capped, snapped down to a quarter. */
function ceilingFor(targetCents) {
  return Math.max(QUARTER, Math.min(Math.floor(targetCents / 2 / QUARTER) * QUARTER, WEEKLY_CAP));
}

/**
 * Add or edit one goal. The same form either way — editing just gains the
 * progress it already has, and the way out.
 */
export default function GoalFormModal({ open, onClose, goal, cooldownLabel, onSave, onAbandon }) {
  const isEdit = !!goal;
  const [name, setName] = useState(goal?.name || '');
  const [dollars, setDollars] = useState(goal ? (goal.target_cents / 100).toFixed(2) : '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const targetCents = Math.round(parseFloat(dollars || '0') * 100);
  const remaining = Math.max(0, targetCents - (goal?.saved_cents || 0));

  // The kid sets what they can put in each WEEK and is told how long that takes.
  // The other way round — pick a date, be told the weekly figure — asks them to
  // commit to the one number they don't control. A date is still what gets
  // stored; it is just derived rather than typed.
  //
  // The slider's top comes from the goal's PRICE, not from what is left to save.
  // Tying it to the remainder shrank the range as the goal filled up, so the
  // same goal offered a smaller weekly maximum every week — the control kept
  // moving under a kid who had done nothing but save. Half of the price, capped
  // at $50: half because a goal finishable in one week isn't a goal, and the cap
  // so a $500 goal doesn't dangle $250 a week.
  const maxPerWeek = ceilingFor(targetCents);
  const minPerWeek = Math.min(WEEKLY_MIN, maxPerWeek);
  const draggable = maxPerWeek > minPerWeek;
  const seedFor = (target, left) => {
    const snapped = Math.round(left / 10 / QUARTER) * QUARTER; // roughly ten weeks to finish
    const ceiling = ceilingFor(target);
    return Math.min(Math.max(snapped, Math.min(WEEKLY_MIN, ceiling)), ceiling);
  };

  const [perWeek, setPerWeek] = useState(() => {
    // Editing: recover the weekly figure implied by the date already on the goal.
    const existingWeeks = weeksUntil(goal?.target_date);
    if (existingWeeks && existingWeeks > 0) {
      const implied = (goal.target_cents - (goal.saved_cents || 0)) / existingWeeks;
      return Math.max(Math.round(implied / QUARTER) * QUARTER, QUARTER);
    }
    return seedFor(goal?.target_cents || 0, goal?.target_cents || 0);
  });

  // On a new goal the price is typed AFTER this mounts, so a seed computed once
  // would leave the slider pinned at its 25c floor — which reads as "320 weeks
  // to go" and looks broken. Re-seed as the price changes, but stop the moment
  // the kid drags it: past that point the number is theirs, not ours.
  const sliderTouched = useRef(false);
  useEffect(() => {
    // Only ever auto-seed a NEW goal. An existing one already has a pace implied
    // by its date, recovered above; re-seeding here would quietly overwrite it
    // every time the form opened, so the slider never showed where the goal
    // actually stood.
    if (isEdit || sliderTouched.current || remaining <= 0) return;
    setPerWeek(seedFor(targetCents, remaining));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetCents, remaining]);

  const clampedPerWeek = Math.min(Math.max(perWeek, minPerWeek), maxPerWeek);
  const weeks = remaining > 0 && clampedPerWeek > 0 ? Math.ceil(remaining / clampedPerWeek) : null;
  const targetDate = weeks ? isoWeeksFromNow(weeks) : null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) { setError('Give it a name.'); return; }
    if (!(targetCents > 0)) { setError('How much does it cost?'); return; }
    setError('');
    setSaving(true);
    try {
      await onSave({
        name: name.trim(),
        target_cents: targetCents,
        target_date: targetDate || null,
        // Kept alongside the date because it cannot be recovered from it: the
        // week count rounds up, so dividing back out lands just under what was
        // dragged. The card shows this figure, not a re-derived one.
        weekly_cents: remaining > 0 ? clampedPerWeek : null,
      });
    } catch (err) {
      setError(err.response?.data?.error || 'Could not save that goal.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? goal.name : 'New goal'}
      subtitle={isEdit ? null : 'Name it, price it, then say what you can put in each week.'}
    >
      {isEdit && (
        <div className="mb-4 p-3 rounded-lg bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700">
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-sm font-semibold text-gray-700 dark:text-gray-300">Saved so far</p>
            <p className="font-mono text-sm font-bold text-green-700 dark:text-green-400">
              {formatCents(goal.saved_cents)}
              <span className="ml-1 font-normal text-gray-400 dark:text-gray-500">of {formatCents(goal.target_cents)}</span>
            </p>
          </div>
          <div className="mt-2 h-2 rounded-full bg-gray-200 dark:bg-gray-700 overflow-hidden">
            <div className="h-full rounded-full bg-green-500" style={{ width: `${goal.percent}%` }} />
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className={LABEL_CLS}>What is it?</label>
          <input
            type="text" value={name} onChange={(e) => setName(e.target.value)} maxLength={100}
            placeholder="Nintendo Switch game" className={FIELD_CLS}
          />
        </div>

        <div className="w-36">
          <label className={LABEL_CLS}>How much?</label>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-gray-400">$</span>
            <input
              type="number" step="0.01" min="0.01" inputMode="decimal"
              value={dollars} onChange={(e) => setDollars(e.target.value)}
              placeholder="0.00" className={`${FIELD_CLS} pl-6 font-mono`}
            />
          </div>
        </div>

        {/* Drag the weekly amount; the finish line moves. */}
        {remaining > 0 && (
          <div>
            <div className="flex items-baseline justify-between gap-2 mb-1">
              <label className={LABEL_CLS}>How much a week?</label>
              <span className="font-mono text-base font-bold text-green-700 dark:text-green-400">
                {formatCents(clampedPerWeek)}
              </span>
            </div>
            {draggable ? (
              <>
                <input
                  type="range"
                  min={minPerWeek} max={maxPerWeek} step={QUARTER}
                  value={clampedPerWeek}
                  onChange={(e) => { sliderTouched.current = true; setPerWeek(Number(e.target.value)); }}
                  className="w-full h-11 accent-brand-500 cursor-pointer"
                  aria-label="How much a week"
                />
                <div className="flex justify-between text-[11px] text-gray-400 dark:text-gray-500 font-mono -mt-1">
                  <span>{formatCents(minPerWeek)}</span>
                  <span>{formatCents(maxPerWeek)}</span>
                </div>
              </>
            ) : (
              <p className="text-xs text-gray-500 dark:text-gray-400">
                It&rsquo;s small enough that this is the whole plan &mdash; two weeks of{' '}
                <span className="font-mono font-semibold">{formatCents(clampedPerWeek)}</span>.
              </p>
            )}

            <div className="flex items-start gap-2.5 mt-2.5 p-3 rounded-lg bg-brand-50 dark:bg-brand-900/30 border border-brand-200 dark:border-brand-800">
              <FontAwesomeIcon icon={faArrowTrendUp} className="mt-0.5 text-brand-600 dark:text-brand-300 text-sm shrink-0" />
              <p className="text-sm text-brand-700 dark:text-brand-200">
                {weeks === 1 ? (
                  <>You&rsquo;d have it <strong>next week</strong> &mdash; about {formatGoalDate(targetDate)}.</>
                ) : (
                  <><strong>{weeks} weeks</strong> to go &mdash; you&rsquo;d have it about{' '}
                  <strong>{formatGoalDate(targetDate)}</strong>.</>
                )}
                {isEdit && goal.saved_cents > 0 && (
                  <> That counts the {formatCents(goal.saved_cents)} you&rsquo;ve already saved.</>
                )}
              </p>
            </div>
          </div>
        )}

        {remaining === 0 && targetCents > 0 && (
          <div className="flex items-start gap-2.5 p-3 rounded-lg bg-green-50 dark:bg-green-900/25 border border-green-200 dark:border-green-800">
            <FontAwesomeIcon icon={faArrowTrendUp} className="mt-0.5 text-green-600 dark:text-green-400 text-sm shrink-0" />
            <p className="text-sm text-green-700 dark:text-green-300">
              You&rsquo;ve already got enough for this one.
            </p>
          </div>
        )}

        {error && <p className="text-sm text-red-500">{error}</p>}

        <div className="flex gap-2">
          <button
            type="submit" disabled={saving}
            className="flex-1 bg-brand-500 hover:bg-brand-600 text-white py-2.5 rounded-lg text-sm font-medium disabled:opacity-50 transition-colors"
          >
            {saving ? 'Saving…' : isEdit ? 'Save changes' : 'Start saving'}
          </button>
          <button
            type="button" onClick={onClose}
            className="px-4 py-2.5 border border-gray-300 dark:border-gray-600 rounded-lg text-sm text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
          >
            Cancel
          </button>
        </div>
      </form>

      {isEdit && onAbandon && (
        <div className="mt-5 pt-4 border-t border-gray-200 dark:border-gray-700">
          {goal.saved_cents > 0 && (
            <div className="flex items-center gap-3 p-3 rounded-lg bg-amber-50 dark:bg-amber-900/25 border border-amber-200 dark:border-amber-900">
              <FontAwesomeIcon icon={faClock} className="text-amber-700 dark:text-amber-400 shrink-0" />
              <p className="text-xs leading-relaxed text-amber-800 dark:text-amber-300">
                Give up on this goal and your <span className="font-mono font-bold">{formatCents(goal.saved_cents)}</span>{' '}
                goes to Checking{cooldownLabel ? <> &mdash; but not for <strong>{cooldownLabel}</strong>. You can change your mind the whole time.</> : '.'}
              </p>
            </div>
          )}
          <button
            type="button"
            onClick={() => onAbandon(goal)}
            className="mt-2.5 w-full py-2.5 border border-gray-300 dark:border-gray-600 rounded-lg text-sm text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
          >
            Give up on this goal
          </button>
        </div>
      )}
    </Modal>
  );
}
