import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCartShopping, faCheck, faArrowUpRightFromSquare } from '@fortawesome/free-solid-svg-icons';
import Avatar from '../components/shared/Avatar.jsx';
import { badgeOrdersApi } from '../api/badgeOrders.api.js';
import { BADGE_LEVELS } from '../constants/badgeLevels.js';
import { formatDate } from '../utils/formatDate.js';

/**
 * Badges to order: every badge and award a kid has earned whose pin has not
 * been ordered from Curiosity Untamed yet, by kid. Tick one (or a kid's whole
 * list) once it's ordered and it leaves the list; "Undo" puts it back.
 */
export default function BadgeOrdersPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [undo, setUndo] = useState(null);          // { items, label } just marked ordered

  const load = useCallback(() => badgeOrdersApi.list().then(setData)
    .catch((e) => setError(e?.response?.data?.error || 'Could not load the badges to order.')), []);
  useEffect(() => { load(); }, [load]);

  const mark = async (items, label) => {
    setBusy(true); setError('');
    try {
      await badgeOrdersApi.mark(items, true);
      setUndo({ items, label });
      await load();
    } catch (e) { setError(e?.response?.data?.error || 'Could not mark that ordered.'); } finally { setBusy(false); }
  };
  const undoLast = async () => {
    if (!undo) return;
    setBusy(true);
    try { await badgeOrdersApi.mark(undo.items, false); setUndo(null); await load(); } finally { setBusy(false); }
  };

  const total = data ? data.kids.reduce((n, k) => n + k.badges.length, 0) : 0;

  return (
    <div>
      <div className="flex items-center gap-3 mb-5">
        <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center text-xl sm:text-2xl shrink-0 bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-400">
          <FontAwesomeIcon icon={faCartShopping} />
        </div>
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-gray-100">
            Badges to order
            {data && <span className="ml-1 text-gray-400 dark:text-gray-500 font-medium">· {total}</span>}
          </h1>
          <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400">Earned, and not ordered from Curiosity Untamed yet</p>
        </div>
      </div>

      {error && <p className="mb-4 text-sm text-red-600 dark:text-red-400">{error}</p>}
      {undo && (
        <div className="mb-4 flex items-center gap-3 px-3 py-2 rounded-lg bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 text-sm text-green-800 dark:text-green-300">
          <FontAwesomeIcon icon={faCheck} />
          <span className="flex-1 min-w-0 truncate">Marked ordered: {undo.label}</span>
          <button type="button" onClick={undoLast} disabled={busy} className="font-semibold underline">Undo</button>
        </div>
      )}

      {!data ? (
        !error && <p className="text-sm text-gray-500">Loading…</p>
      ) : total === 0 ? (
        <div className="text-center py-12 text-gray-500 dark:text-gray-400">
          <p className="text-3xl mb-2">🎉</p>
          <p className="text-sm">Nothing to order — every earned badge has been ordered.</p>
          {data.ordered > 0 && <p className="text-xs mt-1 text-gray-400">{data.ordered} ordered so far.</p>}
        </div>
      ) : (
        <div className="space-y-6">
          {data.kids.map((k) => (
            <section key={k.id}>
              <div className="flex items-center gap-2 mb-2">
                <Avatar name={k.name} color={k.avatar_color || '#6366f1'} emoji={k.avatar_emoji} size="sm" />
                <h2 className="flex-1 min-w-0 font-semibold text-gray-900 dark:text-gray-100">
                  {k.name} <span className="text-gray-400 font-normal">· {k.badges.length}</span>
                </h2>
                {k.badges.length > 1 && (
                  <button type="button" disabled={busy}
                    onClick={() => mark(k.badges.map((b) => ({ userId: k.id, taskSetId: b.taskSetId })), `all ${k.badges.length} of ${k.name}’s`)}
                    className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-40">
                    Mark all ordered
                  </button>
                )}
              </div>
              <ul className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 divide-y divide-gray-100 dark:divide-gray-700/60">
                {k.badges.map((b) => {
                  const lv = BADGE_LEVELS[b.level];
                  return (
                    <li key={b.taskSetId} className="flex items-center gap-3 px-3 py-2.5">
                      <button type="button" disabled={busy} title="Mark ordered"
                        onClick={() => mark([{ userId: k.id, taskSetId: b.taskSetId }], `${k.name}’s ${b.name}`)}
                        className="w-6 h-6 shrink-0 rounded-md border-2 border-gray-300 dark:border-gray-600 hover:border-green-500 hover:bg-green-50 dark:hover:bg-green-900/30 disabled:opacity-40" />
                      {b.imageFile
                        ? <img src={`/api/uploads/badges/${b.imageFile}`} alt="" className="w-10 h-10 rounded-full object-cover shrink-0" onError={(e) => { e.target.style.visibility = 'hidden'; }} />
                        : <span className="w-10 h-10 rounded-full bg-amber-50 dark:bg-gray-700 flex items-center justify-center shrink-0">{b.emoji || '🏅'}</span>}
                      <div className="flex-1 min-w-0">
                        <Link to={`/tasks/${k.id}/${b.taskSetId}`} className="text-sm font-medium text-gray-900 dark:text-gray-100 hover:underline">
                          {b.name}{b.isAward && <span className="ml-1.5 text-[10px] font-semibold text-amber-600 dark:text-amber-400 uppercase">Award</span>}
                        </Link>
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          {lv ? lv.label : ''}{b.earnedAt ? `${lv ? ' · ' : ''}earned ${formatDate(b.earnedAt.slice(0, 10))}` : ''}
                        </p>
                      </div>
                      {b.shopUrl && (
                        <a href={b.shopUrl} target="_blank" rel="noreferrer"
                          title={b.shopExact ? 'Its page in the Curiosity Untamed shop' : 'Search the Curiosity Untamed shop for it'}
                          className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-brand-50 dark:bg-brand-900/30 text-brand-700 dark:text-brand-300 hover:bg-brand-100 dark:hover:bg-brand-900/50 whitespace-nowrap">
                          {b.shopExact ? 'Order' : 'Find in shop'} <FontAwesomeIcon icon={faArrowUpRightFromSquare} className="text-[10px]" />
                        </a>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
