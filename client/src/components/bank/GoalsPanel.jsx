import { useState, useMemo, useEffect, useRef } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faPlus, faClock, faCheck, faArrowTrendUp, faChevronRight, faPencil,
} from '@fortawesome/free-solid-svg-icons';
import { accountsApi } from '../../api/accounts.api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { formatCents } from '../../utils/formatCents.js';
import useGoals, { formatCountdown, weeksUntil, formatGoalDate } from '../../hooks/useGoals.js';
import Modal from '../shared/Modal.jsx';
import MoneyPopover from './MoneyPopover.jsx';
import GoalFormModal from './GoalFormModal.jsx';

/** "2 days", "3 hours", "45 minutes" — the parent's setting in the kid's words. */
export function cooldownLabel(seconds) {
  if (!seconds) return null;
  if (seconds % 86400 === 0) { const d = seconds / 86400; return `${d} ${d === 1 ? 'day' : 'days'}`; }
  if (seconds % 3600 === 0) { const h = seconds / 3600; return `${h} ${h === 1 ? 'hour' : 'hours'}`; }
  const m = Math.round(seconds / 60);
  return `${m} ${m === 1 ? 'minute' : 'minutes'}`;
}

function ProgressBar({ percent, muted = false, addingPercent = 0 }) {
  return (
    <div className="mt-2.5 h-2 rounded-full bg-gray-200 dark:bg-gray-700 overflow-hidden flex">
      <div
        className={`h-full bg-green-500 ${muted ? 'opacity-35' : ''}`}
        style={{ width: `${Math.min(100, percent)}%` }}
      />
      {addingPercent > 0 && (
        <div className="h-full bg-green-500 opacity-45" style={{ width: `${addingPercent}%` }} />
      )}
    </div>
  );
}

/**
 * The buttons on a waiting transfer. A parent gets the cooling-off period exactly
 * as a kid does — skipping it is a second, deliberate act taken while the
 * remaining time is on screen, not a checkbox ticked before the wait starts.
 */
function PendingActions({ pending, isParent, busy, onCancel, onReleaseNow, cancelLabel }) {
  return (
    <div className="flex items-center gap-2 shrink-0">
      {isParent && (
        <button
          type="button" disabled={busy}
          onClick={() => {
            if (window.confirm(
              `Let ${formatCents(pending.amount_cents)} through now, ${formatCountdown(pending.execute_at)} early?\n\n`
              + 'The wait is there so the money can be put back on second thoughts. Skipping it ends that chance.',
            )) onReleaseNow(pending);
          }}
          className="h-11 px-3 rounded-lg border border-amber-300 dark:border-amber-800 text-xs font-semibold text-amber-700 dark:text-amber-400 hover:bg-amber-100 dark:hover:bg-amber-900/40 disabled:opacity-50 transition-colors"
        >
          Skip the wait
        </button>
      )}
      <button
        type="button" disabled={busy} onClick={() => onCancel(pending)}
        className="h-11 px-3.5 rounded-lg border border-amber-200 dark:border-amber-900 text-sm font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/40 disabled:opacity-50 transition-colors"
      >
        {cancelLabel}
      </button>
    </div>
  );
}

// ── One goal ──────────────────────────────────────────────────────────────────

function GoalRow({ goal, pending, cooldown, isParent, onAdd, onRemove, onEdit, onRelease, onCancelPending, onReleaseNow, busy }) {
  const weeks = weeksUntil(goal.target_date);
  const remaining = goal.remaining_cents;
  // The figure the kid actually dragged, when we have it. Goals made before it
  // was stored fall back to deriving it, which runs a little under.
  const perWeek = goal.weekly_cents
    || (weeks > 0 && remaining > 0 ? Math.ceil(remaining / weeks) : null);

  if (goal.reached) {
    return (
      <div className="border border-green-200 dark:border-green-800 rounded-xl p-3.5 bg-green-50 dark:bg-green-900/25">
        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-baseline gap-0.5 sm:gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <FontAwesomeIcon icon={faCheck} className="text-green-500 shrink-0" />
            <p className="text-sm font-semibold text-gray-700 dark:text-gray-300 truncate">{goal.name}</p>
          </div>
          <p className="font-mono text-sm font-bold text-green-700 dark:text-green-400 whitespace-nowrap">
            {formatCents(goal.saved_cents)}
            <span className="ml-1 font-normal text-gray-400 dark:text-gray-500">of {formatCents(goal.target_cents)}</span>
          </p>
        </div>
        <ProgressBar percent={100} />
        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2 sm:gap-3 mt-3">
          <p className="text-sm font-semibold text-green-700 dark:text-green-400">
            You did it &mdash; no waiting, it&rsquo;s yours.
          </p>
          <button
            type="button" disabled={busy} onClick={() => onRelease(goal)}
            className="w-full sm:w-auto h-11 px-4 rounded-lg bg-green-500 hover:bg-green-600 disabled:opacity-50 text-white text-sm font-semibold transition-colors shrink-0"
          >
            Move to Checking
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="border border-gray-200 dark:border-gray-700 rounded-xl p-3.5 bg-white dark:bg-gray-800">
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-baseline gap-0.5 sm:gap-3">
        <button
          type="button" onClick={() => onEdit(goal)}
          className="group flex items-center gap-1.5 min-w-0 text-left"
        >
          <p className="text-sm font-semibold text-gray-700 dark:text-gray-300 truncate">{goal.name}</p>
          <FontAwesomeIcon icon={faPencil} className="text-[10px] text-gray-300 dark:text-gray-600 group-hover:text-brand-500 transition-colors shrink-0" />
        </button>
        <p className="font-mono text-sm font-bold text-green-700 dark:text-green-400 whitespace-nowrap shrink-0">
          {formatCents(goal.saved_cents)}
          <span className="ml-1 font-normal text-gray-400 dark:text-gray-500">of {formatCents(goal.target_cents)}</span>
          {remaining > 0 && (
            <span className="ml-1.5 font-normal text-gray-400 dark:text-gray-500">
              &middot; {formatCents(remaining)} to go
            </span>
          )}
        </p>
      </div>

      <ProgressBar percent={goal.percent} muted={!!pending} />

      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2 sm:gap-3 mt-2">
        <div className="flex items-center justify-between gap-2 min-w-0 sm:flex-1">
        <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
          {pending
            ? 'Paused while this money is on its way out'
            : !goal.target_date
              ? 'No finish date yet'
              : weeks === 0
                ? `Due about now — ${formatGoalDate(goal.target_date)}`
                : `${perWeek ? `${formatCents(perWeek)} a week · ` : ''}`
                  + `${weeks} ${weeks === 1 ? 'week' : 'weeks'} to go — about ${formatGoalDate(goal.target_date)}`}
        </p>
          <p className="font-mono text-xs text-gray-400 dark:text-gray-500 shrink-0">{goal.percent}%</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button" disabled={busy} onClick={() => onAdd(goal)}
            className="flex-1 sm:flex-none h-11 px-3 rounded-lg border border-gray-300 dark:border-gray-600 text-xs font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-50 transition-colors"
          >
            Add money
          </button>
          {goal.saved_cents > 0 && !pending && (
            <button
              type="button" disabled={busy} onClick={() => onRemove(goal)}
              className="flex-1 sm:flex-none h-11 px-3 rounded-lg border border-gray-300 dark:border-gray-600 text-xs font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-50 transition-colors"
            >
              Take some out
            </button>
          )}
        </div>
      </div>

      {pending && (
        <div className="flex items-center gap-3 mt-3 p-3 rounded-lg bg-amber-50 dark:bg-amber-900/25 border border-amber-200 dark:border-amber-900">
          <FontAwesomeIcon icon={faClock} className="text-amber-700 dark:text-amber-400 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-amber-800 dark:text-amber-300">
              {formatCents(pending.amount_cents)} heading to {pending.to_account_name}
            </p>
            <p className="text-xs text-amber-800/85 dark:text-amber-300/85 mt-0.5">
              You took it out before the goal was done, so it waits{' '}
              <span className="font-mono font-bold">{formatCountdown(pending.execute_at)}</span>.
            </p>
          </div>
          <PendingActions
            pending={pending} isParent={isParent} busy={busy}
            onCancel={onCancelPending} onReleaseNow={onReleaseNow} cancelLabel="Keep it saved"
          />
        </div>
      )}
    </div>
  );
}

// ── Which goal? ───────────────────────────────────────────────────────────────

function PickGoalDialog({ open, onClose, goals, pendingByGoal, availableCents, onPick }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Fill a goal"
      subtitle={`${formatCents(availableCents)} to put in`}
    >
      {goals.length === 0 ? (
        <p className="text-sm text-gray-500 dark:text-gray-400">No goals yet — make one first.</p>
      ) : (
        <div className="flex flex-col gap-2.5">
          {goals.map((goal) => {
            const paused = !!pendingByGoal[goal.id];
            return (
              <button
                key={goal.id}
                type="button"
                disabled={paused}
                onClick={() => onPick(goal)}
                className={`flex items-center gap-3 border rounded-xl p-3.5 text-left transition-colors ${
                  paused
                    ? 'border-gray-200 dark:border-gray-700 opacity-55 cursor-not-allowed'
                    : 'border-gray-200 dark:border-gray-700 hover:border-brand-400 hover:bg-brand-50 dark:hover:bg-brand-900/25'
                }`}
              >
                <div className="flex-1 min-w-0">
                  <div className="flex justify-between items-baseline gap-2.5">
                    <p className="text-sm font-semibold text-gray-700 dark:text-gray-300 truncate">{goal.name}</p>
                    <p className="font-mono text-xs font-bold text-green-700 dark:text-green-400 whitespace-nowrap">
                      {formatCents(goal.saved_cents)}
                      <span className="ml-1 font-normal text-gray-400 dark:text-gray-500">of {formatCents(goal.target_cents)}</span>
                    </p>
                  </div>
                  <ProgressBar percent={goal.percent} />
                  {paused && (
                    <p className="mt-1.5 text-xs text-gray-400 dark:text-gray-500">
                      Paused — {formatCents(pendingByGoal[goal.id].amount_cents)} is on its way out.
                    </p>
                  )}
                </div>
                {!paused && <FontAwesomeIcon icon={faChevronRight} className="text-gray-400 dark:text-gray-500 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}

      <button
        type="button" onClick={onClose}
        className="mt-4 w-full h-11 rounded-lg bg-brand-500 hover:bg-brand-600 text-white text-sm font-semibold transition-colors"
      >
        I&rsquo;m done
      </button>
    </Modal>
  );
}

/**
 * Taking money out of a goal has two very different destinations, so it asks
 * before counting rather than after: the wait only applies on the way to
 * Checking, and the popover's own labels have to say which one is happening.
 */
function MoveDestinationDialog({ open, onClose, goal, otherGoals, checkingName, cooldown, onPick }) {
  if (!goal) return null;
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Take money out of ${goal.name}`}
      subtitle={`${formatCents(goal.saved_cents)} in there — where should it go?`}
    >
      <div className="flex flex-col gap-2.5">
        {otherGoals.map((g) => (
          <button
            key={g.id}
            type="button"
            onClick={() => onPick(g)}
            className="flex items-center gap-3 border border-gray-200 dark:border-gray-700 rounded-xl p-3.5 text-left hover:border-brand-400 hover:bg-brand-50 dark:hover:bg-brand-900/25 transition-colors"
          >
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-gray-700 dark:text-gray-300 truncate">{g.name}</p>
              <p className="text-xs text-green-700 dark:text-green-400 mt-0.5">
                Straight away &mdash; it&rsquo;s still saved
              </p>
            </div>
            <FontAwesomeIcon icon={faChevronRight} className="text-gray-400 dark:text-gray-500 shrink-0" />
          </button>
        ))}

        <button
          type="button"
          onClick={() => onPick(null)}
          className="flex items-center gap-3 border border-gray-200 dark:border-gray-700 rounded-xl p-3.5 text-left hover:border-brand-400 hover:bg-brand-50 dark:hover:bg-brand-900/25 transition-colors"
        >
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-gray-700 dark:text-gray-300 truncate">{checkingName}</p>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              {cooldown ? `Money to spend — waits ${cooldown} first` : 'Money to spend'}
            </p>
          </div>
          <FontAwesomeIcon icon={faChevronRight} className="text-gray-400 dark:text-gray-500 shrink-0" />
        </button>
      </div>

      <button
        type="button" onClick={onClose}
        className="mt-4 w-full h-11 rounded-lg border border-gray-300 dark:border-gray-600 text-sm text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
      >
        Never mind
      </button>
    </Modal>
  );
}

// ── The panel ─────────────────────────────────────────────────────────────────

export default function GoalsPanel({ userId, accounts, onAccountsChanged, openPickerToken = 0 }) {
  const { account, goals, pending_transfers: pending, unassigned_cents: unassigned, loading, error, refresh, setError } =
    useGoals(userId);

  const [formGoal, setFormGoal] = useState(null); // 'new' | goal object
  const [picking, setPicking] = useState(null);   // { fromAccountId } | null
  const [filling, setFilling] = useState(null);   // { goal, source, fromAccountId, viaPicker }
  const [removing, setRemoving] = useState(null); // { goal, dest } — dest null = Checking
  const [movingFrom, setMovingFrom] = useState(null); // goal whose destination is being picked
  const [busy, setBusy] = useState(false);
  const { user } = useAuth();
  const isParent = user?.role === 'parent';

  const checking = useMemo(() => accounts.find((a) => a.type === 'main'), [accounts]);
  const pendingByGoal = useMemo(() => {
    const map = {};
    for (const pt of pending) if (pt.from_goal_id) map[pt.from_goal_id] = pt;
    return map;
  }, [pending]);

  // Giving up on a goal closes it, so its countdown has no goal card left to sit
  // on. Without this the kid would be told they can change their mind and then
  // handed no way to do it.
  const orphanPending = useMemo(() => {
    const active = new Set(goals.map((g) => g.id));
    return pending.filter((pt) => !pt.from_goal_id || !active.has(pt.from_goal_id));
  }, [pending, goals]);

  const cdLabel = cooldownLabel(account?.cooldown_seconds);

  // The deposit flow bumps this once the money has landed in Checking: "you just
  // got paid — want to put any of it towards a goal?" Funding from Checking is
  // right because that is where the deposit actually is by now.
  //
  // It has to wait for the goals to arrive. This panel MOUNTS in response to the
  // bump (the page switches to the goals account first), so on that first render
  // the token is already set and `goals` is still an empty array mid-fetch — a
  // token-only dependency list checks once, too early, and never fires again.
  // Hence the ref: fire on whichever render first has both.
  const promptedFor = useRef(0);
  useEffect(() => {
    if (openPickerToken <= 0 || promptedFor.current === openPickerToken) return;
    if (loading || goals.length === 0) return; // nothing to offer yet
    promptedFor.current = openPickerToken;
    setPicking({ fromAccountId: checking?.id });
  }, [openPickerToken, loading, goals.length, checking?.id]);

  const run = async (fn) => {
    setBusy(true);
    try {
      await fn();
      await refresh();
      await onAccountsChanged?.();
    } catch (err) {
      setError(err.response?.data?.error || 'That did not work.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <p className="text-sm text-gray-400 dark:text-gray-500 p-4">Loading goals…</p>;
  if (!account) return null;

  const openFill = (goal, fromAccountId, viaPicker = false) => {
    const source = fromAccountId
      ? checking
      : { id: account.id, name: 'Not in a goal yet', balance_cents: unassigned };
    setFilling({ goal, source, fromAccountId, viaPicker });
  };

  return (
    <div className="rounded-xl border-2 border-gray-100 dark:border-gray-700 bg-white dark:bg-gray-800 p-4 shadow-sm">
      {/* Header + the two settings the parent fixed */}
      <div className="flex items-center gap-2.5 flex-wrap mb-3.5">
        <p className="text-base font-semibold text-gray-900 dark:text-gray-100">Goals</p>
        <div className="flex-1" />
        {account.interest_bp > 0 && (
          <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700">
            <FontAwesomeIcon icon={faArrowTrendUp} className="text-green-500 text-xs" />
            <p className="text-xs text-gray-500 dark:text-gray-400">
              {(account.interest_bp / 100).toFixed(account.interest_bp % 100 ? 2 : 0)}% a{' '}
              {account.interest_period === 'month' ? 'month' : 'week'}
            </p>
          </div>
        )}
        {cdLabel && (
          <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700">
            <FontAwesomeIcon icon={faClock} className="text-gray-400 text-xs" />
            <p className="text-xs text-gray-500 dark:text-gray-400">{cdLabel} wait to take out early</p>
          </div>
        )}
      </div>

      {error && <p className="text-sm text-red-500 mb-3">{error}</p>}

      {/* Money no goal has claimed */}
      {/* Stacks on narrow: the explanation gets the full width instead of being
          squeezed into a column beside the button, and the amount and action
          drop to their own line. */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 p-3 rounded-lg bg-gray-50 dark:bg-gray-900 border border-dashed border-gray-300 dark:border-gray-600 mb-3.5">
        <div className="min-w-0 sm:flex-1">
          <p className="text-sm font-semibold text-gray-700 dark:text-gray-300">Not in a goal yet</p>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
            Interest lands here, and so does anything you moved in without picking a goal.
          </p>
        </div>
        <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
          <p className="font-mono text-base font-bold text-green-700 dark:text-green-400">{formatCents(unassigned)}</p>
          <button
            type="button"
            disabled={busy || unassigned <= 0 || goals.length === 0}
            onClick={() => setPicking({ fromAccountId: undefined })}
            className="h-11 px-4 rounded-lg bg-brand-500 hover:bg-brand-600 disabled:opacity-40 text-white text-sm font-semibold transition-colors"
          >
            Put it in a goal
          </button>
        </div>
      </div>

      {/* Money on its way out that no longer has a goal card to sit on */}
      {orphanPending.length > 0 && (
        <div className="flex flex-col gap-2.5 mb-3.5">
          {orphanPending.map((pt) => (
            <div
              key={pt.id}
              className="flex items-center gap-3 p-3 rounded-lg bg-amber-50 dark:bg-amber-900/25 border border-amber-200 dark:border-amber-900"
            >
              <FontAwesomeIcon icon={faClock} className="text-amber-700 dark:text-amber-400 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-amber-800 dark:text-amber-300">
                  {formatCents(pt.amount_cents)} heading to {pt.to_account_name}
                </p>
                <p className="text-xs text-amber-800/85 dark:text-amber-300/85 mt-0.5">
                  {pt.from_goal_name
                    ? <>You gave up on {pt.from_goal_name}, so it waits </>
                    : <>Waiting </>}
                  <span className="font-mono font-bold">{formatCountdown(pt.execute_at)}</span>.
                </p>
              </div>
              <PendingActions
                pending={pt} isParent={isParent} busy={busy}
                cancelLabel={pt.from_goal_name ? 'Change my mind' : 'Keep it saved'}
                onCancel={() => run(() => accountsApi.cancelPendingTransfer(userId, pt.id))}
                onReleaseNow={() => run(() => accountsApi.releasePendingTransferNow(userId, pt.id))}
              />
            </div>
          ))}
        </div>
      )}

      {/* The goals */}
      {goals.length === 0 ? (
        <p className="text-sm text-gray-500 dark:text-gray-400 py-3 text-center">
          Nothing being saved for yet.
        </p>
      ) : (
        <div className="flex flex-col gap-2.5">
          {goals.map((goal) => (
            <GoalRow
              key={goal.id}
              goal={goal}
              pending={pendingByGoal[goal.id]}
              cooldown={cdLabel}
              busy={busy}
              isParent={isParent}
              onAdd={(g) => openFill(g, checking?.id)}
              onRemove={(g) => {
                // Only worth asking when there is somewhere else to put it.
                const others = goals.filter((x) => x.id !== g.id && !pendingByGoal[x.id]);
                if (others.length) setMovingFrom(g);
                else setRemoving({ goal: g, dest: null });
              }}
              onEdit={(g) => setFormGoal(g)}
              onRelease={(g) => run(() => accountsApi.releaseGoal(userId, g.id))}
              onCancelPending={(pt) => run(() => accountsApi.cancelPendingTransfer(userId, pt.id))}
              onReleaseNow={(pt) => run(() => accountsApi.releasePendingTransferNow(userId, pt.id))}
            />
          ))}
        </div>
      )}

      <button
        type="button"
        onClick={() => setFormGoal('new')}
        className="mt-3.5 w-full h-11 rounded-lg border border-dashed border-gray-300 dark:border-gray-600 text-sm font-semibold text-gray-500 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors flex items-center justify-center gap-2"
      >
        <FontAwesomeIcon icon={faPlus} />
        New goal
      </button>

      {/* Add / edit a goal. Mounted only while open, and keyed by which goal:
          the form seeds its fields from props with useState, which runs once per
          mount — leave it mounted and every edit after the first opens blank. */}
      {formGoal && (
      <GoalFormModal
        key={formGoal === 'new' ? 'new' : `goal-${formGoal.id}`}
        open
        goal={formGoal === 'new' ? null : formGoal}
        cooldownLabel={cdLabel}
        onClose={() => setFormGoal(null)}
        onSave={async (data) => {
          if (formGoal === 'new') await accountsApi.createGoal(userId, data);
          else await accountsApi.updateGoal(userId, formGoal.id, data);
          setFormGoal(null);
          await refresh();
          onAccountsChanged?.();
        }}
        onAbandon={async (goal) => {
          setFormGoal(null);
          await run(() => accountsApi.deleteGoal(userId, goal.id));
        }}
      />
      )}

      {/* Which goal? */}
      <PickGoalDialog
        open={!!picking}
        goals={goals}
        pendingByGoal={pendingByGoal}
        availableCents={picking?.fromAccountId ? (checking?.balance_cents ?? 0) : unassigned}
        onClose={() => setPicking(null)}
        onPick={(goal) => {
          const from = picking.fromAccountId;
          setPicking(null);
          openFill(goal, from, true);
        }}
      />

      <MoveDestinationDialog
        open={!!movingFrom}
        goal={movingFrom}
        otherGoals={movingFrom ? goals.filter((g) => g.id !== movingFrom.id && !pendingByGoal[g.id]) : []}
        checkingName={checking?.name || 'Checking'}
        cooldown={cdLabel}
        onClose={() => setMovingFrom(null)}
        onPick={(dest) => {
          const goal = movingFrom;
          setMovingFrom(null);
          setRemoving({ goal, dest });
        }}
      />

      {removing && (
        <MoneyPopover
          open
          account={{ id: account.id, name: removing.goal.name, balance_cents: removing.goal.saved_cents }}
          goal={removing.dest || undefined}
          exchangeLabel={
            removing.dest
              ? `Into ${removing.dest.name}`
              : cdLabel ? `Out of ${removing.goal.name} — waits ${cdLabel}` : `Out of ${removing.goal.name}`
          }
          setAmountLabel={removing.dest ? 'Move it' : cdLabel ? 'Start the wait' : 'Take it out'}
          onClose={() => setRemoving(null)}
          onSetAmount={async (cents) => {
            const { goal, dest } = removing;
            setRemoving(null);
            if (cents <= 0) return;
            await run(() => (dest
              // Goal to goal never leaves the account, so it goes through fund
              // with a source goal rather than the withdraw-and-wait path.
              ? accountsApi.fundGoal(userId, dest.id, { amount_cents: cents, from_goal_id: goal.id })
              : accountsApi.withdrawFromGoal(userId, goal.id, { amount_cents: cents })));
          }}
        />
      )}

      {/* Count the money into it. Finishing returns to the list, so the kid can
          keep going until they say they are done. */}
      {filling && (
        <MoneyPopover
          open
          account={filling.source}
          goal={filling.goal}
          exchangeLabel={filling.goal.name}
          setAmountLabel="Put it in"
          onClose={() => setFilling(null)}
          onSetAmount={async (cents) => {
            const { goal, fromAccountId, viaPicker } = filling;
            setFilling(null);
            if (cents <= 0) return;
            await run(() => accountsApi.fundGoal(userId, goal.id, {
              amount_cents: cents,
              ...(fromAccountId ? { from_account_id: fromAccountId } : {}),
            }));
            if (viaPicker) setPicking({ fromAccountId });
          }}
        />
      )}
    </div>
  );
}
