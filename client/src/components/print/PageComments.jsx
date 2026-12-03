import { useCallback, useEffect, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faXmark } from '@fortawesome/free-solid-svg-icons';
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
 * A hook, so the viewer can put the controls in its own toolbar; it renders
 * the list (<CommentList>) and the box beside a clicked piece (<CommentBox>).
 *
 *   frame      the report's iframe (same origin; nothing in it runs script).
 *              A laid-out booklet repeats the whole badge in every page window,
 *              so each piece can appear many times; only one shows in each.
 *   ready      the frame's pages are laid out
 *   onRewrite  the report is being rewritten: the viewer reloads it when done
 */
export function usePageComments({ reportId, frame, ready, onRewrite, enabled = true }) {
  const [on, setOn] = useState(false);
  const [comments, setComments] = useState([]);
  const [draft, setDraft] = useState(null);       // { ref, part, quote, top, left }
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(() => (enabled ? printApi.comments(reportId).then(setComments).catch(() => {}) : Promise.resolve()), [reportId, enabled]);
  useEffect(() => { load(); }, [load]);

  // Mark commented pieces in the frame (every copy), numbered as in the list.
  useEffect(() => {
    const doc = frame.current?.contentDocument;
    if (!enabled || !ready || !doc?.body) return;
    if (!doc.getElementById('fd-cm-css')) {
      const st = doc.createElement('style'); st.id = 'fd-cm-css'; st.textContent = FRAME_CSS; doc.head.appendChild(st);
    }
    doc.querySelectorAll('.fd-pin').forEach((x) => x.remove());
    doc.querySelectorAll('.fd-commented').forEach((x) => x.classList.remove('fd-commented'));
    comments.forEach((c, i) => {
      doc.querySelectorAll(`.teach[data-ref="${CSS.escape(c.ref)}"] [data-part="${CSS.escape(c.part)}"]`).forEach((el) => {
        el.classList.add('fd-commented');
        const pin = doc.createElement('span'); pin.className = 'fd-pin'; pin.textContent = String(i + 1);
        el.appendChild(pin);
      });
    });
  }, [comments, ready, frame, enabled]);

  // Comment mode: clicking a piece of a learning page opens the box beside it.
  useEffect(() => {
    const f = frame.current;
    const doc = f?.contentDocument;
    if (!enabled || !ready || !doc?.body) return undefined;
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
  }, [on, ready, frame, enabled]);

  const save = async () => {
    if (!text.trim()) return;
    setBusy(true); setError('');
    try {
      await printApi.addComment(reportId, { ref: draft.ref, part: draft.part, quote: draft.quote, comment: text.trim() });
      setDraft(null); await load();
    } catch (e) { setError(e?.response?.data?.error || 'Could not save that.'); } finally { setBusy(false); }
  };
  const remove = async (c) => { await printApi.removeComment(reportId, c.id).catch(() => {}); load(); };
  // The learning pages in this report, each counted once (not once per copy).
  const pageCount = () => new Set([...(frame.current?.contentDocument?.querySelectorAll('.teach[data-ref]') || [])].map((x) => x.dataset.ref)).size;
  const commentedPages = new Set(comments.map((c) => c.ref)).size;
  const rewrite = async (all = false) => {
    if (all) {
      const n = pageCount();
      if (!window.confirm(`Rewrite the ${n} learning page${n === 1 ? '' : 's'} in this report from scratch, looking everything up again${comments.length ? ' (and using your comments)' : ''}? `
        + `That is about $${(n * 0.15).toFixed(2)} of AI use and a minute or two a page.`)) return;
    }
    setBusy(true); setError('');
    try {
      await printApi.rewrite(reportId, all);
      setOn(false); setDraft(null);
      onRewrite();
    } catch (e) { setError(e?.response?.data?.error || 'Could not start the rewrite.'); } finally { setBusy(false); }
  };

  return {
    on, toggle: () => { setOn((v) => !v); setDraft(null); }, comments, commentedPages, busy, error,
    rewrite, remove, draft, setDraft, text, setText, save,
  };
}

/** The comments so far, numbered as their markers. */
export function CommentList({ c: cm }) {
  if (!cm.comments.length && !cm.error) return null;
  return (
    <div className="mb-2">
      {cm.error && !cm.draft && <p className="text-xs text-red-500 mb-1">{cm.error}</p>}
      <ol className="space-y-1 max-h-28 overflow-y-auto">
        {cm.comments.map((c, i) => (
          <li key={c.id} className="flex items-start gap-2 text-xs text-gray-700 dark:text-gray-200">
            <span className="shrink-0 w-[18px] h-[18px] rounded-full bg-amber-500 text-white font-bold text-[11px] leading-[18px] text-center">{i + 1}</span>
            <span className="flex-1 min-w-0">
              <b>{partName(c.part)}</b>{c.quote && <span className="text-gray-400"> · “{c.quote.length > 70 ? `${c.quote.slice(0, 70)}…` : c.quote}”</span>}
              <span className="text-gray-500 dark:text-gray-400"> — {c.comment}</span>
            </span>
            <button type="button" onClick={() => cm.remove(c)} title="Remove this comment" className="text-gray-400 hover:text-red-500 px-1">
              <FontAwesomeIcon icon={faXmark} />
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** The box that opens beside a clicked piece of a page. */
export function CommentBox({ c: cm }) {
  const d = cm.draft;
  if (!d) return null;
  return (
    <div className="fixed z-50 w-80 p-3 rounded-xl shadow-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
      style={{ top: d.top, left: d.left }}>
      <p className="text-xs font-semibold text-gray-700 dark:text-gray-200">{partName(d.part)}</p>
      {d.quote && <p className="text-[11px] text-gray-400 mt-0.5 line-clamp-2">“{d.quote}”</p>}
      <textarea autoFocus value={cm.text} onChange={(e) => cm.setText(e.target.value)} rows={3} maxLength={1000}
        placeholder="What’s wrong, and what it should say or show instead"
        onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) cm.save(); if (e.key === 'Escape') cm.setDraft(null); }}
        className="mt-2 w-full rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-900 text-sm p-2 text-gray-900 dark:text-gray-100" />
      {cm.error && <p className="text-xs text-red-500 mt-1">{cm.error}</p>}
      <div className="flex justify-end gap-2 mt-2">
        <button type="button" onClick={() => cm.setDraft(null)} className="px-3 py-1 rounded-lg text-sm text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700">Cancel</button>
        <button type="button" onClick={cm.save} disabled={cm.busy || !cm.text.trim()} className="px-3 py-1 rounded-lg text-sm font-semibold bg-amber-500 text-white hover:bg-amber-600 disabled:opacity-40">Add comment</button>
      </div>
    </div>
  );
}
