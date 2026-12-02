import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faAddressCard, faBookOpen, faLayerGroup, faPrint, faTriangleExclamation, faTrashCan, faWandMagicSparkles } from '@fortawesome/free-solid-svg-icons';
import { printApi } from '../api/print.api.js';
import { OptionalPickerForTaskSet } from '../components/badges/OptionalPickerModal.jsx';
import {
  PAPER, TONE, GUIDE, GUIDE_DEFAULT_NAME, GuideFlavorField, guideEasy, STYLE, DEFAULT_PREFS, AWARDS, loadPrefs, savePrefs,
  orderItems, withGroupOrder, field, primary, label, Select, PrintItemList, PersonPill,
} from '../components/print/printShared.jsx';

const EACH_AREA = '__each__';   // "which badges": every Area, as separate booklets
const card = 'p-4 sm:p-5 rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800';

export default function PrintPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [overview, setOverview] = useState(null);
  const [reports, setReports] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');

  // catalogue
  const [area, setArea] = useState('');
  const [paper, setPaper] = useState('letter-2up');
  const [duplex, setDuplex] = useState(true);       // two-up sheets printed on both sides
  const [punch, setPunch] = useState(true);         // wider binding margin on badge sheets
  const [fold, setFold] = useState(true);           // two-up catalogue as a fold-and-staple booklet
  const [bookletPick, setBookletPick] = useState(null);   // booklet: a badge's taskSetId, or AWARDS

  // a person's pack
  const [personId, setPersonId] = useState(null);
  const [chosen, setChosen] = useState(new Set());
  const [prefs, setPrefs] = useState(DEFAULT_PREFS);
  const [estimate, setEstimate] = useState(null);
  const [picking, setPicking] = useState(null);     // the badge whose optionals are being chosen
  const pickedSomething = useRef(false);

  const say = (e, fallback) => setError(e?.response?.data?.error || fallback);

  const refreshReports = useCallback(() => printApi.list().then(setReports).catch(() => {}), []);

  useEffect(() => {
    printApi.overview().then((o) => {
      setOverview(o);
      const wanted = Number(params.get('for'));
      const first = o.members.find((m) => m.id === wanted) || o.members.find((m) => m.items.length) || o.members[0];
      if (first) setPersonId(first.id);
    }).catch((e) => say(e, 'Could not load the print page.'));
    refreshReports();
  }, [params, refreshReports]);

  const person = useMemo(() => overview?.members.find((m) => m.id === personId) || null, [overview, personId]);

  // Pick up a person's saved preferences and tick everything that is ready to
  // print: still to do, and with all its optionals chosen. A badge that is
  // short of optionals starts unticked — it can be ticked by hand to print
  // with those rows missing, and ticks itself once the optionals are chosen.
  // Keyed on who it is, not on the overview object, so refreshing the list
  // does not undo ticks made by hand.
  const personKey = person?.id ?? null;
  useEffect(() => {
    if (!person) return;
    setPrefs(loadPrefs(person.id));
    setChosen(new Set(person.items.filter((i) => !i.done && !i.unpicked).map((i) => i.taskSetId)));
    // A booklet starts on the first badge still to do, else the first badge, else the awards.
    const first = person.items.find((i) => !i.isAward && !i.done && !i.unpicked) || person.items.find((i) => !i.isAward);
    setBookletPick(first ? first.taskSetId : person.items.some((i) => i.isAward) ? AWARDS : null);
    // Sent here from a badge's page (its print button): just that one, in this
    // person's usual layout — the booklet of it, or the only sheet ticked.
    const sent = person.items.find((i) => i.taskSetId === Number(params.get('taskSet')));
    if (sent) {
      setBookletPick(sent.isAward ? AWARDS : sent.taskSetId);
      setChosen(new Set([sent.taskSetId]));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [personKey]);

  // Closing the chooser: re-read the list, and tick the badge if it is now complete.
  const closePicker = async () => {
    const was = picking;
    setPicking(null);
    if (!was || !pickedSomething.current) return;
    pickedSomething.current = false;
    try {
      const o = await printApi.overview();
      setOverview(o);
      const item = o.members.find((m) => m.id === personId)?.items.find((i) => i.taskSetId === was.taskSetId);
      if (item && !item.unpicked) setChosen((s) => new Set(s).add(was.taskSetId));
    } catch { /* the list just stays as it was */ }
  };

  const setPref = (patch) => setPrefs((p) => {
    const next = { ...p, ...patch };
    if (person) savePrefs(person.id, next);
    return next;
  });

  // Two ways to print a person's badges. A booklet (two-up Letter, folded and
  // stapled) holds one badge, or every award together. Loose sheets — cut and
  // stacked, or punched for a binder — take any mix of badges and awards.
  const asBooklet = paper === 'letter-2up' && prefs.layout !== 'sheets';
  const ordered = useMemo(() => orderItems(person?.items || [], prefs.order), [person, prefs.order]);
  const awardsBooklet = asBooklet && bookletPick === AWARDS;
  // Only awards chosen: they have no learning pages, so that box is not offered.
  const pickedItems = !asBooklet ? ordered.filter((i) => chosen.has(i.taskSetId))
    : awardsBooklet ? ordered.filter((i) => i.isAward) : ordered.filter((i) => i.taskSetId === bookletPick);
  const onlyAwards = pickedItems.length > 0 && pickedItems.every((i) => i.isAward);
  // The person's badges and awards in the order they print (dragged into it, kept with their settings).
  const reorder = (group) => (ids) => setPref({ order: withGroupOrder(ordered, group, ids) });
  const options = useMemo(() => {
    const taskSetIds = !asBooklet ? ordered.filter((i) => chosen.has(i.taskSetId)).map((i) => i.taskSetId)
      : bookletPick === AWARDS ? ordered.filter((i) => i.isAward).map((i) => i.taskSetId)
      : bookletPick != null ? [bookletPick] : [];
    // Awards have nothing to teach. In a booklet the fold is the binding, so
    // two-sided and the punch margin no longer apply.
    const includeTeaching = !!prefs.includeTeaching && !!overview?.teaching.allowed && !onlyAwards;
    return {
      paper, taskSetIds, lines: Number(prefs.lines), includeTeaching,
      stepPages: includeTeaching && !!prefs.stepPages,
      fold: asBooklet,
      duplex: paper === 'letter-2up' && (asBooklet || duplex),
      punch: asBooklet ? false : punch,
      tone: prefs.tone, guide: prefs.guide, style: prefs.style,
      guideName: prefs.guideName || GUIDE_DEFAULT_NAME[prefs.guide] || '',
      guideFlavor: prefs.guide !== 'none' ? (prefs.guideFlavor || '').trim() : '',
      guideEasy: prefs.guide !== 'none' && guideEasy(prefs, person),
    };
  }, [paper, duplex, punch, asBooklet, onlyAwards, bookletPick, ordered, chosen, prefs, overview, person]);
  const count = options.taskSetIds.length;

  // What the learning pages would need written — asked before anyone commits.
  useEffect(() => {
    setEstimate(null);
    if (!person || !options.includeTeaching || options.taskSetIds.length === 0) return undefined;
    let live = true;
    const t = setTimeout(() => {
      printApi.estimate(person.id, options).then((e) => { if (live) setEstimate(e); }).catch(() => {});
    }, 250);
    return () => { live = false; clearTimeout(t); };
  }, [person, options]);

  // While something is being written, keep its progress moving.
  const running = reports.some((r) => r.status === 'running' || r.status === 'queued');
  const wasRunning = useRef(false);
  useEffect(() => {
    if (!running) {
      if (wasRunning.current) printApi.overview().then(setOverview).catch(() => {});
      wasRunning.current = false;
      return undefined;
    }
    wasRunning.current = true;
    const t = setInterval(refreshReports, 2500);
    return () => clearInterval(t);
  }, [running, refreshReports]);

  // Every Area as its own booklet only exists for the folded layout.
  const canFold = paper === 'letter-2up' && fold;
  useEffect(() => { if (area === EACH_AREA && !canFold) setArea(''); }, [area, canFold]);

  const makeCatalog = async () => {
    setBusy('catalog'); setError('');
    try {
      const r = await printApi.create({ kind: 'catalog', options: {
        paper, fold: canFold, each: canFold && area === EACH_AREA,
        area: area && area !== EACH_AREA ? area : undefined,
      } });
      navigate(`/print/report/${r.id}`);
    } catch (e) { say(e, 'Could not make the catalogue.'); } finally { setBusy(''); }
  };

  // binder covers
  const [coverIds, setCoverIds] = useState(new Set());
  const [coverPaper, setCoverPaper] = useState('letter');
  const toggleCover = (id) => setCoverIds((c) => { const n = new Set(c); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const makeCovers = async () => {
    setBusy('covers'); setError('');
    try {
      const ordered = overview.members.filter((m) => coverIds.has(m.id)).map((m) => m.id);
      const r = await printApi.create({ kind: 'covers', userIds: ordered, options: { paper: coverPaper } });
      navigate(`/print/report/${r.id}`);
    } catch (e) { say(e, 'Could not make the covers.'); } finally { setBusy(''); }
  };

  const [levelsPaper, setLevelsPaper] = useState('letter');
  const [levelsPunch, setLevelsPunch] = useState(false);
  const makeLevels = async () => {
    setBusy('levels'); setError('');
    try {
      const r = await printApi.create({ kind: 'levels', options: { paper: levelsPaper, punch: levelsPunch } });
      navigate(`/print/report/${r.id}`);
    } catch (e) { say(e, 'Could not make the levels sheet.'); } finally { setBusy(''); }
  };

  const makePack = async () => {
    if (!person) return;
    setBusy('pack'); setError('');
    try {
      const r = await printApi.create({ kind: 'pack', userId: person.id, options });
      if (r.status === 'ready') navigate(`/print/report/${r.id}`);
      else refreshReports();
    } catch (e) { say(e, 'Could not make that report.'); } finally { setBusy(''); }
  };

  const remove = async (id) => {
    try { await printApi.remove(id); refreshReports(); } catch (e) { say(e, 'Could not delete that report.'); }
  };

  const toggle = (id) => setChosen((s) => {
    const next = new Set(s);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  if (!overview) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-6">
        <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100 mb-4">Print</h1>
        {error ? <p className="text-sm text-red-500">{error}</p> : <div className="h-40 rounded-2xl bg-gray-100 dark:bg-gray-800 animate-pulse" />}
      </div>
    );
  }

  const picked = person ? person.items.filter((i) => options.taskSetIds.includes(i.taskSetId)) : [];
  const incomplete = picked.filter((i) => i.unpicked > 0);
  const teaching = overview.teaching;

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 space-y-5">
      <div>
        <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">Print</h1>
        <p className="text-sm text-gray-500 dark:text-gray-400">A catalogue to browse, or working sheets for the badges someone has chosen.</p>
      </div>

      {error && <p className="text-sm text-red-500">{error}</p>}

      {/* ── catalogue ── */}
      <section className={card}>
        <h2 className="font-semibold text-gray-900 dark:text-gray-100 mb-1">
          <FontAwesomeIcon icon={faBookOpen} className="mr-2 text-brand-500" />Badge catalogue
        </h2>
        <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
          Six badges to a page with their descriptions, a contents page by Area of Discovery, and an A–Z index at the back.
        </p>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <span className={label}>Which badges</span>
            <select value={area} onChange={(e) => setArea(e.target.value)} className={field}>
              <option value="">Every Area — one book</option>
              {canFold && <option value={EACH_AREA}>Every Area — a booklet each ({overview.areas.length})</option>}
              {overview.areas.map((a) => (
                <option key={a.area} value={a.area}>{a.area.replace(/^Discover (the )?/, '')} only ({a.badges})</option>
              ))}
            </select>
          </div>
          <div>
            <span className={label}>Paper</span>
            <Select value={paper} onChange={setPaper} options={PAPER} />
          </div>
          {paper === 'letter-2up' && (
            <label className="flex items-center gap-2 py-2 text-sm text-gray-700 dark:text-gray-200 cursor-pointer" title="Pages are ordered so the printed stack folds in half into a booklet, stapled along the spine. Unticked, the stack is cut down the middle instead.">
              <input type="checkbox" checked={fold} onChange={(e) => setFold(e.target.checked)} className="accent-brand-500 w-4 h-4" />
              Fold into a booklet
            </label>
          )}
          <button onClick={makeCatalog} disabled={busy === 'catalog'} className={primary}>
            <FontAwesomeIcon icon={faPrint} className="mr-2" />{busy === 'catalog' ? 'Laying it out…' : 'Make the catalogue'}
          </button>
        </div>
        {paper === 'letter-2up' && fold && !area && (
          <p className="mt-3 text-xs text-amber-700 dark:text-amber-400">
            Every Area together is about 39 sheets of paper, too thick to fold and staple. Pick “a booklet each” or one Area, or untick “Fold into a booklet” to cut and stack the whole book.
          </p>
        )}
      </section>

      {/* ── binder covers ── */}
      <section className={card}>
        <h2 className="font-semibold text-gray-900 dark:text-gray-100 mb-1">
          <FontAwesomeIcon icon={faAddressCard} className="mr-2 text-brand-500" />Binder covers
        </h2>
        <p className="text-sm text-gray-500 dark:text-gray-400 mb-3">
          Each person’s avatar and name, printed large, to slip into the clear front of their binder.
        </p>
        <div className="flex flex-wrap gap-1.5 mb-3">
          {overview.members.map((m) => {
            const on = coverIds.has(m.id);
            return (
              <button key={m.id} type="button" onClick={() => toggleCover(m.id)} aria-pressed={on}
                className={`rounded-full border-2 transition-colors ${on ? 'border-brand-500 bg-brand-50 dark:bg-brand-900/30' : 'border-transparent opacity-60 hover:opacity-100'}`}>
                <PersonPill person={m} />
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <span className={label}>Paper</span>
            <Select value={coverPaper} onChange={setCoverPaper} options={{ letter: 'Letter — one cover a sheet', 'letter-2up': 'Letter, two-up (cut in half)' }} />
          </div>
          <span className="py-2 text-xs text-gray-500 dark:text-gray-400">
            <button type="button" className="underline hover:text-brand-600" onClick={() => setCoverIds(new Set(overview.members.map((m) => m.id)))}>All</button>
            {' · '}
            <button type="button" className="underline hover:text-brand-600" onClick={() => setCoverIds(new Set())}>None</button>
          </span>
          <button onClick={makeCovers} disabled={busy === 'covers' || coverIds.size === 0} className={primary}>
            <FontAwesomeIcon icon={faPrint} className="mr-2" />
            {busy === 'covers' ? 'Laying them out…' : `Print ${coverIds.size} cover${coverIds.size === 1 ? '' : 's'}`}
          </button>
        </div>
      </section>

      {/* ── levels and awards ── */}
      <section className={card}>
        <h2 className="font-semibold text-gray-900 dark:text-gray-100 mb-1">
          <FontAwesomeIcon icon={faLayerGroup} className="mr-2 text-brand-500" />Levels and awards
        </h2>
        <p className="text-sm text-gray-500 dark:text-gray-400 mb-3">
          One sheet, both sides. The front shows each level’s colour, animal and ages, and who in the family is at it. The back lists every award and what it’s for.
        </p>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <span className={label}>Paper</span>
            <Select value={levelsPaper} onChange={setLevelsPaper} options={{
              letter: 'Letter', 'letter-2up': 'Half Letter — two to a Letter sheet, cut in half',
              'half-letter': 'Half Letter paper', a4: 'A4', a5: 'A5',
            }} />
          </div>
          <label className="flex items-center gap-2 py-2 text-sm text-gray-700 dark:text-gray-200 cursor-pointer">
            <input type="checkbox" checked={levelsPunch} onChange={(e) => setLevelsPunch(e.target.checked)} className="accent-brand-500 w-4 h-4" />
            Room for a hole punch
          </label>
          <button onClick={makeLevels} disabled={busy === 'levels'} className={primary}>
            <FontAwesomeIcon icon={faPrint} className="mr-2" />
            {busy === 'levels' ? 'Laying it out…' : 'Print the levels sheet'}
          </button>
        </div>
      </section>

      {/* ── one person's badges and awards ── */}
      <section className={card}>
        <h2 className="font-semibold text-gray-900 dark:text-gray-100 mb-1">
          <FontAwesomeIcon icon={faPrint} className="mr-2 text-brand-500" />Someone’s badges and awards
        </h2>
        <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
          A sheet for each badge with its steps, a box to tick and room to write, and a page for each award.
        </p>

        {overview.members.length > 1 && (
          <div className="flex flex-wrap gap-1.5 mb-4">
            {overview.members.map((m) => (
              <button
                key={m.id}
                onClick={() => setPersonId(m.id)}
                className={`text-sm px-3 py-1.5 rounded-full border transition-colors ${
                  m.id === personId
                    ? 'bg-brand-500 text-white border-brand-500'
                    : 'border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:border-brand-400'
                }`}
              >
                {m.name}{m.items.length ? ` · ${m.items.length}` : ''}
              </button>
            ))}
          </div>
        )}

        {!person || person.items.length === 0 ? (
          <p className="text-sm text-gray-500 dark:text-gray-400">
            {person ? `${person.name} hasn’t chosen any badges or awards yet.` : 'Nobody has chosen any badges yet.'}
          </p>
        ) : (
          <>
            <div className="inline-flex rounded-lg border border-gray-200 dark:border-gray-600 p-0.5 mb-2" role="radiogroup" aria-label="How to print">
              {[['booklet', 'Booklet'], ['sheets', 'Loose sheets']].map(([k, name]) => {
                const on = k === 'booklet' ? asBooklet : !asBooklet;
                return (
                  <button key={k} type="button" role="radio" aria-checked={on}
                    onClick={() => { setPref({ layout: k }); if (k === 'booklet') setPaper('letter-2up'); }}
                    className={`text-sm px-3 py-1 rounded-md transition-colors ${on ? 'bg-brand-500 text-white' : 'text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700'}`}>
                    {name}
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">
              {asBooklet
                ? 'One badge, or all the awards together, printed to fold in half and staple. Letter paper, two pages to a side.'
                : 'Any badges and awards, as sheets to cut and stack or punch for a binder.'}
            </p>

            {[['Badges', ordered.filter((i) => !i.isAward)], ['Awards', ordered.filter((i) => i.isAward)]]
              .filter(([, list]) => list.length).map(([heading, list]) => (
              <div key={heading} className="mb-4">
                <div className="flex items-center gap-3 mb-1">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">{heading}</h3>
                  {!asBooklet && (
                    <span className="text-xs text-gray-400">
                      <button type="button" className="underline hover:text-brand-600"
                        onClick={() => setChosen((c) => new Set([...c, ...list.map((i) => i.taskSetId)]))}>All</button>
                      {' · '}
                      <button type="button" className="underline hover:text-brand-600"
                        onClick={() => setChosen((c) => new Set([...c].filter((id) => !list.some((i) => i.taskSetId === id))))}>None</button>
                    </span>
                  )}
                  {list.length > 1 && <span className="ml-auto text-[11px] text-gray-400">Drag to set the print order</span>}
                </div>
                {asBooklet && heading === 'Awards' ? (
                  <>
                    <label className="flex items-start gap-3 py-2 cursor-pointer">
                      <input type="radio" name="booklet-pick" checked={bookletPick === AWARDS} onChange={() => setBookletPick(AWARDS)} className="accent-brand-500 w-4 h-4 mt-1" />
                      <span className="block text-sm font-medium text-gray-900 dark:text-gray-100">All {list.length} award{list.length === 1 ? '' : 's'}, in one booklet</span>
                    </label>
                    <div className="pl-7"><PrintItemList items={list} onReorder={reorder(list)} /></div>
                  </>
                ) : (
                  <PrintItemList
                    items={list}
                    onReorder={reorder(list)}
                    control={(i) => (asBooklet
                      ? <input type="radio" name="booklet-pick" checked={bookletPick === i.taskSetId} onChange={() => setBookletPick(i.taskSetId)} className="accent-brand-500 w-4 h-4" />
                      : <input type="checkbox" checked={chosen.has(i.taskSetId)} onChange={() => toggle(i.taskSetId)} className="accent-brand-500 w-4 h-4" />)}
                    extra={(i) => (i.unpicked > 0 ? (
                      <button
                        type="button"
                        onClick={() => setPicking(i)}
                        title={`Choose ${person.name}’s optionals for ${i.name}`}
                        className="shrink-0 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 hover:bg-amber-200 dark:hover:bg-amber-900/70 transition-colors"
                      >
                        {i.unpicked} optional{i.unpicked === 1 ? '' : 's'} to choose
                        <span className="ml-1" aria-hidden="true">›</span>
                      </button>
                    ) : null)}
                  />
                )}
              </div>
            ))}

            {incomplete.length > 0 && (
              <div className="mb-4 p-3 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20 text-sm text-amber-800 dark:text-amber-300">
                <p className="font-semibold mb-1">
                  <FontAwesomeIcon icon={faTriangleExclamation} className="mr-2" />
                  {incomplete.length === 1 ? 'One sheet' : `${incomplete.length} sheets`} will print with rows missing
                </p>
                <p className="text-xs mb-2">
                  A sheet only shows the optionals already picked. Choose the rest first, then print:
                </p>
                <div className="flex flex-wrap gap-2">
                  {incomplete.map((i) => (
                    <button key={i.taskSetId} type="button" onClick={() => setPicking(i)} className="text-xs font-semibold underline">
                      Choose for {i.name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-end gap-3 mb-4">
              <div>
                <span className={label}>Writing lines under each step</span>
                <Select value={String(prefs.lines)} onChange={(v) => setPref({ lines: Number(v) })}
                  options={{ 0: 'None', 1: '1 line', 2: '2 lines', 3: '3 lines', 4: '4 lines' }} />
              </div>
              {!asBooklet && (
                <div>
                  <span className={label}>Paper</span>
                  <Select value={paper} onChange={setPaper} options={PAPER} />
                </div>
              )}
              {paper === 'letter-2up' && !options.fold && (
                <label className="flex items-center gap-2 py-2 text-sm text-gray-700 dark:text-gray-200 cursor-pointer" title="After cutting, each half-sheet has page 1 on the front and page 2 on the back. Every badge starts on a new half-sheet.">
                  <input type="checkbox" checked={duplex} onChange={(e) => setDuplex(e.target.checked)} className="accent-brand-500 w-4 h-4" />
                  Two-sided
                </label>
              )}
              {!options.fold && (
                <label className="flex items-center gap-2 py-2 text-sm text-gray-700 dark:text-gray-200 cursor-pointer" title="A wider margin on the binding edge, so a three-hole punch misses the tick boxes and text.">
                  <input type="checkbox" checked={punch} onChange={(e) => setPunch(e.target.checked)} className="accent-brand-500 w-4 h-4" />
                  Room for hole punch
                </label>
              )}
            </div>

            <div className={`rounded-xl border border-gray-200 dark:border-gray-700 p-3 mb-4 ${onlyAwards ? 'hidden' : ''}`}>
              <label className={`flex items-start gap-3 ${teaching.allowed ? 'cursor-pointer' : 'opacity-60'}`}>
                <input
                  type="checkbox"
                  className="accent-brand-500 w-4 h-4 mt-0.5"
                  disabled={!teaching.allowed}
                  checked={options.includeTeaching}
                  onChange={(e) => setPref({ includeTeaching: e.target.checked })}
                />
                <span>
                  <span className="block text-sm font-medium text-gray-900 dark:text-gray-100">
                    <FontAwesomeIcon icon={faWandMagicSparkles} className="mr-2 text-brand-500" />Add learning pages
                  </span>
                  <span className="block text-xs text-gray-500 dark:text-gray-400">
                    {teaching.allowed
                      ? 'Each badge opens with its steps as a contents list — tick box, page number, date and initials — then a section for each step that explains the ideas behind it and ends with a question to check what was understood. Written for the level the badge was started at. These take a few minutes the first time and are kept after that.'
                      : teaching.reason}
                  </span>
                </span>
              </label>

              {options.includeTeaching && (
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
                  <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-200 cursor-pointer" title="Each step's section begins at the top of a page, so it is easy to find and to hand out. Uses more paper.">
                    <input type="checkbox" checked={!!prefs.stepPages} onChange={(e) => setPref({ stepPages: e.target.checked })} className="accent-brand-500 w-4 h-4" />
                    Start each step on a new page
                    <span className="text-xs text-gray-400">(otherwise each follows on from the last)</span>
                  </label>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    {count === 0 ? 'Choose a badge above to see what its learning pages would need.'
                      : !estimate ? 'Working out what needs writing…'
                      : estimate.toWrite === 0
                        ? `All ${estimate.requirements} steps already have a learning page in this voice — this will be ready straight away.`
                        : <>
                            {estimate.requirements} steps: {estimate.cached} already written, <b>{estimate.toWrite} to write</b> —
                            about ${estimate.estimatedCost.toFixed(2)} of AI use and {Math.max(1, Math.round(estimate.toWrite / 6))}–{Math.max(2, Math.round(estimate.toWrite / 3))} minutes.
                            {estimate.overLimit > 0 && ` A report writes at most ${teaching.limitPerReport} at a time; generate again afterwards for the other ${estimate.overLimit}.`}
                          </>}
                  </p>
                </div>
              )}
            </div>

            <button onClick={makePack} disabled={busy === 'pack' || count === 0 || (options.includeTeaching && running)} className={primary}>
              <FontAwesomeIcon icon={options.includeTeaching ? faWandMagicSparkles : faPrint} className="mr-2" />
              {busy === 'pack' ? 'Working…'
                : options.includeTeaching ? `Generate ${person.name}’s ${asBooklet ? 'booklet' : 'report'}`
                : awardsBooklet ? 'Print the awards booklet'
                : asBooklet ? 'Print the booklet'
                : `Print ${count} sheet${count === 1 ? '' : 's'}`}
            </button>
            {options.includeTeaching && running && (
              <span className="ml-3 text-xs text-gray-500 dark:text-gray-400">One report is being written — it has to finish first.</span>
            )}
          </>
        )}
      </section>

      {/* ── reports ── */}
      {reports.length > 0 && (
        <section className={card}>
          <h2 className="font-semibold text-gray-900 dark:text-gray-100 mb-3">Reports</h2>
          <ul className="space-y-2">
            {reports.map((r) => {
              const pct = r.progressTotal ? Math.round((100 * r.progressDone) / r.progressTotal) : 0;
              return (
                <li key={r.id} className="p-3 rounded-xl border border-gray-200 dark:border-gray-700">
                  <div className="flex items-center gap-3">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">{r.title}</p>
                      <p className="text-xs text-gray-400 dark:text-gray-500">
                        {new Date(`${r.createdAt.replace(' ', 'T')}Z`).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
                        {r.options?.paper ? ` · ${PAPER[r.options.paper]}` : ''}{r.options?.fold ? ' · booklet' : r.options?.duplex ? ' · two-sided' : ''}{r.options?.punch ? ' · punch margin' : ''}
                      </p>
                    </div>
                    {r.status === 'ready' && (
                      <button onClick={() => navigate(`/print/report/${r.id}`)} className={primary}>Open</button>
                    )}
                    {r.status !== 'running' && r.status !== 'queued' && (
                      <button onClick={() => remove(r.id)} title="Delete" aria-label="Delete report"
                        className="px-2 py-2 text-gray-400 hover:text-red-500">
                        <FontAwesomeIcon icon={faTrashCan} />
                      </button>
                    )}
                  </div>
                  {(r.status === 'running' || r.status === 'queued') && (
                    <div className="mt-2">
                      <div className="h-2 rounded-full bg-gray-100 dark:bg-gray-700 overflow-hidden">
                        <div className="h-full bg-brand-500 transition-all" style={{ width: `${Math.max(4, pct)}%` }} />
                      </div>
                      <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                        {r.progressTotal
                          ? `Writing learning pages — ${r.progressDone} of ${r.progressTotal}. You can leave this page; it carries on.`
                          : 'Getting started…'}
                      </p>
                    </div>
                  )}
                  {r.status === 'failed' && <p className="mt-2 text-xs text-red-500">{r.error || 'This report could not be made.'}</p>}
                  {r.status === 'ready' && r.notes.length > 0 && (
                    <ul className="mt-2 text-xs text-amber-700 dark:text-amber-300 space-y-0.5">
                      {r.notes.map((n, i) => <li key={i}>{n}</li>)}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* The badge page's own chooser, so missing optionals can be fixed without leaving. */}
      <OptionalPickerForTaskSet
        open={!!picking}
        onClose={closePicker}
        userId={person?.id}
        taskSetId={picking?.taskSetId ?? null}
        name={picking ? `${person?.name ? person.name + ' · ' : ''}${picking.name}` : ''}
        onChanged={() => { pickedSomething.current = true; }}
      />
    </div>
  );
}
