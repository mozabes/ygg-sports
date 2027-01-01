import { EmptyState, Grid, Heading, Link, LinkProvider, PageHeader, Section, Stack, Text, type LinkComponentProps } from '@mozabes/ygg-ui';
import { useQueries } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useParams } from 'react-router';
import { addDays, easternDay, isDay } from '../../src/core/days';
import type { DayResponse, Game } from '../../src/core/types';
import { isLive } from '../../src/core/upcoming';
import { getJson, liveInterval } from '../../src/ui/api';
import { GameCard } from '../../src/ui/components';
import { DayNav } from '../../src/ui/DayNav';
import { dayTitle, formatLongDay, formatShortDay, formatWeekday, zoneName } from '../../src/ui/format';
import { LeagueProvider } from '../../src/ui/league';
import { LEAGUES, type League } from './leagues';

const DAYS = { today: 'Today', yesterday: 'Yesterday', tomorrow: 'Tomorrow' };

interface Slate extends League {
  games: Game[];
  nextDay: string | null;
  failed: boolean;
}

/** One sport's pieces, set up as in its own app: its logos, rules and settings, and links into its folder. */
function InLeague({ league, base, children }: League & { children: ReactNode }) {
  const InFolder = ({ href, download: _, ...rest }: LinkComponentProps) => <a href={`${base}${href.slice(1)}`} {...rest} />;
  return (
    <LinkProvider component={InFolder}>
      <LeagueProvider league={league} base={base}>{children}</LeagueProvider>
    </LinkProvider>
  );
}

/** Live first, then what's still to play, then finals. */
const ORDER = { in: 0, pre: 1, post: 2 };
const inOrder = (a: Game, b: Game) => ORDER[a.state] - ORDER[b.state] || a.start.localeCompare(b.start);

/** Every sport's games on one day. */
function useSlates(day: string, today: string): { slates: Slate[]; pending: boolean } {
  const ask = (base: string, d: string) => ({
    queryKey: ['games', base, d],
    queryFn: () => getJson<DayResponse>(`/games?day=${d}`, base),
    refetchInterval: (q: { state: { data?: DayResponse } }) => liveInterval(q.state.data?.games),
  });
  const main = useQueries({ queries: LEAGUES.map((l) => ask(l.base, day)) });
  // Late games run past midnight: on today, last night's still going are here too.
  const late = useQueries({ queries: day === today ? LEAGUES.map((l) => ask(l.base, addDays(day, -1))) : [] });
  return {
    pending: main.some((q) => q.isPending),
    slates: LEAGUES.map((l, i) => ({
      ...l,
      games: [...(late[i]?.data?.games.filter((g) => isLive(g)) ?? []), ...(main[i]!.data?.games ?? [])].sort(inOrder),
      nextDay: main[i]!.data?.nextDay ?? null,
      failed: main[i]!.isError && !main[i]!.data,
    })),
  };
}

const plural = (n: number) => `${n} game${n === 1 ? '' : 's'}`;

/** ygg-sports' front page: one day of every sport, your teams first. */
export function Home() {
  const params = useParams();
  const today = easternDay();
  const day = params.day && isDay(params.day) ? params.day : today;
  const { slates, pending } = useSlates(day, today);
  // The list of leagues never changes, so neither does the order of these hooks.
  const teams = LEAGUES.map((l) => l.league.prefs.usePrefs().teams);
  const isMine = (i: number, g: Game) => teams[i]!.includes(g.home) || teams[i]!.includes(g.away);

  const mine = slates.flatMap((s, i) => s.games.filter((g) => isMine(i, g)).map((game) => ({ s, i, game }))).sort((a, b) => inOrder(a.game, b.game));
  const on = slates.map((s, i) => ({ s, i, rest: s.games.filter((g) => !isMine(i, g)) })).filter(({ rest }) => rest.length > 0);
  const off = slates.filter((s) => s.games.length === 0);
  const total = slates.reduce((n, s) => n + s.games.length, 0);

  return (
    <Stack gap="3xLarge">
      <PageHeader
        title={dayTitle(day, DAYS)}
        size="4xLarge"
        subtitle={pending ? 'Loading…' : `${plural(total)}${mine.length > 0 ? ` · ${mine.length} with your teams` : ''} · times in ${zoneName()}`}
        actions={<DayNav day={day} today={today} label={(d) => `${formatWeekday(d)} ${formatShortDay(d)}`} />}
      />

      {/* Held until every sport is in, so nothing on screen gets pushed down. */}
      {!pending && (
        <>
          {mine.length > 0 && (
            <Section title="Your teams" size="large">
              <Grid minColumnWidth="20rem" gap="large">
                {mine.map(({ s, i, game }) => (
                  <InLeague key={`${s.base}${game.id}`} {...s}>
                    <GameCard game={game} mine={teams[i]!} big label={s.sport.name} />
                  </InLeague>
                ))}
              </Grid>
            </Section>
          )}

          {on.map(({ s, i, rest }) => (
            <Stack key={s.base} as="section" gap="large" aria-label={s.sport.name}>
              <SportHeading slate={s} />
              <InLeague {...s}>
                <Grid minColumnWidth="20rem" gap="large">
                  {rest.map((g) => <GameCard key={g.id} game={g} mine={teams[i]!} />)}
                </Grid>
              </InLeague>
            </Stack>
          ))}

          {off.length > 0 && (
            <Stack as="section" gap="xLarge" aria-label="No games">
              {off.map((s) => (
                <Stack key={s.base} gap="small">
                  <SportHeading slate={s} />
                  {s.failed ? (
                    <Text tone="muted">Couldn’t load the games.</Text>
                  ) : s.nextDay ? (
                    <Text tone="muted">Next games: <Link href={s.nextDay === today ? '/' : `/day/${s.nextDay}`}>{formatLongDay(s.nextDay)}</Link></Text>
                  ) : (
                    <Text tone="muted">No games scheduled yet.</Text>
                  )}
                </Stack>
              ))}
            </Stack>
          )}

          {total > 0 && teams.every((t) => t.length === 0) && (
            <Text tone="muted">Want your teams on top? Open a sport and follow them in its Settings.</Text>
          )}
          {slates.every((s) => s.failed) && <EmptyState title="Couldn’t load games" description="The server isn’t answering. This page keeps trying." />}
        </>
      )}
    </Stack>
  );
}

/** A sport's icon and name, which open its app. */
function SportHeading({ slate: { base, sport } }: { slate: Slate }) {
  return (
    <Heading level={2} size="xLarge">
      <a href={base} className="plain sport-heading">
        <img src={`${base}favicon.svg`} alt="" width={32} height={32} />
        {sport.name}
      </a>
    </Heading>
  );
}
