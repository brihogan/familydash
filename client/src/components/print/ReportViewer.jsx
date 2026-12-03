import { useEffect, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPrint } from '@fortawesome/free-solid-svg-icons';
import { printApi } from '../../api/print.api.js';
import { paginateSheets } from '../../utils/paginateSheets.js';
import { useAuth } from '../../context/AuthContext.jsx';
import PageComments from './PageComments.jsx';

// Some printers (or print settings) print a job in reverse page order. A
// booklet's cover sheet has to come out first, on the card put on top of the
// paper, so the sides can be sent in reverse too; the printer turns them back
// round. Reversing every side, not just the sheets, matters: a printer that
// reverses pages prints each sheet's back first, so reversed sheets alone come
// out of the tray upside down and have to be turned over one by one. Sent fully
// reversed, the stack comes out in booklet order, ready to fold. The choice is
// remembered in this browser.
const COVER_LAST_KEY = 'fd.print.coverLast';

// Put a booklet's printed sides in order: as laid out, or every side reversed.
function orderSheets(doc, coverLast) {
  const sides = [...(doc?.querySelectorAll('.psheet, .sheet2') || [])];
  if (sides.length < 2) return;
  sides.forEach((el, i) => { if (el.dataset.idx === undefined) el.dataset.idx = String(i); });
  sides.sort((a, b) => a.dataset.idx - b.dataset.idx);
  if (coverLast) sides.reverse();
  const parent = sides[0].parentNode;
  for (const el of sides) parent.appendChild(el);
}

const PAPER_NAMES = { a5: 'A5', 'half-letter': 'Half Letter (5.5 × 8.5 in)', letter: 'Letter', a4: 'A4', 'letter-2up': 'Letter' };

/**
 * A finished report, shown exactly as it will print, with how to print it.
 * Used by the report page and by the print window opened from a badge.
 *
 * The page comes from the server as a complete document and goes into a
 * sandboxed frame: it carries its own page size and margins, which only apply
 * if it prints as its own document, and the sandbox means nothing inside it
 * can run script (learning pages include drawings written by a model).
 *
 *   id        the report
 *   leading   what goes left of the title: a Back button, or a close button
 *   className sizing of the whole (it fills its height; the preview takes what is left)
 */
export default function ReportViewer({ id, leading = null, className = '' }) {
  const frame = useRef(null);
  const [report, setReport] = useState(null);
  const [html, setHtml] = useState('');
  const [error, setError] = useState('');
  const [paged, setPaged] = useState(false);       // the sheets were laid out into numbered pages
  const [sheets, setSheets] = useState(0);         // sheets of paper in a fold-and-staple booklet
  const [booklets, setBooklets] = useState([]);    // a person's badges, each folded: [{ name, sheets }]
  const [coverLast, setCoverLast] = useState(() => localStorage.getItem(COVER_LAST_KEY) === '1');
  const [laidOut, setLaidOut] = useState(false);   // the frame's pages are in place
  const [version, setVersion] = useState(0);       // bumped to load the report again (after a rewrite)
  const [rewriting, setRewriting] = useState(null);  // { done, total } while pages are rewritten
  const { user } = useAuth();

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const r = await printApi.get(id);
        if (!live) return;
        setReport(r);
        if (r.status !== 'ready') { setError('This report is not ready yet.'); return; }
        const page = await printApi.html(id);
        if (live) { setLaidOut(false); setHtml(page); }
      } catch (e) {
        if (live) setError(e?.response?.data?.error || 'Could not load this report.');
      }
    })();
    return () => { live = false; };
  }, [id, version]);

  // While commented pages are rewritten: follow it, then show the new report.
  const followRewrite = () => {
    setRewriting({ done: 0, total: 0 });
    const tick = async () => {
      try {
        const r = await printApi.get(id);
        if (r.status === 'running') { setRewriting({ done: r.progressDone || 0, total: r.progressTotal || 0 }); setTimeout(tick, 3000); return; }
        setRewriting(null); setVersion((v) => v + 1);
      } catch { setTimeout(tick, 5000); }
    };
    setTimeout(tick, 2000);
  };
  const canComment = user?.role === 'parent' && report?.kind === 'pack' && html.includes('data-ref=');

  // The report's name is the page's title while it is open, and the frame's:
  // browsers offer it as the file name when printing to PDF.
  useEffect(() => {
    if (!report?.title) return undefined;
    const was = document.title;
    document.title = report.title;
    return () => { document.title = was; };
  }, [report?.title]);

  const print = () => {
    const w = frame.current?.contentWindow;
    if (!w) return;
    w.focus();
    w.print();
  };

  const paper = PAPER_NAMES[report?.options?.paper] || 'A5';
  const duplex = report?.kind === 'catalog';
  const twoUp = report?.options?.paper === 'letter-2up';
  // Badge sheets flow, so once the frame has laid the report out it is cut
  // into real pages here: each gets its "Page 2 of 3", and two-up sheets asked
  // for two-sided are arranged so page 2 backs page 1 after the cut. Done from
  // here because the frame itself cannot run script.
  // A person's badges with learning pages, each folded into its own booklet.
  const packBooklet = twoUp && !duplex && !!report?.options?.fold;
  const sheetsBothSides = twoUp && !duplex && !!report?.options?.duplex && !packBooklet;
  const booklet = twoUp && duplex && !!report?.options?.fold;
  const several = booklet && !!report?.options?.each;   // one booklet per Area, back to back
  const TOO_THICK = 15;                            // sheets; past this a folded stack will not lie flat or take a staple
  const levels = report?.kind === 'levels';       // levels and awards: one sheet, already in pages
  const covers = report?.kind === 'covers' || levels;  // binder covers: already in pages
  const arrange = () => {
    const fdoc = frame.current?.contentDocument;
    if (fdoc && report?.title) fdoc.title = report.title;
    if (covers) { setLaidOut(true); return; }
    if (duplex) {                                    // the catalogue is already in pages
      if (booklet) setSheets((frame.current?.contentDocument?.querySelectorAll('.sheet2').length || 0) / 2);
      setLaidOut(true);
      return;
    }
    try {
      const res = paginateSheets(frame.current?.contentDocument, { duplex: sheetsBothSides, punch: !!report?.options?.punch });
      setPaged(!!res);
      if (res?.layout === 'booklet') { setBooklets(res.booklets); setSheets(res.sides / 2); }
      setLaidOut(true);
    } catch {
      setError(`Could not lay this report out into pages. It will print without page numbers${sheetsBothSides ? ', single-sided' : ''}.`);
    }
  };

  const anyBooklet = booklet || packBooklet;
  useEffect(() => {
    if (anyBooklet && laidOut) orderSheets(frame.current?.contentDocument, coverLast);
  }, [anyBooklet, laidOut, coverLast]);
  const chooseCoverLast = (v) => { setCoverLast(v); localStorage.setItem(COVER_LAST_KEY, v ? '1' : '0'); };
  const orderNote = coverLast
    ? 'The pages go to the printer last-first, for a printer that prints in reverse order, so card on top of the paper still becomes the cover and the stack comes out ready to fold.'
    : 'The cover sheet goes to the printer first, so card on top of the paper becomes the cover.';

  return (
    <div className={`flex flex-col w-full ${className}`}>
      <div className="flex items-center gap-3 mb-3">
        {leading}
        <h1 className="flex-1 min-w-0 truncate text-lg font-bold text-gray-900 dark:text-gray-100">
          {report?.title || 'Report'}
        </h1>
        <button
          onClick={print}
          disabled={!html}
          className="px-4 py-2 rounded-lg bg-brand-500 text-white text-sm font-semibold hover:bg-brand-600 disabled:opacity-40"
        >
          <FontAwesomeIcon icon={faPrint} className="mr-2" />Print
        </button>
      </div>

      {error && <p className="text-sm text-red-500 mb-3">{error}</p>}

      {html && covers && (
        <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">
          In the print dialog choose paper size <b>{levels && !twoUp ? paper : 'Letter'}</b>, margins <b>None</b>, and turn on <b>Background graphics</b>.
          {report?.kind === 'covers'
            ? (report?.options?.paper === 'letter'
              ? <> Each cover is a full sheet, to slip into the clear front of a binder.</>
              : twoUp   // covers made before the 7 in size
              ? <> It prints <b>landscape</b>, two covers to a sheet: cut down the middle, then slip each into the front of a half-size binder.</>
              : <> It prints <b>landscape</b>, one cover to a sheet at the left: cut down the dashed line, 7 in from the left edge, for a 7 × 8.5 in cover.</>)
            : levels
            ? (twoUp
              ? <> It prints <b>landscape</b>, two copies to a sheet: print <b>two-sided</b> (flip on the short edge), then cut down the middle.</>
              : <> Print <b>two-sided</b> (flip on the long edge): the levels on the front, the awards on the back.</>)
            : null}
        </p>
      )}

      {html && !covers && (
        <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">
          In the print dialog choose paper size <b>{paper}</b>, margins <b>{duplex || paged ? 'None' : 'Default'}</b>, and turn on{' '}
          <b>Background graphics</b>{duplex && !twoUp ? <>. Print <b>two-sided</b> — the pages are laid out for binding.</> : '.'}
          {twoUp && !duplex && !sheetsBothSides && !packBooklet && <> It prints <b>landscape</b>, two pages to a sheet: cut down the middle, and the left half comes before the right.</>}
          {sheetsBothSides && <> It prints <b>landscape</b>, two pages to a sheet. Print <b>two-sided, flip on short edge</b>, cut the stack down the middle, then put the left pile on top of the right pile. Each half-sheet has one page on the front and the next on the back, and every badge starts on a new half-sheet.</>}
          {!duplex && report?.options?.punch && <> The wider margin is the binding edge: punch that side{sheetsBothSides ? ' (the left of each front)' : ' (the left)'}.</>}
          {twoUp && duplex && !booklet && <> It prints <b>landscape</b>, two pages to a sheet. Print <b>two-sided, flip on short edge</b>, cut the stack down the middle, then put the left pile on top of the right pile.</>}
          {booklet && !several && <> It prints <b>landscape</b>, two pages to a sheet{sheets ? <>, on <b>{sheets} sheet{sheets === 1 ? '' : 's'}</b> of paper</> : null}. Print <b>two-sided, flip on short edge</b>. {orderNote} Stack the sheets with the cover on the outside, fold the stack in half, and staple along the fold.</>}
          {several && <> It prints <b>landscape</b>, two pages to a sheet{sheets ? <>, on <b>{sheets} sheets</b> of paper</> : null}. Print <b>two-sided, flip on short edge</b>. The booklets come out one after another, each starting with its cover sheet: count off the sheets for each one from the list below, keep them in order with the cover on the outside, fold in half, and staple along the fold.</>}
          {packBooklet && booklets.length > 0 && <> It prints <b>landscape</b>, two pages to a sheet, on <b>{sheets} sheet{sheets === 1 ? '' : 's'}</b> of paper. Print <b>two-sided, flip on short edge</b>. {booklets.length === 1
            ? `${orderNote} Stack the sheets with the cover on the outside, fold the stack in half, and staple along the fold.`
            : 'Each badge is its own booklet, one after another, each starting with its cover sheet: count off its sheets from the list below, keep them in order with the cover on the outside, fold in half, and staple along the fold.'}
            {' '}Then trim the open edge so the booklet is <b>5¼″ wide</b> from the fold (about ¼″ off): that takes off the strip the printer leaves blank and brings the step tabs right to the edge.</>}
          {packBooklet && booklets.some((b) => b.sheets > TOO_THICK) && <span className="text-amber-700 dark:text-amber-400"> {booklets.filter((b) => b.sheets > TOO_THICK).map((b) => b.name).join(', ')} {booklets.filter((b) => b.sheets > TOO_THICK).length === 1 ? 'is' : 'are'} too thick to fold and staple. Make the report again without “Fold each badge into a booklet” to cut and stack instead.</span>}
          {booklet && !several && sheets > TOO_THICK && <span className="text-amber-700 dark:text-amber-400"> That is too thick to fold and staple as one booklet. Make one per Area, or make it again without “Fold into a booklet”.</span>}
        </p>
      )}

      {html && anyBooklet && (
        <div className="flex flex-wrap items-center gap-2 mb-3 text-xs text-gray-600 dark:text-gray-300">
          <span>Cover sheet prints</span>
          <div className="inline-flex rounded-lg border border-gray-200 dark:border-gray-600 p-0.5" role="radiogroup" aria-label="Cover sheet prints">
            {[[false, 'First'], [true, 'Last']].map(([v, name]) => (
              <button key={name} type="button" role="radio" aria-checked={coverLast === v} onClick={() => chooseCoverLast(v)}
                className={`px-2.5 py-0.5 rounded-md ${coverLast === v ? 'bg-brand-500 text-white' : 'hover:bg-gray-50 dark:hover:bg-gray-700'}`}>
                {name}
              </button>
            ))}
          </div>
          <span className="text-gray-400">If the card comes out with the middle pages on it, switch this.</span>
        </div>
      )}

      {packBooklet && booklets.length > 1 && (
        <ul className="mb-3 p-3 rounded-xl border border-gray-200 dark:border-gray-700 text-xs text-gray-600 dark:text-gray-300 space-y-1">
          {booklets.map((b, i) => <li key={i}>{b.name}: {b.sheets} sheet{b.sheets === 1 ? '' : 's'}</li>)}
        </ul>
      )}

      {rewriting ? (
        <p className="mb-3 p-3 rounded-xl bg-brand-50 dark:bg-brand-900/20 text-sm text-brand-700 dark:text-brand-300">
          Rewriting the pages you commented on{rewriting.total ? ` — ${rewriting.done} of ${rewriting.total}` : ''}… Each one is looked up again and checked, so it takes a minute or two a page. You can leave and come back.
        </p>
      ) : canComment && (
        <PageComments key={version} reportId={id} frame={frame} ready={laidOut} onRewrite={followRewrite} />
      )}

      {(report?.notes || []).length > 0 && html && (
        <ul className="mb-3 p-3 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20 text-xs text-amber-800 dark:text-amber-300 space-y-1">
          {report.notes.map((n, i) => <li key={i}>{n}</li>)}
        </ul>
      )}

      {html ? (
        <iframe
          ref={frame}
          title={report?.title || 'Report'}
          srcDoc={html}
          onLoad={arrange}
          sandbox="allow-same-origin allow-modals"
          className="flex-1 w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-100"
        />
      ) : !error && (
        <div className="flex-1 rounded-xl bg-gray-100 dark:bg-gray-800 animate-pulse" />
      )}
    </div>
  );
}
