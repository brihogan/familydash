import { useEffect, useMemo, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPrint, faWandMagicSparkles, faChevronDown, faChevronRight } from '@fortawesome/free-solid-svg-icons';
import Modal from '../shared/Modal.jsx';
import { printApi } from '../../api/print.api.js';
import {
  TONE, GUIDE, GUIDE_DEFAULT_NAME, GuideFlavorField, guideEasy, STYLE, loadPrefs, savePrefs, orderItems, withGroupOrder,
  field, primary, label, Select, PrintItemList, PersonPill,
} from './printShared.jsx';

/**
 * Print one badge from its page: who it is for, how, and generate.
 *
 * Starts on just this badge, with learning pages on. A booklet is that badge
 * alone (an award prints with the other awards, in one booklet). Loose sheets
 * can take others too: "Add other badges or awards" lists the rest, to tick
 * and drag into the order they print. The person's settings are the same ones
 * the Print page keeps for them.
 *
 *   userId, taskSetId   whose badge, and which
 *   onMade(report)      the report was created (ready, or being written)
 */
export default function BadgePrintModal({ userId, taskSetId, onClose, onMade }) {
  const [overview, setOverview] = useState(null);
  const [prefs, setPrefs] = useState(null);
  const [teach, setTeach] = useState(true);        // learning pages: on unless unticked here
  const [chosen, setChosen] = useState(() => new Set([Number(taskSetId)]));
  const [showOthers, setShowOthers] = useState(false);
  const [estimate, setEstimate] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    printApi.overview().then((o) => setOverview(o)).catch((e) => setError(e?.response?.data?.error || 'Could not load printing.'));
    setPrefs(loadPrefs(Number(userId)));
  }, [userId]);

  const person = overview?.members.find((m) => m.id === Number(userId)) || null;
  const item = person?.items.find((i) => i.taskSetId === Number(taskSetId)) || null;
  const teaching = overview?.teaching;
  const setPref = (patch) => setPrefs((p) => { const next = { ...p, ...patch }; savePrefs(Number(userId), next); return next; });

  const ordered = useMemo(() => orderItems(person?.items || [], prefs?.order), [person, prefs?.order]);
  const asBooklet = prefs?.layout !== 'sheets';
  const awardsBooklet = asBooklet && !!item?.isAward;
  // Only awards chosen: they have no learning pages, so that box is not offered.
  const picked = !item ? [] : asBooklet ? (item.isAward ? ordered.filter((i) => i.isAward) : [item]) : ordered.filter((i) => chosen.has(i.taskSetId));
  const onlyAwards = picked.length > 0 && picked.every((i) => i.isAward);
  const options = useMemo(() => {
    if (!prefs || !item) return null;
    const taskSetIds = asBooklet
      ? (item.isAward ? ordered.filter((i) => i.isAward) : [item]).map((i) => i.taskSetId)
      : ordered.filter((i) => chosen.has(i.taskSetId)).map((i) => i.taskSetId);
    const includeTeaching = teach && !!teaching?.allowed && !onlyAwards;
    return {
      paper: 'letter-2up', taskSetIds, lines: Number(prefs.lines), includeTeaching,
      stepPages: includeTeaching && !!prefs.stepPages,
      fold: asBooklet, duplex: true, punch: !asBooklet,
      tone: prefs.tone, guide: prefs.guide, style: prefs.style,
      guideName: prefs.guideName || GUIDE_DEFAULT_NAME[prefs.guide] || '',
      guideFlavor: prefs.guide !== 'none' ? (prefs.guideFlavor || '').trim() : '',
      guideEasy: prefs.guide !== 'none' && guideEasy(prefs, person),
    };
  }, [prefs, item, asBooklet, onlyAwards, ordered, chosen, teach, teaching, person]);

  // What the learning pages would need writing, before anyone commits.
  useEffect(() => {
    setEstimate(null);
    if (!options?.includeTeaching || !options.taskSetIds.length) return undefined;
    let live = true;
    const t = setTimeout(() => printApi.estimate(Number(userId), options).then((e) => { if (live) setEstimate(e); }).catch(() => {}), 250);
    return () => { live = false; clearTimeout(t); };
  }, [options, userId]);

  const generate = async () => {
    setBusy(true); setError('');
    try {
      const r = await printApi.create({ kind: 'pack', userId: Number(userId), options });
      onMade({ ...r, title: r.title || item?.name });
    } catch (e) {
      setError(e?.response?.data?.error || 'Could not make that report.');
    } finally { setBusy(false); }
  };

  const toggle = (id) => setChosen((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const listed = showOthers ? ordered : ordered.filter((i) => i.taskSetId === Number(taskSetId));

  return (
    <Modal open onClose={onClose} title="Print" subtitle={item?.name} size="lg">
      {!overview || !prefs ? (
        <p className="text-sm text-gray-500">{error || 'Loading…'}</p>
      ) : !person || !item ? (
        <p className="text-sm text-gray-500">This badge can’t be printed from here. Try the Print page.</p>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-semibold text-gray-500 dark:text-gray-400">For</span>
            <PersonPill person={person} />
          </div>

          <div>
            <div className="inline-flex rounded-lg border border-gray-200 dark:border-gray-600 p-0.5" role="radiogroup" aria-label="How to print">
              {[['booklet', 'Booklet'], ['sheets', 'Loose sheets']].map(([k, name]) => {
                const on = k === 'booklet' ? asBooklet : !asBooklet;
                return (
                  <button key={k} type="button" role="radio" aria-checked={on} onClick={() => setPref({ layout: k })}
                    className={`text-sm px-3 py-1 rounded-md transition-colors ${on ? 'bg-brand-500 text-white' : 'text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700'}`}>
                    {name}
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              {asBooklet
                ? (item.isAward ? 'All the awards together, folded in half and stapled.' : 'This badge, folded in half and stapled.')
                : 'Sheets to cut and stack, or punch for a binder.'}
            </p>
          </div>

          {!asBooklet && (
            <div>
              <PrintItemList
                items={listed}
                onReorder={(ids) => setPref({ order: withGroupOrder(ordered, listed, ids) })}
                sortable={showOthers}
                control={(i) => <input type="checkbox" checked={chosen.has(i.taskSetId)} onChange={() => toggle(i.taskSetId)} className="accent-brand-500 w-4 h-4" />}
              />
              <button type="button" onClick={() => setShowOthers((v) => !v)} className="mt-1 text-sm font-medium text-brand-600 dark:text-brand-400 hover:underline">
                <FontAwesomeIcon icon={showOthers ? faChevronDown : faChevronRight} className="mr-1.5 text-xs" />
                {showOthers ? 'Only this one' : `Add other badges or awards (${ordered.length - 1})`}
              </button>
              {showOthers && <p className="text-xs text-gray-400 mt-1">Drag them into the order they print — top first.</p>}
            </div>
          )}

          <div className="flex flex-wrap items-end gap-3">
            <div>
              <span className={label}>Writing lines under each step</span>
              <Select value={String(prefs.lines)} onChange={(v) => setPref({ lines: Number(v) })}
                options={{ 0: 'None', 1: '1 line', 2: '2 lines', 3: '3 lines', 4: '4 lines' }} />
            </div>
          </div>

          <div className={`rounded-xl border border-gray-200 dark:border-gray-700 p-3 ${onlyAwards ? 'hidden' : ''}`}>
            <label className={`flex items-start gap-3 ${teaching.allowed ? 'cursor-pointer' : 'opacity-60'}`}>
              <input type="checkbox" className="accent-brand-500 w-4 h-4 mt-0.5" disabled={!teaching.allowed}
                checked={!!options?.includeTeaching} onChange={(e) => setTeach(e.target.checked)} />
              <span>
                <span className="block text-sm font-medium text-gray-900 dark:text-gray-100">
                  <FontAwesomeIcon icon={faWandMagicSparkles} className="mr-2 text-brand-500" />Add learning pages
                </span>
                <span className="block text-xs text-gray-500 dark:text-gray-400">
                  {teaching.allowed
                    ? 'A section for each step explaining the ideas behind it, with a question to check what was understood.'
                    : teaching.reason}
                </span>
              </span>
            </label>
            {options?.includeTeaching && (
              <div className="mt-3 pl-7 space-y-3">
                <div className="flex flex-wrap gap-3">
                  <div><span className={label}>Voice</span><Select value={prefs.tone} onChange={(v) => setPref({ tone: v })} options={TONE} /></div>
                  <div><span className={label}>Look</span><Select value={prefs.style} onChange={(v) => setPref({ style: v })} options={STYLE} /></div>
                  <div><span className={label}>Guide</span><Select value={prefs.guide} onChange={(v) => setPref({ guide: v })} options={GUIDE} /></div>
                  {prefs.guide !== 'none' && (
                    <div>
                      <span className={label}>Guide’s name</span>
                      <input value={prefs.guideName} maxLength={30} placeholder={GUIDE_DEFAULT_NAME[prefs.guide]}
                        onChange={(e) => setPref({ guideName: e.target.value })} className={`${field} w-28`} />
                    </div>
                  )}
                </div>
                <GuideFlavorField prefs={prefs} setPref={setPref} person={person} />
                <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-200 cursor-pointer">
                  <input type="checkbox" checked={!!prefs.stepPages} onChange={(e) => setPref({ stepPages: e.target.checked })} className="accent-brand-500 w-4 h-4" />
                  Start each step on a new page
                </label>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  {!estimate ? 'Working out what needs writing…'
                    : estimate.toWrite === 0
                      ? `All ${estimate.requirements} steps already have a learning page in this voice — it will be ready straight away.`
                      : <>{estimate.requirements} steps: {estimate.cached} already written, <b>{estimate.toWrite} to write</b> — about ${estimate.estimatedCost.toFixed(2)} of AI use and a few minutes. You can keep using the app meanwhile.</>}
                </p>
              </div>
            )}
          </div>

          {error && <p className="text-sm text-red-500">{error}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg text-sm text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700">Cancel</button>
            <button type="button" onClick={generate} disabled={busy || !options?.taskSetIds.length} className={primary}>
              <FontAwesomeIcon icon={options?.includeTeaching ? faWandMagicSparkles : faPrint} className="mr-2" />
              {busy ? 'Working…' : options?.includeTeaching && estimate?.toWrite ? 'Generate' : 'Make it'}
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
