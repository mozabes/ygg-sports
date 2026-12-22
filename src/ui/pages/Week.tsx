import { Button, EmptyState, Eyebrow, Heading, Link, PageHeader, Section, Stack, Text } from '@mozabes/ygg-ui';
import { useParams } from 'react-router';
import type { Game, WeekRef } from '../../core/types';
import { useGames } from '../api';
import { GameGrid, Logo, useNames } from '../components';
import { formatLongDay, formatShortDay, zoneName } from '../format';
import { useLeague } from '../league';

/** The games by Eastern day, in order. */
function byDay(games: Game[]) {
  const days = new Map<string, Game[]>();
  for (const g of games) days.set(g.day, [...(days.get(g.day) ?? []), g]);
  return [...days].map(([day, list]) => ({ day, games: list }));
}

/** One week's games: your teams' big, the rest by day (finished ones last while any are still to play), and who's on bye. */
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
  const over = (g: Game) => g.state === 'post';
  const mine = d.games.filter((g) => prefs.teams.includes(g.home) || prefs.teams.includes(g.away)).sort((a, b) => Number(over(a)) - Number(over(b)));
  const rest = d.games.filter((g) => !mine.includes(g));
  // Mid-week, what's still to play comes first, then the finished games, newest day first.
  const split = rest.some(over) && !rest.every(over);
  const ahead = split ? rest.filter((g) => !over(g)) : rest;
  const finished = split ? byDay(rest.filter(over)).reverse() : [];
  const first = d.games[0]?.day;
  const last = d.games[d.games.length - 1]?.day;
  const range = first && last ? (first === last ? formatShortDay(first) : `${formatShortDay(first)} – ${formatShortDay(last)}`) : '';
  const summary = [
    range,
    `${d.games.length} game${d.games.length === 1 ? '' : 's'}`,
    mine.length > 0 ? `${mine.length} with your teams` : '',
    `times in ${zoneName()}`,
  ].filter(Boolean).join(' · ');

  return (
    <Stack gap="3xLarge">
      <PageHeader
        eyebrow={<Eyebrow>{league.seasonLabel(d.season)}{isCurrent ? ' · this week' : ''}</Eyebrow>}
        title={weeks.weekName(w)}
        size="4xLarge"
        subtitle={summary}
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
          <GameGrid games={mine} big />
        </Section>
      )}

      {byDay(ahead).map(({ day, games }) => (
        <Section key={day} title={formatLongDay(day)} size="large">
          <GameGrid games={games} />
        </Section>
      ))}

      {finished.length > 0 && (
        <Section title="Finished" size="large">
          <Stack gap="2xLarge">
            {finished.map(({ day, games }) => (
              <Stack key={day} as="section" gap="small">
                <Heading level={3} size="xLarge" tone="muted">{formatLongDay(day)}</Heading>
                <GameGrid games={games} />
              </Stack>
            ))}
          </Stack>
        </Section>
      )}

      {d.byes.length > 0 && (
        <Section title="On bye" size="large">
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
