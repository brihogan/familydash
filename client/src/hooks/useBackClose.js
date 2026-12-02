import { useEffect, useRef } from 'react';

/**
 * While `open`, the browser's Back closes the thing instead of leaving the page.
 *
 * A full-screen view opened on top of a page (a badge step's focus mode) is not
 * a page of its own, so Back used to skip past it and leave the page. Opening
 * it now adds a history entry that Back pops, which calls `onClose`. Closing it
 * any other way (✕, finishing the step) takes that entry back off, unless
 * something has since navigated elsewhere, so a real navigation is never undone.
 */
export default function useBackClose(open, onClose) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!open) return undefined;
    const token = `${Date.now()}-${Math.random()}`;
    window.history.pushState({ ...(window.history.state || {}), fdOverlay: token }, '');
    let popped = false;
    const onPop = () => { popped = true; closeRef.current(); };
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      if (!popped && window.history.state?.fdOverlay === token) window.history.back();
    };
  }, [open]);
}
