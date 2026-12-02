import Avatar from '../shared/Avatar.jsx';
import StepTypePill from '../badges/StepTypePill.jsx';

// The badge steps still to do that mean making or doing something (Action) or
// going somewhere (Visit), across the family, grouped by badge — so a parent
// can see what to set up, and where to take whom. A step two kids share is one
// line with both of them, their avatars stacked as in the badge list above.
export default function HandsOnSteps({ steps, onOpen }) {
  const sections = [
    ['visit', 'go', 'Places to go', 'Outings still to do'],
    ['action', 'make', 'Things to make and do', 'Hands-on steps still to do'],
  ].map(([kind, mode, title, sub]) => {
    const byBadge = new Map();
    for (const st of steps.filter((x) => x.kind === kind)) {
      if (!byBadge.has(st.badgeId)) byBadge.set(st.badgeId, { badgeId: st.badgeId, name: st.badgeName, imageFile: st.imageFile, emoji: st.emoji, steps: [] });
      byBadge.get(st.badgeId).steps.push(st);
    }
    const badges = [...byBadge.values()].map((b) => ({ ...b, people: new Set(b.steps.flatMap((x) => x.people.map((p) => p.id))).size }))
      .sort((a, b) => b.people - a.people || a.name.localeCompare(b.name));
    return { kind, mode, title, sub, badges, count: steps.filter((x) => x.kind === kind).length };
  }).filter((sec) => sec.count);

  return (
    <div className="mt-8 space-y-8">
      {sections.map((sec) => (
        <section key={sec.kind}>
          <div className="mb-3">
            <div className="flex items-center gap-2">
              <StepTypePill mode={sec.mode} />
              <h2 className="text-base sm:text-lg font-bold text-gray-900 dark:text-gray-100">{sec.title}</h2>
            </div>
            <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">{sec.count} step{sec.count === 1 ? '' : 's'} · {sec.sub.toLowerCase()} · tap a name to open their badge</p>
          </div>
          <div className="columns-1 md:columns-2 xl:columns-3 gap-3">
            {sec.badges.map((b) => (
              <div key={b.badgeId} className="break-inside-avoid mb-3 rounded-2xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-sm overflow-hidden">
                <div className="flex items-center gap-2.5 px-3 pt-3 pb-2">
                  {b.imageFile
                    ? <img src={`/api/uploads/badges/${b.imageFile}`} alt="" className="w-9 h-9 rounded-full object-cover shrink-0" onError={(e) => { e.target.style.display = 'none'; }} />
                    : <span className="w-9 h-9 rounded-full bg-amber-50 dark:bg-gray-700 flex items-center justify-center shrink-0">{b.emoji || '🏅'}</span>}
                  <p className="flex-1 min-w-0 text-sm font-semibold text-gray-900 dark:text-gray-100 truncate">{b.name}</p>
                </div>
                <ul className="divide-y divide-gray-100 dark:divide-gray-700/60">
                  {b.steps.map((st, i) => (
                    <li key={i} className="flex items-start gap-3 px-3 py-2">
                      <p className="flex-1 min-w-0 text-sm text-gray-700 dark:text-gray-300 leading-snug">{st.title}</p>
                      {st.people.length > 1 ? (
                        <div className="flex items-center -space-x-2 shrink-0" aria-label={st.people.map((p) => p.name).join(', ')}>
                          {st.people.map((p) => (
                            <button key={p.id} type="button" onClick={() => onOpen(p)} title={`Open ${p.name}’s ${b.name}`}
                              className="ring-2 ring-white dark:ring-gray-800 rounded-full hover:z-10 hover:scale-110 transition-transform">
                              <Avatar name={p.name} color={p.avatar_color || '#6366f1'} emoji={p.avatar_emoji} size="xs" />
                            </button>
                          ))}
                        </div>
                      ) : (
                      <div className="flex flex-wrap justify-end gap-1 shrink-0 max-w-[45%]">
                        {st.people.map((p) => (
                          <button key={p.id} type="button" onClick={() => onOpen(p)} title={`Open ${p.name}’s ${b.name}`}
                            className="inline-flex items-center gap-1 pl-0.5 pr-2 py-0.5 rounded-full bg-gray-50 dark:bg-gray-700/60 hover:bg-brand-50 dark:hover:bg-brand-900/30 text-[11px] font-medium text-gray-600 dark:text-gray-300">
                            <Avatar name={p.name} color={p.avatar_color || '#6366f1'} emoji={p.avatar_emoji} size="xs" />
                            {p.name}
                          </button>
                        ))}
                      </div>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
