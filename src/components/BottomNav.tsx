import type { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { useStudyAll } from '../hooks';

const icon = (d: ReactNode) => (
  <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d}
  </svg>
);

const TABS = [
  { to: '/', label: 'Decks', end: true, icon: icon(<><rect x="4" y="5" width="16" height="12" rx="2" /><path d="M7 20h10" /></>) },
  { to: '/study', label: 'Study', icon: icon(<><circle cx="12" cy="12" r="8" /><path d="m10 8.5 5 3.5-5 3.5z" /></>) },
  { to: '/words', label: 'Words', icon: icon(<><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z" /><path d="M5 17a3 3 0 0 1 3-3h11" /><path d="M9 8h6" /></>) },
  { to: '/stats', label: 'Stats', icon: icon(<path d="M5 20V10M12 20V4M19 20v-7" />) },
  { to: '/settings', label: 'Settings', icon: icon(<><circle cx="12" cy="12" r="3" /><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1" /></>) },
];

export function BottomNav() {
  const study = useStudyAll();
  const due = study?.count ?? 0;
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-navy/10 bg-white pb-[env(safe-area-inset-bottom)]" aria-label="Main">
      <ul className="mx-auto flex max-w-xl">
        {TABS.map((t) => (
          <li key={t.to} className="flex-1">
            <NavLink
              to={t.to}
              end={t.end}
              className={({ isActive }) =>
                `relative flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-medium ${isActive ? 'text-navy' : 'text-gray-500'}`
              }
            >
              {t.icon}
              {t.label}
              {t.to === '/study' && due > 0 && (
                <span data-testid="due-badge" className="absolute top-1 left-1/2 ml-2 min-w-5 rounded-full bg-gold px-1.5 text-center text-[11px] font-bold text-navy">
                  {due > 99 ? '99+' : due}
                </span>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
