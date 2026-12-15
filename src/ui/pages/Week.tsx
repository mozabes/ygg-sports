import { Button, EmptyState, Grid, Link, PageHeader, RowList, Section, Stack, Text } from '@mozabes/ygg-ui';
import { useParams } from 'react-router';
import type { Game, WeekRef } from '../../core/types';
import { useGames } from '../api';
import { GameFeature, GameRow, Logo, useNames } from '../components';
import { formatLongDay, formatShortDay, zoneName } from '../format';
import { useLeague } from '../league';

/** The games by Eastern day, in order. */
function byDay(games: Game[]) {
  const days = new Map<string, Game[]>();
  for (const g of games) days.set(g.day, [...(days.get(g.day) ?? []), g]);
  return [...days].map(([day, list]) => ({ day, games: list }));
}

/** One week's games: your teams' as features, the rest by day, and who's on bye. */
export function WeekPage() {
  const league = useLeague();
  const weeks = league.weeks!;
  const { shortName } = useNames();
  const { slug } = useParams();
  const q = useGames({ week: slug ?? 'current' });
  const prefs = league.prefs.usePrefs();
  const d = q.data;

  if (q.error) return <EmptyState title="Couldn’t load the week" description={String(q.error.message)} />;
  if (!d) return <Text tone="muted">Loading…</Text>;

  const w: WeekRef = { seasonType: d.seasonType, week: d.week };
  const isCurrent = weeks.sameWeek(w, d.current);
  const href = (x: WeekRef) => (weeks.sameWeek(x, d.current) ? '/' : `/week/${weeks.weekSlug(x)}`);
  const prev = weeks.prevWeek(w);
  const next = weeks.nextWeek(w);
  const mine = d.games.filter((g) => prefs.teams.includes(g.home) || prefs.teams.includes(g.away));
  const rest = d.games.filter((g) => !mine.includes(g));
  const first = d.games[0]?.day;
  const last = d.games[d.games.length - 1]?.day;
  const range = first && last ? (first === last ? formatShortDay(first) : `${formatShortDay(first)} – ${formatShortDay(last)}`) : '';
  const summary = [
    `${league.seasonLabel(d.season)}${isCurrent ? ' · this week' : ''}`,
    range,
    `${d.games.length} game${d.games.length === 1 ? '' : 's'}`,
    mine.length > 0 ? `${mine.length} with your teams` : '',
    `times in ${zoneName()}`,
  ].filter(Boolean).join(' · ');

  return (
    <Stack gap="4xLarge">
      <PageHeader
        title={weeks.weekName(w)}
        size="5xLarge"
        subtitle={<Text as="span" size="small" mono tone="muted">{summary}</Text>}
        actions={
          // Three slots, like the day buttons: the week before, this week (or back to it), the week after.
          <Stack as="nav" direction="row" gap="small" wrap aria-label="Weeks" className="day-nav">
            {prev && <Button key="prev" href={href(prev)}>{weeks.weekShort(prev)}</Button>}
            <Button key="this" href="/" variant={isCurrent ? 'primary' : 'default'} aria-current={isCurrent ? 'page' : undefined}>
              {isCurrent ? weeks.weekShort(w) : 'This week'}
            </Button>
            {next && <Button key="next" href={href(next)}>{weeks.weekShort(next)}</Button>}
          </Stack>
        }
      />

      {d.games.length === 0 && <EmptyState title="No games yet" description="The schedule for this week isn’t out yet." />}

      {mine.length > 0 && (
        <Section title="Your teams" size="large">
          <Grid minColumnWidth="20rem" gap="3xLarge">
            {mine.map((g) => (
              <GameFeature key={g.id} game={g} mine={prefs.teams} />
            ))}
          </Grid>
        </Section>
      )}

      {byDay(rest).map(({ day, games }, i) => (
        <Section key={day} title={formatLongDay(day)} size="large" divider={i > 0 || mine.length > 0 ? 'heavy' : false}>
          <RowList>
            {games.map((g) => (
              <GameRow key={g.id} game={g} />
            ))}
          </RowList>
        </Section>
      ))}

      {d.byes.length > 0 && (
        <Section title="On bye" size="medium" divider>
          <Stack direction="row" gap="2xLarge" wrap>
            {d.byes.map((t) => (
              <Link key={t} href={`/teams/${t}`} className="plain">
                <Stack direction="row" align="center" gap="small" as="span">
                  <Logo abbr={t} size={28} />
                  {shortName(t)}
                </Stack>
              </Link>
            ))}
          </Stack>
        </Section>
      )}

      {prefs.teams.length === 0 && d.games.length > 0 && (
        <Text tone="muted">
          Want your teams on top? Follow them in <Link href="/settings">Settings</Link>.
        </Text>
      )}
    </Stack>
  );
}
