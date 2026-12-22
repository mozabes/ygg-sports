import { EmptyState, Heading, Link, PageHeader, Section, Stack, Text } from '@mozabes/ygg-ui';
import { useParams } from 'react-router';
import { addDays, easternDay, isDay } from '../../core/days';
import type { Game } from '../../core/types';
import { useGames } from '../api';
import { GameGrid } from '../components';
import { DayNav } from '../DayNav';
import { dayTitle, formatLongDay, formatShortDay, formatWeekday, formatWeekdayLong, zoneName } from '../format';
import { useLeague } from '../league';

/** The day before or after, under the main day. */
function Neighbor({ day, title, games }: { day: string; title: string; games: Game[] }) {
  return (
    <Stack as="section" gap="large">
      <Stack direction="row" justify="between" align="baseline" gap="medium">
        <Heading level={2} size="xLarge">{title}</Heading>
        <Link href={day === easternDay() ? '/' : `/day/${day}`} variant="muted">
          <Text as="span" size="small" tone="inherit">{formatWeekday(day)} {formatShortDay(day)} →</Text>
        </Link>
      </Stack>
      {games.length > 0 ? <GameGrid games={games} /> : <Text tone="muted">No games.</Text>}
    </Stack>
  );
}

/** One day's games: your teams' big, the rest as cards, and the days either side. */
export function DayPage() {
  const league = useLeague();
  const params = useParams();
  const today = easternDay();
  const day = params.day && isDay(params.day) ? params.day : today;
  const prev = addDays(day, -1);
  const next = addDays(day, 1);
  const main = useGames({ day });
  const before = useGames({ day: prev });
  const after = useGames({ day: next });
  const prefs = league.prefs.usePrefs();

  const games = main.data?.games ?? [];
  const mine = games.filter((g) => prefs.teams.includes(g.home) || prefs.teams.includes(g.away));
  const rest = games.filter((g) => !mine.includes(g));
  const isToday = day === today;
  const quiet = !main.isPending && games.length === 0;
  const allQuiet = quiet && before.data?.games.length === 0 && after.data?.games.length === 0;
  const summary = main.isPending
    ? 'Loading…'
    : `${quiet ? 'Off night' : `${games.length} game${games.length === 1 ? '' : 's'}`}${mine.length > 0 ? ` · ${mine.length} with your teams` : ''} · times in ${zoneName()}`;
  const always = league.neighbors === 'always';
  const nextDay = main.data?.nextDay;
  const lastDay = main.data?.lastDay;

  return (
    <Stack gap="3xLarge">
      <PageHeader
        title={<Text as="span" size="inherit" tone={quiet ? 'accent' : 'inherit'}>{quiet ? `No games ${isToday ? league.days.today.toLowerCase() : formatLongDay(day)}` : dayTitle(day, league.days)}</Text>}
        size="4xLarge"
        subtitle={quiet && isToday ? undefined : summary}
        actions={<DayNav day={day} today={today} label={(d) => `${formatWeekday(d)} ${formatShortDay(d)}`} />}
      />

      {main.error && <EmptyState title="Couldn’t load games" description={String(main.error.message)} />}
      {quiet && nextDay && (
        <Text>
          Next games: <Link href={`/day/${nextDay}`}>{formatLongDay(nextDay)}</Link>
        </Text>
      )}
      {allQuiet && !nextDay && lastDay && (
        <Text>
          The last games were on <Link href={`/day/${lastDay}`}>{formatLongDay(lastDay)}</Link>. The next schedule isn’t out yet.
        </Text>
      )}

      {mine.length > 0 && (
        <Section title="Your teams" size="large">
          <GameGrid games={mine} big />
        </Section>
      )}

      {rest.length > 0 && (
        <Section title={mine.length > 0 ? 'Around the league' : 'All games'} size="large">
          <GameGrid games={rest} />
        </Section>
      )}

      {/* The day before and after: under every day (titled by weekday), or on today only. Held until
          all three days are in, so nothing on screen gets pushed down. */}
      {(always || isToday) && !main.isPending && !before.isPending && !after.isPending && (
        <>
          <Neighbor day={prev} title={isToday ? league.days.yesterday : formatWeekdayLong(prev)} games={before.data?.games ?? []} />
          <Neighbor day={next} title={isToday ? league.days.tomorrow : formatWeekdayLong(next)} games={after.data?.games ?? []} />
        </>
      )}

      {isToday && allQuiet && league.offseason}

      {games.length > 0 && prefs.teams.length === 0 && (
        <Text tone="muted">
          Want your teams on top? Follow them in <Link href="/settings">Settings</Link>.
        </Text>
      )}
    </Stack>
  );
}
