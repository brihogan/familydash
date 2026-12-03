import { useCallback, useEffect, useState } from 'react';
import StepTypePill from './StepTypePill.jsx';
import Modal from '../shared/Modal.jsx';
import Avatar from '../shared/Avatar.jsx';
import { renderEarnBadgeRef } from '../../utils/earnBadgeRef.jsx';
import StepText from '../../utils/stepText.jsx';
import { taskSetsApi } from '../../api/taskSets.api.js';
import { badgesApi } from '../../api/badges.api.js';

/**
 * Optional-task picker — the full pool of optionals for a badge with toggle
 * state. Selected entries get a green outline + check + dimmed text; click
 * toggles add/remove. Steps with any completion history are locked (removing
 * would lose progress, and the server refuses) — those show a check and don't
 * toggle.
 *
 * Purely presentational: the caller owns the steps and does the adding and
 * removing, so the badge page and the Print page drive the same chooser.
 *
 * @param {{ open: boolean, onClose: () => void, name?: string,
 *   pool: Array|null, steps: Array, levelOptCount: number, busy?: boolean,
 *   error?: string, coAssignees?: Object,
 *   onAdd: (optReqId: number) => void, onRemove: (optReqId: number) => void }} props
 */
/**
 * How many optionals a badge's steps have picked: each library optional once,
 * plus each pick whose optional the library no longer has (chosen from an
 * earlier edition of the badge — a library refresh drops the link, not the pick).
 */
export function countOptionalPicks(steps) {
  const active = (steps || []).filter((s) => s.is_optional && s.is_active !== 0);
  return new Set(active.filter((s) => s.badge_opt_req_id).map((s) => s.badge_opt_req_id)).size
    + active.filter((s) => !s.badge_opt_req_id).length;
}

export default function OptionalPickerModal({
  open, onClose, name = '', pool, steps, levelOptCount,
  busy = false, error = '', coAssignees = {}, onAdd, onRemove,
}) {
  // Rows whose full description is expanded (by opt id).
  const [expandedIds, setExpandedIds] = useState(new Set());
  const toggleExpand = (id) => setExpandedIds((prev) => {
    const next = new Set(prev);
    next.has(id) ? next.delete(id) : next.add(id);
    return next;
  });

  const selectedOptReqIds = new Set(
    steps.filter((s) => s.is_optional && s.is_active !== 0).map((s) => s.badge_opt_req_id)
  );
  const selectedOptCount   = countOptionalPicks(steps);
  const optionalsRemaining = Math.max(0, levelOptCount - selectedOptCount);
  // Picks from an earlier edition of the badge: not in today's list, still theirs.
  const olderPicks = steps.filter((s) => s.is_optional && s.is_active !== 0 && !s.badge_opt_req_id);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Optional tasks — ${selectedOptCount} of ${levelOptCount} selected`}
      subtitle={pool ? `${name ? name + ' · ' : ''}${pool.length} available to choose from` : name || undefined}
      size="xl"
      stickyHeader
    >
      {!pool ? (
        <p className="text-sm text-gray-500 dark:text-gray-400">Loading…</p>
      ) : (
        <>
          {error && (
            <p className="text-sm text-red-600 dark:text-red-400 mb-3">{error}</p>
          )}
          {olderPicks.length > 0 && (
            <div className="mb-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-1">Chosen from an earlier edition</p>
              <p className="text-xs text-gray-400 dark:text-gray-500 mb-2">
                This badge has been rewritten since {olderPicks.length === 1 ? 'this was' : 'these were'} picked. {olderPicks.length === 1 ? 'It still counts' : 'They still count'}; untick one to choose from the new list instead.
              </p>
              <div className="space-y-2">
                {olderPicks.map((st) => {
                  const hasProgress = (st.completed_count || 0) > 0;
                  const inert = busy || hasProgress;
                  return (
                    <div key={st.id} role="button" tabIndex={inert ? -1 : 0} aria-disabled={inert}
                      onClick={() => { if (!inert) onRemove({ stepId: st.id }); }}
                      onKeyDown={(e) => { if (!inert && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onRemove({ stepId: st.id }); } }}
                      title={hasProgress ? 'Already started — locked.' : 'Untick to free this pick'}
                      className={`w-full text-left flex flex-wrap sm:flex-nowrap gap-x-3 gap-y-2 p-3 rounded-lg border-2 bg-green-50 dark:bg-green-900/20 border-green-400 dark:border-green-600 ${inert ? 'opacity-80 cursor-default' : 'cursor-pointer hover:bg-green-100 dark:hover:bg-green-900/30'}`}>
                      <span className="mt-0.5 shrink-0 w-5 h-5 rounded-full flex items-center justify-center text-xs bg-green-500 text-white">✓</span>
                      <span className="flex-1 min-w-0 text-sm leading-snug text-gray-500 dark:text-gray-400">{st.name}</span>
                      <div className="flex items-center w-full sm:w-auto pl-8 sm:pl-0 shrink-0 sm:self-start sm:mt-0.5 empty:hidden">
                        <StepTypePill mode={st.kind} text={st.description || st.name} />
                      </div>
                    </div>
                  );
                })}
              </div>
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 mt-4 mb-1">Today’s list</p>
            </div>
          )}
          <div className="space-y-2">
            {pool.map((opt) => {
              const isSelected   = selectedOptReqIds.has(opt.id);
              const selectedStep = steps.find((s) => s.badge_opt_req_id === opt.id && s.is_active);
              const completed    = (selectedStep?.completed_count || 0);
              const repeat       = (selectedStep?.repeat_count || 1);
              const isDone       = isSelected && completed >= repeat;
              const hasProgress  = isSelected && completed > 0;
              // Can't add more once at quota (server rejects too); also
              // can't remove a step that already has completion history.
              const cantAddMore  = !isSelected && optionalsRemaining <= 0;
              const locked       = hasProgress || cantAddMore;
              const onClick = () => {
                if (locked || busy) return;
                if (isSelected) onRemove(opt.id);
                else            onAdd(opt.id);
              };
              // Show the punchy summary; reveal the full text via a chevron.
              const optShort = opt.short_text && opt.short_text.trim();
              const hasFull  = optShort && optShort !== (opt.text || '').trim();
              const label    = optShort || opt.text;
              const expanded = expandedIds.has(opt.id);
              const inert    = busy || locked;
              return (
                <div
                  key={opt.id}
                  role="button"
                  tabIndex={inert ? -1 : 0}
                  aria-disabled={inert}
                  onClick={() => { if (!inert) onClick(); }}
                  onKeyDown={(e) => { if (!inert && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onClick(); } }}
                  className={`w-full text-left flex flex-wrap sm:flex-nowrap gap-x-3 gap-y-2 p-3 rounded-lg border-2 transition-colors ${
                    isDone
                      ? 'bg-green-50 dark:bg-green-900/20 border-green-500 dark:border-green-600 opacity-80'
                      : isSelected
                        ? `bg-green-50 dark:bg-green-900/20 border-green-400 dark:border-green-600 ${hasProgress ? 'opacity-80' : 'hover:bg-green-100 dark:hover:bg-green-900/30'}`
                        : cantAddMore
                          ? 'bg-gray-50 dark:bg-gray-800 border-gray-200 dark:border-gray-700 opacity-50 cursor-not-allowed'
                          : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 hover:border-amber-400 hover:bg-amber-50 dark:hover:bg-amber-900/20'
                  } ${inert ? 'cursor-default' : 'cursor-pointer'}`}
                  title={isDone
                    ? 'Already completed — locked.'
                    : hasProgress
                      ? 'You already have progress on this step — swap it instead of removing.'
                      : cantAddMore
                        ? `You've picked all ${levelOptCount} optionals for this level — deselect one first.`
                        : undefined}
                >
                  <span
                    className={`mt-0.5 shrink-0 w-5 h-5 rounded-full flex items-center justify-center text-xs ${
                      isSelected
                        ? 'bg-green-500 text-white'
                        : 'border-2 border-amber-400 text-amber-500'
                    }`}
                  >
                    {isSelected ? '✓' : '+'}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start gap-1">
                      <StepText
                        as="span"
                        text={label}
                        decorate={(t) => renderEarnBadgeRef(t, opt.linked_badge_id, opt.linked_badge_name)}
                        className={`text-sm leading-snug min-w-0 ${
                          isDone
                            ? 'text-gray-400 dark:text-gray-500 line-through'
                            : isSelected
                              ? 'text-gray-500 dark:text-gray-400'
                              : 'text-gray-800 dark:text-gray-100'
                        }`}
                      />
                      {/* Show-more chevron — sits immediately right of the title. */}
                      {hasFull && (
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); toggleExpand(opt.id); }}
                          aria-label={expanded ? 'Hide details' : 'Show details'}
                          title={expanded ? 'Hide details' : 'Show details'}
                          className="shrink-0 mt-0.5 w-5 h-5 flex items-center justify-center rounded text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
                        >
                          <span className={`text-[10px] inline-block transition-transform ${expanded ? 'rotate-90' : ''}`}>▶</span>
                        </button>
                      )}
                    </div>
                    {expanded && hasFull && (
                      <div className="mt-1.5 p-2 rounded-md bg-gray-50 dark:bg-gray-900/40 border border-gray-200 dark:border-gray-700">
                        <StepText text={opt.text} className="text-xs text-gray-600 dark:text-gray-400 leading-relaxed" />
                      </div>
                    )}
                  </div>
                  {/* After the title: its own line on a phone, so the title has the full width. */}
                  <div className="flex items-center gap-2 sm:gap-3 w-full sm:w-auto pl-8 sm:pl-0 shrink-0 sm:self-start sm:mt-0.5 empty:hidden">
                  <StepTypePill mode={opt.ai_mode} text={opt.text} />
                  {/* Co-assignees — other family members doing this optional who
                      haven't finished it, so the kid can choose to team up. */}
                  {coAssignees[opt.id]?.length > 0 && (
                    <div
                      className="flex items-center shrink-0 self-center"
                      title={`Also working on this: ${coAssignees[opt.id].map((u) => u.name).join(', ')}`}
                    >
                      {coAssignees[opt.id].slice(0, 3).map((u, i) => (
                        <span
                          key={u.id}
                          className={`relative rounded-full ring-2 ring-white dark:ring-gray-800 inline-flex ${i === 0 ? '' : '-ml-2'}`}
                          style={{ zIndex: 10 - i }}
                        >
                          <Avatar name={u.name} color={u.avatar_color} emoji={u.avatar_emoji} size="xs" />
                        </span>
                      ))}
                      {coAssignees[opt.id].length > 3 && (
                        <span className="ml-1 text-[10px] font-semibold text-gray-400 dark:text-gray-500">+{coAssignees[opt.id].length - 3}</span>
                      )}
                    </div>
                  )}
                  </div>
                </div>
              );
            })}
            {pool.length === 0 && (
              <p className="text-sm text-gray-500 dark:text-gray-400 text-center py-6">
                No optional tasks defined for this badge.
              </p>
            )}
          </div>
        </>
      )}
    </Modal>
  );
}

/**
 * The same chooser for a page that only knows which badge it means: loads the
 * person's steps and the badge's pool itself, and saves each pick as it is
 * made. `onChanged` fires after every successful pick or un-pick so the caller
 * can refresh whatever it was showing.
 *
 * @param {{ open: boolean, onClose: () => void, userId: number|string,
 *   taskSetId: number|string|null, name?: string, onChanged?: () => void }} props
 */
export function OptionalPickerForTaskSet({ open, onClose, userId, taskSetId, name = '', onChanged }) {
  const [taskSet, setTaskSet] = useState(null);
  const [steps, setSteps] = useState([]);
  const [pool, setPool] = useState(null);
  const [coAssignees, setCoAssignees] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open || !taskSetId) return undefined;
    let live = true;
    setTaskSet(null); setSteps([]); setPool(null); setCoAssignees({}); setError('');
    (async () => {
      try {
        const data = await taskSetsApi.getUserTaskSet(userId, taskSetId);
        if (!live) return;
        setTaskSet(data.taskSet);
        setSteps(data.steps || []);
        setCoAssignees(data.optionalCoAssignees ?? {});
        const opts = data.taskSet?.badge_id
          ? await badgesApi.getBadgeOptionals(data.taskSet.badge_id, data.taskSet.badge_level,
            (data.steps || []).filter((s) => s.is_optional && s.badge_opt_req_id).map((s) => s.badge_opt_req_id))
          : { optionals: [] };
        if (live) setPool(opts.optionals || []);
      } catch (e) {
        if (!live) return;
        setError(e?.response?.data?.error || 'Could not load the optional tasks.');
        setPool([]);
      }
    })();
    return () => { live = false; };
  }, [open, userId, taskSetId]);

  const change = useCallback(async (call, fallback) => {
    setBusy(true); setError('');
    try {
      const result = await call();
      setSteps(result.steps || []);
      onChanged?.();
    } catch (e) {
      setError(e?.response?.data?.error || fallback);
    } finally {
      setBusy(false);
    }
  }, [onChanged]);

  const levelOptCount = (taskSet?.level_opt_counts && taskSet?.badge_level)
    ? (taskSet.level_opt_counts[taskSet.badge_level] ?? 0) : 0;

  return (
    <OptionalPickerModal
      open={open}
      onClose={onClose}
      name={name}
      pool={pool}
      steps={steps}
      levelOptCount={levelOptCount}
      busy={busy}
      error={error}
      coAssignees={coAssignees}
      onAdd={(id) => change(() => badgesApi.addOptional(userId, taskSetId, id), 'Could not add optional.')}
      onRemove={(id) => change(() => badgesApi.removeOptional(userId, taskSetId, id), 'Could not remove optional.')}
    />
  );
}
