import { useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowTrendUp, faClock } from '@fortawesome/free-solid-svg-icons';
import Modal from '../shared/Modal.jsx';
import { formatCents } from '../../utils/formatCents.js';
import { weeksUntil } from '../../hooks/useGoals.js';

const FIELD_CLS = 'w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-400 dark:bg-gray-700 dark:text-gray-200';
const LABEL_CLS = 'block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1';

/**
 * Add or edit one goal. The same form either way — editing just gains the
 * progress it already has, and the way out.
 */
export default function GoalFormModal({ open, onClose, goal, cooldownLabel, onSave, onAbandon }) {
  const isEdit = !!goal;
  const [name, setName] = useState(goal?.name || '');
  const [dollars, setDollars] = useState(goal ? (goal.target_cents / 100).toFixed(2) : '');
  const [targetDate, setTargetDate] = useState(goal?.target_date || '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const targetCents = Math.round(parseFloat(dollars || '0') * 100);
  const weeks = weeksUntil(targetDate);
  const remaining = Math.max(0, targetCents - (goal?.saved_cents || 0));
  const perWeek = weeks && weeks > 0 && remaining > 0 ? Math.ceil(remaining / weeks) : null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) { setError('Give it a name.'); return; }
    if (!(targetCents > 0)) { setError('How much does it cost?'); return; }
    setError('');
    setSaving(true);
    try {
      await onSave({ name: name.trim(), target_cents: targetCents, target_date: targetDate || null });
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
      subtitle={isEdit ? null : 'Give it a name, a price, and a day you want it.'}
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

        <div className="flex gap-2">
          <div className="w-36 shrink-0">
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
          <div className="flex-1">
            <label className={LABEL_CLS}>Want it by</label>
            <input
              type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)}
              className={FIELD_CLS}
            />
          </div>
        </div>

        {perWeek !== null && (
          <div className="flex items-start gap-2.5 p-3 rounded-lg bg-brand-50 dark:bg-brand-900/30 border border-brand-200 dark:border-brand-800">
            <FontAwesomeIcon icon={faArrowTrendUp} className="mt-0.5 text-brand-600 dark:text-brand-300 text-sm shrink-0" />
            <p className="text-sm text-brand-700 dark:text-brand-200">
              That&rsquo;s <strong>{weeks} {weeks === 1 ? 'week' : 'weeks'}</strong> away. Putting in about{' '}
              <span className="font-mono font-bold">{formatCents(perWeek)}</span> a week gets you there in time.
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
