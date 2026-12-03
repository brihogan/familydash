import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleCheck, faPrint, faTriangleExclamation, faXmark } from '@fortawesome/free-solid-svg-icons';
import { printApi } from '../api/print.api.js';
import ReportViewer from '../components/print/ReportViewer.jsx';
import BadgePrintModal from '../components/print/BadgePrintModal.jsx';

// Printing from anywhere in the app, without going to the Print page.
//
// A badge's print button opens BadgePrintModal. A report that is ready opens
// straight away in a print window (ReportViewer: the pages as they print, with
// how to print them). One that needs learning pages written runs on the
// server for a few minutes: it becomes a small chip in the bottom-right
// corner that follows the family round the app, shows its progress, and
// turns into "Ready to print" when done. The reports being watched are kept
// on this device, so a reload does not lose them.

const PrintJobs = createContext(null);
export const usePrintJobs = () => useContext(PrintJobs);

const KEY = 'fd.print.jobs';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } };
const store = (jobs) => { try { localStorage.setItem(KEY, JSON.stringify(jobs.map(({ id, title }) => ({ id, title })))); } catch { /* private window */ } };

export function PrintJobsProvider({ children }) {
  const [jobs, setJobs] = useState(load);          // [{ id, title, status, done, total, error }]
  const [viewing, setViewing] = useState(null);    // report id open in the print window
  const [picking, setPicking] = useState(null);    // { userId, taskSetId } for the print options window
  const jobsRef = useRef(jobs);
  jobsRef.current = jobs;
  useEffect(() => { store(jobs); }, [jobs]);

  const track = useCallback((report) => {
    setJobs((js) => (js.some((j) => j.id === report.id) ? js : [...js, { id: report.id, title: report.title, status: report.status || 'running' }]));
  }, []);
  const dismiss = useCallback((id) => setJobs((js) => js.filter((j) => j.id !== id)), []);
  const openReport = useCallback((id) => { dismiss(id); setViewing(id); }, [dismiss]);
  const openPrintModal = useCallback((args) => setPicking(args), []);
  // The chip shows the moment the print options close. A report whose
  // learning pages are all written already is ready in a moment: it is checked
  // often for its first few seconds and, once ready, opens straight to print.
  // One that takes longer stays a chip ("Ready to print") rather than popping
  // up over whatever the family has moved on to.
  const QUICK_MS = 6000;
  const openWhenQuick = useCallback(async (report) => {
    track(report);
    const until = Date.now() + QUICK_MS;
    while (Date.now() < until) {
      await new Promise((ok) => setTimeout(ok, 400));
      try {
        const r = await printApi.get(report.id);
        if (r.status === 'ready') {
          if (jobsRef.current.some((j) => j.id === report.id)) openReport(report.id);   // unless dismissed meanwhile
          return;
        }
        if (r.status === 'failed') return;
      } catch { return; }
    }
  }, [track, openReport]);

  // Follow the reports being written until each is ready or has failed.
  const watching = jobs.some((j) => j.status !== 'ready' && j.status !== 'failed');
  useEffect(() => {
    if (!jobs.length) return undefined;
    let live = true;
    const tick = async () => {
      try {
        const list = await printApi.list();
        if (!live) return;
        const byId = new Map(list.map((r) => [r.id, r]));
        setJobs((js) => js.flatMap((j) => {
          const r = byId.get(j.id);
          if (!r) return [];                         // deleted on the Print page
          return [{ ...j, title: r.title, status: r.status, done: r.progressDone, total: r.progressTotal, error: r.error }];
        }));
      } catch { /* try again next time */ }
    };
    tick();
    if (!watching) return () => { live = false; };
    const t = setInterval(tick, 2500);
    return () => { live = false; clearInterval(t); };
  }, [watching, jobs.length]);

  return (
    <PrintJobs.Provider value={{ track, openReport, openPrintModal }}>
      {children}

      {jobs.length > 0 && (
        <div className="fixed right-4 bottom-24 lg:bottom-6 z-40 flex flex-col items-end gap-2" aria-live="polite">
          {jobs.map((j) => <JobChip key={j.id} job={j} onOpen={() => openReport(j.id)} onDismiss={() => dismiss(j.id)} />)}
        </div>
      )}

      {picking && (
        <BadgePrintModal
          {...picking}
          onClose={() => setPicking(null)}
          onMade={(report) => {
            setPicking(null);
            if (report.status === 'ready') { setViewing(report.id); return; }
            openWhenQuick(report);
          }}
        />
      )}

      {viewing != null && (
        <div className="fixed inset-0 z-50 flex">
          <div className="absolute inset-0 bg-black/40" onClick={() => setViewing(null)} />
          <div className="relative z-10 m-2 sm:m-4 flex-1 min-w-0 rounded-xl bg-white dark:bg-gray-800 shadow-xl p-3 sm:p-4 flex">
            <ReportViewer
              id={viewing}
              className="h-full"
              leading={(
                <button onClick={() => setViewing(null)} aria-label="Close"
                  className="w-9 h-9 flex items-center justify-center rounded-lg border border-gray-200 dark:border-gray-600 text-gray-500 hover:bg-gray-50 dark:hover:bg-gray-700">
                  <FontAwesomeIcon icon={faXmark} />
                </button>
              )}
            />
          </div>
        </div>
      )}
    </PrintJobs.Provider>
  );
}

function JobChip({ job, onOpen, onDismiss }) {
  const ready = job.status === 'ready', failed = job.status === 'failed';
  const pct = job.total ? Math.round((100 * (job.done || 0)) / job.total) : 0;
  return (
    <div className={`w-72 max-w-[calc(100vw-2rem)] rounded-xl shadow-lg border bg-white dark:bg-gray-800 overflow-hidden ${
      ready ? 'border-green-300 dark:border-green-700' : failed ? 'border-red-300 dark:border-red-700' : 'border-gray-200 dark:border-gray-700'}`}>
      <div className="flex items-start gap-2 p-3">
        <span className={`mt-0.5 ${ready ? 'text-green-600' : failed ? 'text-red-500' : 'text-brand-500'}`}>
          {ready ? <FontAwesomeIcon icon={faCircleCheck} />
            : failed ? <FontAwesomeIcon icon={faTriangleExclamation} />
            : <span className="inline-block w-3.5 h-3.5 rounded-full border-2 border-current border-t-transparent animate-spin" />}
        </span>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-gray-900 dark:text-gray-100 truncate">{job.title || 'Report'}</p>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            {ready ? 'Ready to print'
              : failed ? (job.error || 'Could not be made.')
              : job.total ? `Writing learning pages · ${job.done || 0} of ${job.total}` : 'Getting ready…'}
          </p>
        </div>
        <button onClick={onDismiss} aria-label="Dismiss" className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 -mr-1">
          <FontAwesomeIcon icon={faXmark} />
        </button>
      </div>
      {ready ? (
        <button onClick={onOpen} className="w-full px-3 py-2 text-sm font-semibold text-white bg-green-600 hover:bg-green-700">
          <FontAwesomeIcon icon={faPrint} className="mr-2" />Open to print
        </button>
      ) : !failed && (
        <div className="h-1 bg-gray-100 dark:bg-gray-700"><div className="h-full bg-brand-500 transition-all" style={{ width: `${pct}%` }} /></div>
      )}
    </div>
  );
}
