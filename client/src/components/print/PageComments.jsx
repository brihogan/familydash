import { useCallback, useEffect, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCommentDots, faWandMagicSparkles, faXmark } from '@fortawesome/free-solid-svg-icons';
import { printApi } from '../../api/print.api.js';

// What a part code means, for the list of comments (matches the server's partLabel).
export function partName(part) {
  let m;
  if (part === 'title') return 'Title';
  if (part === 'check') return 'Check-yourself question';
  if ((m = /^p(\d+)$/.exec(part))) return `Paragraph ${+m[1] + 1}`;
  if (/^fig\d+$/.test(part)) return 'Drawing';
  if (/^photo\d+$/.test(part)) return 'Photo';
  if ((m = /^l(\d+)i(\d+)$/.exec(part))) return `List ${+m[1] + 1}, item ${+m[2] + 1}`;
  if ((m = /^l(\d+)$/.exec(part))) return `List ${+m[1] + 1} heading`;
  if ((m = /^aside(\d+)$/.exec(part))) return `Guide’s remark ${+m[1] + 1}`;
  return part;
}

// Shown on screen only; none of it prints.
const FRAME_CSS = `
@media screen {
  body.fd-cm-on .teach[data-ref] [data-part] { cursor: pointer; }
  body.fd-cm-on .teach[data-ref] [data-part]:hover { outline: 2px solid #f59e0b; outline-offset: 2px; border-radius: 3px; }
  .fd-commented { position: relative; outline: 2px dashed #f59e0b; outline-offset: 2px; border-radius: 3px; }
  .fd-pin { position: absolute; top: -9px; right: -9px; z-index: 5; min-width: 18px; height: 18px; padding: 0 4px; box-sizing: border-box;
    border-radius: 9px; background: #f59e0b; color: #fff; font: 700 11px/18px ui-sans-serif, system-ui, sans-serif; text-align: center; }
}
@media print { .fd-pin { display: none !important; } .fd-commented { outline: none !important; } }`;

const quoteOf = (el) => {
  const from = (el.matches('figure') && el.querySelector('figcaption')) || el;
  const copy = from.cloneNode(true);
  copy.querySelectorAll('.fd-pin, .credit, svg').forEach((x) => x.remove());   // not the pin's number or a credit
  return copy.textContent.replace(/\s+/g, ' ').trim().slice(0, 300);
};

/**
 * Comments on a report's learning pages. In comment mode a parent clicks any
 * paragraph, drawing, photo or list item on a learning page and says what is
 * wrong with it; "Rewrite with my comments" rewrites those pages with the notes
 * and lays the report out again.
 *
 *   frame      the report's iframe (same origin; nothing in it runs script)
 *   ready      the frame's pages are laid out
 *   onRewrite  the report is being rewritten: the viewer reloads it when done
 */
export default function PageComments({ reportId, frame, ready, onRewrite }) {
  const [on, setOn] = useState(false);
  const [comments, setComments] = useState([]);
  const [draft, setDraft] = useState(null);       // { ref, part, quote, top, left }
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(() => printApi.comments(reportId).then(setComments).catch(() => {}), [reportId]);
  useEffect(() => { load(); }, [load]);

  // Mark commented pieces in the frame, numbered as in the list.
  useEffect(() => {
    const doc = frame.current?.contentDocument;
    if (!ready || !doc?.body) return;
    if (!doc.getElementById('fd-cm-css')) {
      const st = doc.createElement('style'); st.id = 'fd-cm-css'; st.textContent = FRAME_CSS; doc.head.appendChild(st);
    }
    doc.querySelectorAll('.fd-pin').forEach((x) => x.remove());
    doc.querySelectorAll('.fd-commented').forEach((x) => x.classList.remove('fd-commented'));
    comments.forEach((c, i) => {
      const el = doc.querySelector(`.teach[data-ref="${CSS.escape(c.ref)}"] [data-part="${CSS.escape(c.part)}"]`);
      if (!el) return;
      el.classList.add('fd-commented');
      const pin = doc.createElement('span'); pin.className = 'fd-pin'; pin.textContent = String(i + 1);
      el.appendChild(pin);
    });
  }, [comments, ready, frame]);

  // Comment mode: clicking a piece of a learning page opens the box beside it.
  useEffect(() => {
    const f = frame.current;
    const doc = f?.contentDocument;
    if (!ready || !doc?.body) return undefined;
    doc.body.classList.toggle('fd-cm-on', on);
    if (!on) return undefined;
    const click = (e) => {
      const el = e.target.closest?.('[data-part]');
      const page = el?.closest('.teach[data-ref]');
      if (!el || !page) return;
      e.preventDefault(); e.stopPropagation();
      const fr = f.getBoundingClientRect(), r = el.getBoundingClientRect();
      const top = Math.min(window.innerHeight - 230, Math.max(8, fr.top + r.bottom + 6));
      const left = Math.min(window.innerWidth - 336, Math.max(8, fr.left + r.left));
      setDraft({ ref: page.dataset.ref, part: el.dataset.part, quote: quoteOf(el), top, left });
      setText(''); setError('');
    };
    doc.addEventListener('click', click, true);
    return () => doc.removeEventListener('click', click, true);
  }, [on, ready, frame]);

  const save = async () => {
    if (!text.trim()) return;
    setBusy(true); setError('');
    try {
      await printApi.addComment(reportId, { ref: draft.ref, part: draft.part, quote: draft.quote, comment: text.trim() });
      setDraft(null); await load();
    } catch (e) { setError(e?.response?.data?.error || 'Could not save that.'); } finally { setBusy(false); }
  };
  const remove = async (c) => { await printApi.removeComment(reportId, c.id).catch(() => {}); load(); };
  const pages = new Set(comments.map((c) => c.ref)).size;
  const rewrite = async (all = false) => {
    if (all) {
      const n = frame.current?.contentDocument?.querySelectorAll('.teach[data-ref]').length || 0;
      if (!window.confirm(`Rewrite all ${n} learning page${n === 1 ? '' : 's'} in this report from scratch, looking everything up again${comments.length ? ' (and using your comments)' : ''}? `
        + `That is about $${(n * 0.15).toFixed(2)} of AI use and a minute or two a page.`)) return;
    }
    setBusy(true); setError('');
    try {
      await printApi.rewrite(reportId, all);
      setOn(false); setDraft(null);
      onRewrite();
    } catch (e) { setError(e?.response?.data?.error || 'Could not start the rewrite.'); } finally { setBusy(false); }
  };

  return (
    <div className="mb-3">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => { setOn((v) => !v); setDraft(null); }} aria-pressed={on}
          className={`px-3 py-1.5 rounded-lg text-sm font-medium border ${on
            ? 'bg-amber-500 border-amber-500 text-white'
            : 'border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700'}`}>
          <FontAwesomeIcon icon={faCommentDots} className="mr-2" />{on ? 'Done commenting' : 'Comment on learning pages'}
        </button>
        {on && <span className="text-xs text-gray-500 dark:text-gray-400">Click any paragraph, drawing, photo or list item on a learning page to say what’s wrong with it.</span>}
        <button type="button" onClick={() => rewrite(true)} disabled={busy}
          className={`ml-auto px-3 py-1.5 rounded-lg text-sm font-medium border border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-40`}
          title="Write every learning page in this report again, with fresh lookups and pictures">
          Rewrite all learning pages
        </button>
        {comments.length > 0 && (
          <button type="button" onClick={() => rewrite(false)} disabled={busy}
            className="px-3 py-1.5 rounded-lg text-sm font-semibold bg-brand-500 text-white hover:bg-brand-600 disabled:opacity-40">
            <FontAwesomeIcon icon={faWandMagicSparkles} className="mr-2" />
            Rewrite {pages} page{pages === 1 ? '' : 's'} with my comments
          </button>
        )}
      </div>
      {error && !draft && <p className="text-xs text-red-500 mt-1">{error}</p>}
      {comments.length > 0 && (
        <ol className="mt-2 space-y-1">
          {comments.map((c, i) => (
            <li key={c.id} className="flex items-start gap-2 text-xs text-gray-700 dark:text-gray-200">
              <span className="shrink-0 w-[18px] h-[18px] rounded-full bg-amber-500 text-white font-bold text-[11px] leading-[18px] text-center">{i + 1}</span>
              <span className="flex-1 min-w-0">
                <b>{partName(c.part)}</b>{c.quote && <span className="text-gray-400"> · “{c.quote.length > 70 ? `${c.quote.slice(0, 70)}…` : c.quote}”</span>}
                <span className="block">{c.comment}</span>
              </span>
              <button type="button" onClick={() => remove(c)} title="Remove this comment" className="text-gray-400 hover:text-red-500 px-1">
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </li>
          ))}
        </ol>
      )}

      {draft && (
        <div className="fixed z-50 w-80 p-3 rounded-xl shadow-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
          style={{ top: draft.top, left: draft.left }}>
          <p className="text-xs font-semibold text-gray-700 dark:text-gray-200">{partName(draft.part)}</p>
          {draft.quote && <p className="text-[11px] text-gray-400 mt-0.5 line-clamp-2">“{draft.quote}”</p>}
          <textarea autoFocus value={text} onChange={(e) => setText(e.target.value)} rows={3} maxLength={1000}
            placeholder="What’s wrong, and what it should say or show instead"
            onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) save(); if (e.key === 'Escape') setDraft(null); }}
            className="mt-2 w-full rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-900 text-sm p-2 text-gray-900 dark:text-gray-100" />
          {error && <p className="text-xs text-red-500 mt-1">{error}</p>}
          <div className="flex justify-end gap-2 mt-2">
            <button type="button" onClick={() => setDraft(null)} className="px-3 py-1 rounded-lg text-sm text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700">Cancel</button>
            <button type="button" onClick={save} disabled={busy || !text.trim()} className="px-3 py-1 rounded-lg text-sm font-semibold bg-amber-500 text-white hover:bg-amber-600 disabled:opacity-40">Add comment</button>
          </div>
        </div>
      )}
    </div>
  );
}
