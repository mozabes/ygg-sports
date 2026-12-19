import { useMemo, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { Button, Details, EmptyState, Heading, PageHeader, RowList, Stack, Text } from '@mozabes/ygg-ui';
import { buildBracket, type Bracket as BracketModel, type Matchup } from '../../core/bracket';
import type { Game } from '../../core/types';
import { usePostseason } from '../api';
import { Bracket } from '../Bracket';
import { GameRow, useNames } from '../components';
import { formatShortDay, zoneName } from '../format';
import { useLeague } from '../league';

/**
 * The league's playoff bracket for a season (?season=2026; the current one by default). Before
 * the postseason it's drawn from today's standings; a league with no way to draw it then shows its
 * last postseason. `after` goes under the current season's bracket (the NFL's seed lists).
 */
export function PlayoffsPage({ after }: { after?: ReactNode }) {
  const league = useLeague();
  const cfg = league.bracket!;
  const [params] = useSearchParams();
  const asked = params.get('season') ? Number(params.get('season')) : undefined;
  const first = usePostseason(asked);
  // Nothing to draw this season (no games, no standings to project from): show the last postseason.
  const bracketOf = (d: typeof first.data) => (d ? buildBracket(cfg.spec, d.games, d.standings) : null);
  const firstBracket = useMemo(() => bracketOf(first.data), [first.data]);
  const blank = !!firstBracket && firstBracket.projected && firstBracket.sides.every((s) => s.rounds[0]!.every((m) => m.status !== 'projected'));
  const fallbackSeason = blank && !asked ? first.data?.seasons.find((s) => s !== first.data?.season) : undefined;
  const fallback = usePostseason(fallbackSeason, fallbackSeason !== undefined);
  const useFallback = fallbackSeason !== undefined && !!fallback.data;
  const data = useFallback ? fallback.data : first.data;
  const bracket = useMemo(() => (useFallback ? bracketOf(fallback.data) : firstBracket), [useFallback, fallback.data, firstBracket]);

  const seasons = [...new Set([...(first.data ? [first.data.current] : []), ...(first.data?.seasons ?? [])])].sort((a, b) => b - a);
  const shown = data?.season;
  const subtitle = !data
    ? 'Loading…'
    : bracket?.projected
      ? `${league.seasonLabel(data.season)} · if the season ended today · times in ${zoneName()}`
      : `${league.seasonLabel(data.season)} · times in ${zoneName()}`;

  return (
    <Stack gap="3xLarge">
      <PageHeader
        title={cfg.title}
        size="5xLarge"
        subtitle={<Text as="span" size="small" mono tone="muted">{subtitle}</Text>}
        actions={
          seasons.length > 1 ? (
            <Stack direction="row" gap="medium" wrap>
              {seasons.map((s) => (
                <Button key={s} size="small" variant={s === shown ? 'primary' : 'default'} href={s === first.data?.current ? (cfg.path ?? '/playoffs') : `${cfg.path ?? '/playoffs'}?season=${s}`}>
                  {league.seasonLabel(s)}
                </Button>
              ))}
            </Stack>
          ) : undefined
        }
      />
      {useFallback && (
        <Text tone="muted">No {cfg.title.toLowerCase()} picture yet this season: here's how the last one went.</Text>
      )}
      {first.isPending && <Text tone="muted">Loading…</Text>}
      {bracket && !blank && <Bracket bracket={bracket} />}
      {bracket && blank && !useFallback && !fallback.isPending && <EmptyState title="Nothing to draw yet" description="The bracket appears once the standings or the first playoff games are in." />}
      {useFallback && bracket && <Bracket bracket={bracket} />}
      {bracket && !bracket.projected && <EveryGame bracket={bracket} />}
      {data && data.season === data.current && !useFallback && after}
      {cfg.note && <Text size="small" tone="muted">{cfg.note}</Text>}
    </Stack>
  );
}

const count = (n: number) => `${n} ${n === 1 ? 'game' : 'games'}`;

/** Every game, round by round, folded away under the bracket. */
function EveryGame<G extends Game>({ bracket }: { bracket: BracketModel<G> }) {
  const { shortName } = useNames();
  const rounds: { name: string; matchups: Matchup<G>[] }[] = bracket.roundNames.map((name, r) => ({
    name,
    matchups: bracket.sides.flatMap((s) => s.rounds[r]!.filter((m) => m.games.length > 0)),
  }));
  if (bracket.final && bracket.final.games.length > 0) rounds.push({ name: bracket.finalName ?? 'Final', matchups: [bracket.final] });
  const played = rounds.filter((r) => r.matchups.length > 0);
  if (played.length === 0) return null;
  return (
    <Stack gap="large">
      <Heading level={2} size="xLarge">Every game</Heading>
      <Stack gap="medium">
        {played.map((r) => (
          <Details key={r.name} summary={`${r.name} · ${count(r.matchups.reduce((n, m) => n + m.games.length, 0))}`}>
            <Stack gap="xLarge">
              {r.matchups.map((m) => (
                <Stack key={m.key} gap="small">
                  {m.bestOf > 1 && (
                    <Text size="small" mono tone="muted">
                      {m.teams.map((s) => (s.team ? shortName(s.team) : 'TBD')).join(' v ')}
                    </Text>
                  )}
                  <RowList>
                    {m.games.map((g, n) => (
                      <GameRow key={g.id} game={g} label={m.bestOf > 1 ? `Game ${n + 1}` : formatShortDay(g.day)} />
                    ))}
                  </RowList>
                </Stack>
              ))}
            </Stack>
          </Details>
        ))}
      </Stack>
    </Stack>
  );
}
