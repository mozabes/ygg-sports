import { Button, EmptyState, Grid, Link, PageHeader, Row, RowList, Section, SimpleTable, Stack, Text } from '@mozabes/ygg-ui';
import { useState } from 'react';
import { useParams } from 'react-router';
import { isLive, isUpcoming } from '../../core/upcoming';
import { useStandings, useTeamGames } from '../api';
import { FollowButton, GameCard, Logo, useNames } from '../components';
import { formatShortDay, statusText } from '../format';
import { useLeague } from '../league';

/** One team: record, the next game, the game log, what's coming. */
export function TeamPage() {
  const league = useLeague();
  const { team, shortName, teamName } = useNames();
  const abbr = (useParams().abbr ?? '').toUpperCase();
  const t = team(abbr);
  const { data, isPending } = useTeamGames(abbr);
  const standings = useStandings().data;
  const { teams } = league.prefs.usePrefs();
  const [all, setAll] = useState(false);
  if (!t) return <EmptyState title="No such team" />;

  const games = data?.games ?? [];
  const played = games.filter((g) => g.state === 'post' && g.homeScore !== null).reverse();
  const live = games.find((g) => isLive(g));
  const upcoming = games.filter((g) => isUpcoming(g));
  const next = live ?? upcoming[0];
  const coming = upcoming.slice(next === upcoming[0] ? 1 : 0);
  const rows = standings?.rows ?? [];
  const s = rows.find((r) => r.team === abbr);

  return (
    <Stack gap="3xLarge">
      <Stack direction="row" align="center" gap="xLarge" wrap>
        <Logo abbr={t.abbr} size={112} />
        <PageHeader
          title={teamName(abbr)}
          size="4xLarge"
          subtitle={[league.standings.teamSummary(abbr, s, rows), data && league.seasonLabel(data.season)].filter(Boolean).join(' · ')}
          actions={<FollowButton abbr={t.abbr} name={t.name} />}
          style={{ flex: '1 1 16rem' }}
        />
      </Stack>

      {next && (
        <Section title={live ? 'Live now' : 'Next up'} size="large">
          <Grid minColumnWidth="20rem">
            <GameCard game={next} mine={teams} big label={formatShortDay(next.day)} />
          </Grid>
        </Section>
      )}

      <Section title="Game log" size="large">
        {isPending && <Text tone="muted">Loading…</Text>}
        {!isPending && played.length === 0 && <Text tone="muted">No finished games stored yet.</Text>}
        {played.length > 0 && (
          <SimpleTable bordered={false} header="rule" verticalAlign="middle" mono className={`game-log ${league.standings.compact ? 'compact' : ''}`}>
            <thead>
              <tr>
                <th>Date</th>
                <th>Opponent</th>
                <th>Result</th>
                <th data-align="end">Score</th>
                <th data-align="end">Record</th>
              </tr>
            </thead>
            <tbody>
              {played.map((g) => {
                const home = g.home === abbr;
                const us = (home ? g.homeScore : g.awayScore) ?? 0;
                const them = (home ? g.awayScore : g.homeScore) ?? 0;
                const result = league.game.result?.(g, us, them) ?? (us > them ? 'W' : us < them ? 'L' : 'T');
                return (
                  // The whole row opens the box score; the date is the real link for keyboard users.
                  <tr key={g.id}>
                    <td>
                      <Link href={`/games/${g.id}`} data-row-link variant="muted">{formatShortDay(g.day)}</Link>
                    </td>
                    <td>
                      <Stack direction="row" align="center" gap="xSmall">
                        <Text as="span" size="inherit" tone="muted" className="vs">{home ? 'vs' : 'at'}</Text>
                        <Logo abbr={home ? g.away : g.home} size={28} />
                        <Text as="span" size="inherit" weight="semibold" className="game-log-team">
                          {league.standings.compact && <span className="on-phone">{home ? g.away : g.home}</span>}
                          <span className={league.standings.compact ? 'off-phone' : undefined}>{shortName(home ? g.away : g.home)}</span>
                        </Text>
                      </Stack>
                    </td>
                    <td><Text as="span" size="inherit" weight="semibold" tone={result.startsWith('W') ? 'accent' : 'default'}>{result}</Text></td>
                    <td data-align="end">{us}–{them}</td>
                    <td data-align="end"><Text as="span" size="inherit" tone="muted">{(home ? g.homeRecord : g.awayRecord) ?? ''}</Text></td>
                  </tr>
                );
              })}
            </tbody>
          </SimpleTable>
        )}
      </Section>

      {coming.length > 0 && (
        <Section title="Coming up" size="large">
          <RowList>
            {(all ? coming : coming.slice(0, 10)).map((g) => (
              <Row
                key={g.id}
                href={`/games/${g.id}`}
                start={<Text as="span" size="small" mono tone="muted">{formatShortDay(g.day)}</Text>}
                startWidth="4.75rem"
                gap="large"
                end={<Text as="span" size="small" mono tone="muted">{statusText(g)}</Text>}
              >
                <Stack direction="row" align="center" gap="small">
                  <Logo abbr={g.home === abbr ? g.away : g.home} size={32} />
                  <Text as="span" size="large" weight="semibold" lines={1}>{g.home === abbr ? `vs ${shortName(g.away)}` : `at ${shortName(g.home)}`}</Text>
                </Stack>
              </Row>
            ))}
          </RowList>
          {!all && coming.length > 10 && (
            <Button onClick={() => setAll(true)} style={{ marginTop: 24 }}>Show all {coming.length} games</Button>
          )}
        </Section>
      )}
    </Stack>
  );
}
