import { useEffect, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faPrint, faCircleInfo, faEllipsis, faCommentDots, faWandMagicSparkles, faArrowsRotate, faLayerGroup,
} from '@fortawesome/free-solid-svg-icons';
import { printApi } from '../../api/print.api.js';
import { paginateSheets } from '../../utils/paginateSheets.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { usePageComments, CommentList, CommentBox } from './PageComments.jsx';

/** A small panel that opens under its button and closes on a click elsewhere. */
function Popover({ open, onClose, children, className = '' }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (ref.current && !ref.current.parentNode.contains(e.target)) onClose(); };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div ref={ref} className={`absolute right-0 top-full mt-1 z-40 rounded-xl shadow-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 ${className}`}>
      {children}
    </div>
  );
}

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

  const cm = usePageComments({ reportId: id, frame, ready: laidOut, onRewrite: followRewrite, enabled: canComment });
  const [info, setInfo] = useState(false);
  const [more, setMore] = useState(false);
  const notes = report?.notes || [];
  const warn = notes.length > 0 || (packBooklet && booklets.some((b) => b.sheets > TOO_THICK)) || (booklet && !several && sheets > TOO_THICK);
  // The report's own buttons: along the title on a wide screen, under "…" on a narrow one.
  const actions = [
    html && anyBooklet && { key: 'cover', icon: faLayerGroup, label: coverLast ? 'Cover prints last' : 'Cover prints first',
      title: 'Which end of the stack the cover sheet prints at. If the card comes out with the middle pages on it, switch this.',
      onClick: () => chooseCoverLast(!coverLast) },
    canComment && !rewriting && { key: 'comment', icon: faCommentDots, label: cm.on ? 'Done commenting' : 'Comment',
      title: 'Click any paragraph, drawing, photo or list item on a learning page to say what’s wrong with it', onClick: cm.toggle, active: cm.on },
    canComment && !rewriting && { key: 'all', icon: faArrowsRotate, label: 'Rewrite all',
      title: 'Write every learning page in this report again, with fresh lookups and pictures', onClick: () => cm.rewrite(true), disabled: cm.busy },
    canComment && !rewriting && cm.comments.length > 0 && { key: 'rw', icon: faWandMagicSparkles, primary: true,
      label: `Rewrite ${cm.commentedPages} with comments`, title: 'Rewrite the pages you commented on, using your comments',
      onClick: () => cm.rewrite(false), disabled: cm.busy },
  ].filter(Boolean);
  const btn = 'px-3 py-2 rounded-lg text-sm font-medium border whitespace-nowrap disabled:opacity-40';
  const look = (a) => (a.primary ? 'bg-brand-500 border-brand-500 text-white hover:bg-brand-600'
    : a.active ? 'bg-amber-500 border-amber-500 text-white'
    : 'border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700');

  return (
    <div className={`flex flex-col w-full ${className}`}>
      <div className="flex items-center gap-2 mb-2">
        {leading}
        <h1 className="flex-1 min-w-0 truncate text-lg font-bold text-gray-900 dark:text-gray-100">
          {report?.title || 'Report'}
        </h1>
        <div className="hidden md:flex items-center gap-1.5">
          {actions.map((a) => (
            <button key={a.key} type="button" onClick={a.onClick} disabled={a.disabled} title={a.title} aria-pressed={a.active} className={`${btn} ${look(a)}`}>
              <FontAwesomeIcon icon={a.icon} className="mr-1.5" />{a.label}
            </button>
          ))}
        </div>
        {html && (
          <div className="relative">
            <button type="button" onClick={() => setInfo((v) => !v)} title="How to print this" aria-expanded={info}
              className={`relative w-9 h-9 rounded-lg border border-gray-200 dark:border-gray-600 text-gray-500 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 ${info ? 'bg-gray-100 dark:bg-gray-700' : ''}`}>
              <FontAwesomeIcon icon={faCircleInfo} />
              {warn && <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-500" />}
            </button>
            <Popover open={info} onClose={() => setInfo(false)} className="w-[min(28rem,calc(100vw-2rem))] p-3 space-y-3 max-h-[70vh] overflow-y-auto">
      {html && covers && (
        <p className="text-xs text-gray-500 dark:text-gray-400">
          In the print dialog choose paper size <b>{levels && !twoUp ? paper : 'Letter'}</b>, margins <b>None</b>, and turn on <b>Background graphics</b>.
          {report?.kind === 'covers'
            ? (report?.options?.paper === 'letter'
              ? <> Each cover is a full sheet, to slip into the clear front of a binder.</>
              : twoUp   // covers made before the 7 in size
              ? <> It prints <b>landscape</b>, two covers to a sheet: cut down the middle, then slip each into the front of a half-size binder.</>
              : <> It prints <b>landscape</b>, one person to a sheet: cut down the dashed line 7 in from the left edge for the 7 × 8.5 in cover, then down the next line at 8⅛ in for the 1⅛ × 8.5 in spine insert.</>)
            : levels
            ? (twoUp
              ? <> It prints <b>landscape</b>, two copies to a sheet: print <b>two-sided</b> (flip on the short edge), then cut down the middle.</>
              : <> Print <b>two-sided</b> (flip on the long edge): the levels on the front, the awards on the back.</>)
            : null}
        </p>
      )}
      {html && !covers && (
        <p className="text-xs text-gray-500 dark:text-gray-400">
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
      {packBooklet && booklets.length > 1 && (
        <ul className="mb-3 p-3 rounded-xl border border-gray-200 dark:border-gray-700 text-xs text-gray-600 dark:text-gray-300 space-y-1">
          {booklets.map((b, i) => <li key={i}>{b.name}: {b.sheets} sheet{b.sheets === 1 ? '' : 's'}</li>)}
        </ul>
      )}
      {notes.length > 0 && (
        <ul className="mb-3 p-3 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20 text-xs text-amber-800 dark:text-amber-300 space-y-1">
          {report.notes.map((n, i) => <li key={i}>{n}</li>)}
        </ul>
      )}
            </Popover>
          </div>
        )}
        {actions.length > 0 && (
          <div className="relative md:hidden">
            <button type="button" onClick={() => setMore((v) => !v)} title="More" aria-expanded={more}
              className="w-9 h-9 rounded-lg border border-gray-200 dark:border-gray-600 text-gray-500 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700">
              <FontAwesomeIcon icon={faEllipsis} />
            </button>
            <Popover open={more} onClose={() => setMore(false)} className="w-60 py-1">
              {actions.map((a) => (
                <button key={a.key} type="button" disabled={a.disabled} onClick={() => { setMore(false); a.onClick(); }}
                  className={`w-full text-left px-3 py-2 text-sm hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-40 ${a.active ? 'text-amber-600 font-semibold' : a.primary ? 'text-brand-600 font-semibold' : 'text-gray-700 dark:text-gray-200'}`}>
                  <FontAwesomeIcon icon={a.icon} className="mr-2 w-4" />{a.label}
                </button>
              ))}
            </Popover>
          </div>
        )}
        <button
          onClick={print}
          disabled={!html}
          className="px-4 py-2 rounded-lg bg-brand-500 text-white text-sm font-semibold hover:bg-brand-600 disabled:opacity-40 whitespace-nowrap"
        >
          <FontAwesomeIcon icon={faPrint} className="mr-2" />Print
        </button>
      </div>

      {error && <p className="text-sm text-red-500 mb-2">{error}</p>}
      {rewriting && (
        <p className="mb-2 px-3 py-2 rounded-xl bg-brand-50 dark:bg-brand-900/20 text-sm text-brand-700 dark:text-brand-300">
          Rewriting learning pages{rewriting.total ? ` — ${rewriting.done} of ${rewriting.total}` : ''}… Each one is looked up again and checked, so it takes a minute or two a page. You can leave and come back.
        </p>
      )}
      {cm.on && <p className="mb-2 text-xs text-amber-700 dark:text-amber-400">Click any paragraph, drawing, photo or list item on a learning page to say what’s wrong with it.</p>}
      {canComment && !rewriting && <CommentList c={cm} />}
      <CommentBox c={cm} />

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
