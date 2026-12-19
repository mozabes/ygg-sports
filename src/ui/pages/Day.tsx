import { EmptyState, Grid, Heading, Link, PageHeader, RowList, Section, Stack, Text } from '@mozabes/ygg-ui';
import { useParams } from 'react-router';
import { addDays, easternDay, isDay } from '../../core/days';
import type { Game } from '../../core/types';
import { useGames } from '../api';
import { GameFeature, GameRow } from '../components';
import { DayNav } from '../DayNav';
import { dayTitle, formatLongDay, formatShortDay, formatWeekday, formatWeekdayLong, zoneName } from '../format';
import { useLeague } from '../league';

/** The day before or after, beside the main day. */
function Neighbor({ day, title, games }: { day: string; title: string; games: Game[] }) {
  return (
    <Stack as="section" gap="medium">
      <Stack direction="row" justify="between" align="baseline" gap="medium">
        <Heading level={2} size="2xLarge">{title}</Heading>
        <Link href={day === easternDay() ? '/' : `/day/${day}`} variant="muted">
          <Text as="span" size="xSmall" mono tone="inherit">{formatWeekday(day)} {formatShortDay(day)} →</Text>
        </Link>
      </Stack>
      <RowList>
        {games.map((g) => (
          <GameRow key={g.id} game={g} compact />
        ))}
      </RowList>
      {games.length === 0 && <Text tone="muted">No games.</Text>}
    </Stack>
  );
}

/** One day's games: your teams' as features, the rest as rows, and the days either side. */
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
    : `${quiet ? (isToday ? formatLongDay(day) : 'Off night') : `${games.length} game${games.length === 1 ? '' : 's'}`}${mine.length > 0 ? ` · ${mine.length} with your teams` : ''} · times in ${zoneName()}`;
  const always = league.neighbors === 'always';
  const nextDay = main.data?.nextDay;
  const lastDay = main.data?.lastDay;

  return (
    <Stack gap="3xLarge">
      <PageHeader
        title={<Text as="span" size="inherit" tone={quiet ? 'accent' : 'inherit'}>{quiet ? `No games ${isToday ? league.days.today.toLowerCase() : formatLongDay(day)}` : dayTitle(day, league.days)}</Text>}
        size="5xLarge"
        subtitle={<Text as="span" size="small" mono tone="muted">{summary}</Text>}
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
          <Grid minColumnWidth="20rem" gap="3xLarge">
            {mine.map((g) => (
              <GameFeature key={g.id} game={g} mine={prefs.teams} />
            ))}
          </Grid>
        </Section>
      )}

      {rest.length > 0 && (
        <Section title={mine.length > 0 ? 'Around the league' : 'All games'} size="large" divider={mine.length > 0 ? 'heavy' : false}>
          <RowList>
            {rest.map((g) => (
              <GameRow key={g.id} game={g} />
            ))}
          </RowList>
        </Section>
      )}

      {/* The day before and after: beside every day (titled by weekday), or on today only. Held until
          all three days are in, so nothing on screen gets pushed down. */}
      {(always || isToday) && !main.isPending && !before.isPending && !after.isPending && (
        <Section divider={!quiet} aria-label="The day before and after">
          <Grid minColumnWidth="30rem" gap="3xLarge">
            <Neighbor day={prev} title={isToday ? league.days.yesterday : formatWeekdayLong(prev)} games={before.data?.games ?? []} />
            <Neighbor day={next} title={isToday ? league.days.tomorrow : formatWeekdayLong(next)} games={after.data?.games ?? []} />
          </Grid>
        </Section>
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
