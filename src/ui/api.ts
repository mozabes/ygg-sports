/** The data hooks every app shares: one per endpoint of the shared server. */
import { useQuery } from '@tanstack/react-query';
import { BASE } from '../web/base';
import type { DayResponse, Game, GameDetail, PostseasonResponse, StandingBase, StandingsResponse, StatusResponse, TeamGamesResponse, WeekResponse } from '../core/types';

/** `base` is the sport's folder when asking from outside it ("/nba/"). */
export async function getJson<T>(path: string, base = BASE): Promise<T> {
  const res = await fetch(`${base}api${path}`);
  if (!res.ok) throw new Error(`${res.status} ${path}`);
  return res.json() as Promise<T>;
}

/** Poll every 30 s while a game is on or about to start; otherwise every 10 minutes. */
export const liveInterval = (games: Game[] | undefined) => {
  const soon = Date.now() + 10 * 60_000;
  return games?.some((g) => g.state === 'in' || (g.state === 'pre' && Date.parse(g.start) <= soon)) ? 30_000 : 600_000;
};

/** The last answer for a path, kept for this tab, so a refresh draws at once instead of from empty. */
const kept = {
  get<T>(path: string): T | undefined {
    try {
      return (JSON.parse(sessionStorage.getItem(`api:${BASE}${path}`) ?? 'null') as T | null) ?? undefined;
    } catch {
      return undefined;
    }
  },
  set(path: string, body: unknown) {
    try {
      sessionStorage.setItem(`api:${BASE}${path}`, JSON.stringify(body));
    } catch {
      /* storage full or off: the next refresh starts from empty */
    }
  },
};

/**
 * The games of one slate: a day ({ day: 'YYYY-MM-DD' }) or a week ({ week: '14' | 'current' }).
 * Live slates refresh every 30 s. A page refresh starts from the tab's last answer and fetches a new one right away.
 */
export function useGames<G extends Game = Game>(at: { day: string }): ReturnType<typeof useQuery<DayResponse<G>>>;
export function useGames<G extends Game = Game>(at: { week: string }): ReturnType<typeof useQuery<WeekResponse<G>>>;
export function useGames<G extends Game = Game>(at: { day: string } | { week: string }) {
  const day = 'day' in at;
  const path = day ? `/games?day=${at.day}` : `/weeks/${at.week}`;
  return useQuery<DayResponse<G> | WeekResponse<G>>({
    queryKey: day ? ['games', at.day] : ['week', at.week],
    queryFn: async () => {
      const body = await getJson<DayResponse<G> | WeekResponse<G>>(path);
      kept.set(path, body);
      return body;
    },
    initialData: () => kept.get<DayResponse<G> | WeekResponse<G>>(path),
    initialDataUpdatedAt: 0,
    refetchInterval: (q) => liveInterval(q.state.data?.games),
  });
}

export const useGame = <G extends Game = Game>(id: string) =>
  useQuery({
    queryKey: ['game', id],
    queryFn: () => getJson<GameDetail<G>>(`/games/${encodeURIComponent(id)}`),
    refetchInterval: (q) => liveInterval(q.state.data ? [q.state.data] : undefined),
  });

export const useStandings = <S extends StandingBase = StandingBase>() =>
  useQuery({ queryKey: ['standings'], queryFn: () => getJson<StandingsResponse<S>>('/standings') });

export const useTeamGames = <G extends Game = Game>(abbr: string) =>
  useQuery({
    queryKey: ['team', abbr],
    queryFn: () => getJson<TeamGamesResponse<G>>(`/teams/${abbr}/games`),
    refetchInterval: (q) => liveInterval(q.state.data?.games),
  });

/** A season's playoff games and standings (the current season by default). */
export const usePostseason = <G extends Game = Game, S extends StandingBase = StandingBase>(season?: number, enabled = true) =>
  useQuery({
    enabled,
    queryKey: ['postseason', season ?? 'current'],
    queryFn: () => getJson<PostseasonResponse<G, S>>(`/postseason${season ? `?season=${season}` : ''}`),
    refetchInterval: (q) => liveInterval(q.state.data?.games),
  });

/** One of the league's own endpoints, cached for five minutes. */
export const useLeagueData = <T,>(path: string) => useQuery({ queryKey: ['league', path], queryFn: () => getJson<T>(path), staleTime: 300_000 });

/** When the server last heard from ESPN; checked every minute. */
export const useStatus = () => useQuery({ queryKey: ['status'], queryFn: () => getJson<StatusResponse>('/status'), staleTime: 30_000, refetchInterval: 60_000 });
