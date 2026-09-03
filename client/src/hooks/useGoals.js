import { useState, useEffect, useCallback, useRef } from 'react';
import { accountsApi } from '../api/accounts.api.js';

/**
 * Goals data for one kid.
 *
 * Deliberately NOT routed through the offline Dexie cache the rest of the bank
 * uses. Almost everything here is time-sensitive server state — whether a
 * cooling-off period has elapsed, whether this week's interest has been paid —
 * and a cached answer to "has the wait finished?" is a wrong answer. Goals need
 * the network; the rest of the bank page keeps working offline without them.
 */
export default function useGoals(userId) {
  const [data, setData] = useState({ account: null, goals: [], pending_transfers: [], unassigned_cents: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const mounted = useRef(true);

  // The setup half matters: StrictMode mounts, unmounts and remounts in dev, and
  // without re-arming this the cleanup's `false` sticks forever — every response
  // gets dropped and the panel says "Loading goals…" for good.
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const refresh = useCallback(async () => {
    if (!userId) return;
    try {
      const res = await accountsApi.getGoals(userId);
      if (mounted.current) { setData(res); setError(''); }
    } catch (err) {
      if (mounted.current) setError(err.response?.data?.error || 'Could not load goals.');
    } finally {
      if (mounted.current) setLoading(false);
    }
  }, [userId]);

  useEffect(() => { setLoading(true); refresh(); }, [refresh]);

  // Re-render once a second so countdowns tick, and re-fetch the moment one of
  // them runs out — that is when the server will have landed the money.
  const [, setTick] = useState(0);
  const pendingRef = useRef(data.pending_transfers);
  pendingRef.current = data.pending_transfers;

  useEffect(() => {
    if (!data.pending_transfers.length) return undefined;
    const timer = setInterval(() => {
      setTick((t) => t + 1);
      const anyDue = pendingRef.current.some((pt) => msUntil(pt.execute_at) <= 0);
      if (anyDue) refresh();
    }, 1000);
    return () => clearInterval(timer);
  }, [data.pending_transfers, refresh]);

  return { ...data, loading, error, refresh, setError };
}

/**
 * Milliseconds until a server timestamp. The server writes UTC via SQLite's
 * datetime('now'), which has no zone suffix — appending 'Z' is what stops the
 * browser reading it as local time and showing a countdown hours out.
 */
export function msUntil(sqlDatetime) {
  if (!sqlDatetime) return 0;
  return new Date(`${sqlDatetime.replace(' ', 'T')}Z`).getTime() - Date.now();
}

/** "1d 14h", "3h 12m", "4m", "any second now" — sized to what is left. */
export function formatCountdown(sqlDatetime) {
  const ms = msUntil(sqlDatetime);
  if (ms <= 0) return 'any second now';
  const mins = Math.floor(ms / 60000);
  const days = Math.floor(mins / 1440);
  const hours = Math.floor((mins % 1440) / 60);
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins % 60}m`;
  if (mins > 0) return `${mins}m`;
  return `${Math.max(1, Math.floor(ms / 1000))}s`;
}

/** YYYY-MM-DD (local) for a date N weeks from today. */
export function isoWeeksFromNow(weeks) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + Math.round(weeks) * 7);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** "Nov 26" — or "Nov 26, 2027" once it crosses into another year. */
export function formatGoalDate(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  const opts = { month: 'short', day: 'numeric' };
  if (y !== new Date().getFullYear()) opts.year = 'numeric';
  return date.toLocaleDateString(undefined, opts);
}

/** Weeks between now and a YYYY-MM-DD target, floored at zero. */
export function weeksUntil(dateStr) {
  if (!dateStr) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  const target = new Date(y, m - 1, d);
  target.setHours(23, 59, 59, 999);
  const ms = target.getTime() - Date.now();
  if (ms <= 0) return 0;
  return Math.max(1, Math.round(ms / (7 * 86400 * 1000)));
}
