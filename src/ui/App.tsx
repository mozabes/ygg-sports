import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, type ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router';
import { EmptyState } from '@mozabes/ygg-ui';
import { LeagueProvider, type UiLeague } from './league';
import { AboutPage } from './pages/About';
import { DayPage } from './pages/Day';
import { GamePage } from './pages/Game';
import { PlayoffsPage } from './pages/Playoffs';
import { SettingsPage } from './pages/Settings';
import { StandingsPage } from './pages/Standings';
import { TeamPage } from './pages/Team';
import { WeekPage } from './pages/Week';
import { SportsShell, type SportsShellProps } from './Shell';

const queries = new QueryClient({ defaultOptions: { queries: { staleTime: 20_000, retry: 1 } } });

/** Scrolls to the part of a page a link names (/settings#odds); the router alone doesn't. */
function ScrollToHash() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'center' });
  }, [pathname, hash]);
  return null;
}

export interface SportsAppProps {
  league: UiLeague<any, any, any>;
  masthead: ReactNode;
  mastheadVariant?: SportsShellProps['mastheadVariant'];
  /** Replace a shared page with the app's own layout. */
  pages?: Partial<Record<'slate' | 'game' | 'team' | 'standings' | 'settings' | 'about', ReactNode>>;
  /** The league's own pages: [{ path: '/cup', element: <Cup /> }]. */
  routes?: { path: string; element: ReactNode }[];
}

/**
 * A whole sports app: data, the league, the layout and the routes. The slate is a day (/ and
 * /day/:day) or a week (/ and /week/:slug), by the league's schedule.
 */
export function SportsApp({ league, masthead, mastheadVariant, pages = {}, routes = [] }: SportsAppProps) {
  const slate = pages.slate ?? (league.schedule === 'week' ? <WeekPage /> : <DayPage />);
  return (
    <QueryClientProvider client={queries}>
      <LeagueProvider league={league}>
        <SportsShell masthead={masthead} mastheadVariant={mastheadVariant} highlightsFrom={league.highlightsFrom}>
          <Routes>
            <Route path="/" element={slate} />
            <Route path={league.schedule === 'week' ? '/week/:slug' : '/day/:day'} element={slate} />
            <Route path="/standings" element={pages.standings ?? <StandingsPage />} />
            <Route path="/teams" element={<Navigate to="/settings" replace />} />
            <Route path="/teams/:abbr" element={pages.team ?? <TeamPage />} />
            <Route path="/games/:id" element={pages.game ?? <GamePage />} />
            <Route path="/settings" element={pages.settings ?? <SettingsPage />} />
            <Route path="/about" element={pages.about ?? <AboutPage />} />
            {league.bracket && !routes.some((r) => r.path === (league.bracket!.path ?? '/playoffs')) && (
              <Route path={league.bracket.path ?? '/playoffs'} element={<PlayoffsPage />} />
            )}
            {routes.map((r) => (
              <Route key={r.path} path={r.path} element={r.element} />
            ))}
            <Route path="*" element={<EmptyState title="Nothing here" />} />
          </Routes>
          <ScrollToHash />
        </SportsShell>
      </LeagueProvider>
    </QueryClientProvider>
  );
}
