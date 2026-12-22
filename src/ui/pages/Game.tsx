import { AspectRatio, Button, Card, EmptyState, Eyebrow, Grid, Heading, Link, PlayIcon, Section, SimpleTable, Stack, Tag, Text } from '@mozabes/ygg-ui';
import { useParams } from 'react-router';
import { easternDay } from '../../core/days';
import { venueName } from '../../core/places';
import type { Broadcast, GameDetail, PlayerGroup, TeamBox } from '../../core/types';
import { useGame } from '../api';
import { GameTag, Logo, useNames, WatchBlock } from '../components';
import { formatLongDay, startTime, statusText, winner } from '../format';
import { useLeague } from '../league';
import { OddsTable, oddsTitle, useOdds } from '../odds';

function PlayerTable({ group }: { group: PlayerGroup }) {
  const { game: cfg } = useLeague();
  const cols = cfg.playerColumns?.(group) ?? group.labels.map((l): [string, string] => [l, l]);
  const idx = cols.map(([label]) => group.labels.indexOf(label));
  const played = group.players.filter((p) => !p.dnp);
  const starters = cfg.splitStarters ? played.filter((p) => p.starter) : [];
  const rest = cfg.splitStarters ? played.filter((p) => !p.starter) : played;
  const out = group.players.filter((p) => p.dnp);
  const cells = (stats: string[]) => idx.map((i, k) => <td key={`${cols[k]![1]}-${k}`} data-align="end">{i >= 0 ? (stats[i] ?? '') : ''}</td>);
  const name = (p: { short: string; pos: string }) => (
    <td>
      <Stack direction="row" align="baseline" gap="xSmall">
        <Text as="span" size="inherit" weight="semibold">{p.short}</Text>
        <Text as="span" size="xSmall" tone="faint">{p.pos}</Text>
      </Stack>
    </td>
  );
  return (
    <SimpleTable bordered={false} header="rule" verticalAlign="middle" mono stickyColumn>
      <thead>
        <tr>
          <th>{group.name || 'Player'}</th>
          {cols.map(([, h], k) => <th key={`${h}-${k}`} data-align="end">{h}</th>)}
        </tr>
      </thead>
      <tbody>
        {[...starters, ...rest].map((p, i) => (
          // A dashed rule between starters and the bench.
          <tr key={`${p.id}-${i}`} data-break={starters.length > 0 && i === starters.length - 1 ? 'dashed' : undefined} className={cfg.playerRowClass?.(group, p)}>
            {name(p)}
            {cells(p.stats)}
          </tr>
        ))}
        {out.map((p) => (
          <tr key={p.id} data-muted>
            {name(p)}
            <td colSpan={cols.length}>Did not play{p.reason ? ` · ${p.reason.toLowerCase()}` : ''}</td>
          </tr>
        ))}
      </tbody>
      {group.totals.length > 0 && (
        <tfoot>
          <tr>
            <td>Totals</td>
            {cells(group.totals)}
          </tr>
        </tfoot>
      )}
    </SimpleTable>
  );
}

function TeamPlayers({ box }: { box: TeamBox }) {
  const { teamName } = useNames();
  return (
    <Stack gap="large">
      {/* Logo and name together are one link to the team. */}
      <Heading level={3} size="2xLarge">
        <Link href={`/teams/${box.team}`} className="plain">
          <Stack direction="row" align="center" gap="small" as="span">
            <Logo abbr={box.team} size={40} />
            {teamName(box.team)}
          </Stack>
        </Link>
      </Heading>
      {box.groups.map((g, i) => (
        <PlayerTable key={`${g.name}-${i}`} group={g} />
      ))}
    </Stack>
  );
}

const SCOPES: { scope: Broadcast['scope']; label: string }[] = [
  { scope: 'national', label: 'National' },
  { scope: 'away', label: 'Away market' },
  { scope: 'home', label: 'Home market' },
];

/** Which side leads a stat: higher wins unless lower is better. Compares the leading number ("39-89" → 39). */
function leader(lowerIsBetter: boolean, a?: string, b?: string): 'a' | 'b' | null {
  const x = parseFloat(a ?? '');
  const y = parseFloat(b ?? '');
  if (Number.isNaN(x) || Number.isNaN(y) || x === y) return null;
  return (x > y) !== lowerIsBetter ? 'a' : 'b';
}

/** The highlight: the video itself, or (where the league blocks embedding) its thumbnail linking out. */
function Highlights({ g }: { g: GameDetail }) {
  const { game: cfg } = useLeague();
  const first = g.highlights[0]!;
  const watch = `https://www.youtube.com/watch?v=${first.videoId}`;
  const rest = cfg.embed === false ? g.highlights.slice(1) : g.highlights;
  return (
    <Stack gap="large">
      {cfg.embed === false ? (
        <Stack align="center" gap="small">
          <Card href={watch} padded={false} className="video-card" aria-label={`Watch on YouTube: ${first.title}`}>
            <AspectRatio>
              <img src={`https://i.ytimg.com/vi/${first.videoId}/hqdefault.jpg`} alt="" loading="lazy" />
            </AspectRatio>
            <div className="video-play">
              <PlayIcon aria-hidden="true" />
              {cfg.embedNote && <Text as="span" weight="semibold" className="video-quip">{cfg.embedNote}</Text>}
            </div>
          </Card>
          <Text size="small" tone="muted" align="center">{first.title}</Text>
        </Stack>
      ) : (
        <AspectRatio className="video">
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${first.videoId}`}
            title={first.title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            loading="lazy"
            referrerPolicy="strict-origin-when-cross-origin"
          />
        </AspectRatio>
      )}
      {rest.length > 0 && (
        <Stack direction="row" gap="small" justify="center" wrap>
          {rest.map((h) => (
            <Button key={h.videoId} href={`https://www.youtube.com/watch?v=${h.videoId}`} target="_blank" rel="noreferrer">
              {cfg.highlightLabel(h)}
            </Button>
          ))}
        </Stack>
      )}
    </Stack>
  );
}

function OddsSection({ game }: { game: GameDetail }) {
  const odds = useOdds(game);
  return odds && <Section title={oddsTitle(game)}><OddsTable game={game} odds={odds} /></Section>;
}

/** One game: the scoreboard, where to watch, highlights, odds, line score, team stats, box score, broadcasts. */
export function GamePage() {
  const league = useLeague();
  const cfg = league.game;
  const { shortName, teamName } = useNames();
  const id = useParams().id ?? '';
  const { data: g, isPending, error } = useGame(id);
  if (isPending) return <Text tone="muted">Loading…</Text>;
  if (error || !g) return <EmptyState title="Game not found" />;

  const win = winner(g);
  const periods = Math.max(cfg.periods.min, g.homeLines.length, g.awayLines.length);
  const away = g.box.find((b) => b.team === g.away);
  const home = g.box.find((b) => b.team === g.home);
  const totals = cfg.lineTotals ?? [{ label: 'T', value: (x, s) => (s === 'home' ? x.homeScore : x.awayScore) ?? '', strong: true }];
  const when = league.schedule === 'week' && g.week !== undefined && league.weeks
    ? <Link href={`/week/${league.weeks.weekSlug({ seasonType: g.seasonType, week: g.week })}`} variant="muted">{league.weeks.weekName({ seasonType: g.seasonType, week: g.week })}</Link>
    : null;

  const side = (abbr: string, score: number | null, rec: string | null) => (
    <Link href={`/teams/${abbr}`} className={`plain scoreboard-team ${win && win !== abbr ? 'dim' : ''}`}>
      <Logo abbr={abbr} size={88} />
      <Text as="span" size="2xLarge" display tone="inherit" className="scoreboard-name">{shortName(abbr)}</Text>
      {rec && <Text as="span" size="small" mono tone="muted">{rec}</Text>}
      <Text as="span" size="4xLarge" display tone="inherit">{score ?? ''}</Text>
    </Link>
  );

  return (
    <Stack gap="3xLarge">
      <Stack gap="xSmall">
        <Eyebrow>
          {/* One span, so a long line wraps as text. */}
          <span>
            {when && <>{when} · </>}
            <Link href={league.schedule === 'day' ? (g.day === easternDay() ? '/' : `/day/${g.day}`) : '/'} variant="muted">{formatLongDay(g.day)}</Link> · {startTime(g.start)}
            {g.venue && ` · ${venueName(g)}`}
          </span>
        </Eyebrow>
        <Heading level={1} size="3xLarge">{teamName(g.away)} at {teamName(g.home)}</Heading>
        {cfg.tag?.(g) && <Stack direction="row"><GameTag game={g} /></Stack>}
      </Stack>
      <Card>
        <div className="scoreboard">
          {side(g.away, g.awayScore, g.awayRecord)}
          <div className="scoreboard-mid">
            {g.state === 'in' && <Tag variant="warning" pill>Live</Tag>}
            <Text as="span" size="xLarge" display>{statusText(g)}</Text>
            <Text as="span" size="small" tone="muted">at</Text>
          </div>
          {side(g.home, g.homeScore, g.homeRecord)}
        </div>
      </Card>

      {g.state !== 'post' && (
        <Section aria-label="Where to watch">
          <WatchBlock game={g} />
        </Section>
      )}

      {g.highlights.length > 0 && (
        <Section title="Highlights">
          <Highlights g={g} />
        </Section>
      )}

      <OddsSection game={g} />

      {g.state !== 'pre' && g.homeLines.length > 0 && (
        <Section title="Line score">
          <SimpleTable bordered={false} header="rule" verticalAlign="middle" mono>
            <thead>
              <tr>
                <th>Team</th>
                {Array.from({ length: periods }, (_, i) => <th key={i} data-align="end">{cfg.periods.name(i, periods, g)}</th>)}
                {totals.map((t) => <th key={t.label} data-align="end">{t.label}</th>)}
              </tr>
            </thead>
            <tbody>
              {([['away', g.away, g.awayLines], ['home', g.home, g.homeLines]] as const).map(([k, abbr, lines]) => (
                <tr key={k}>
                  <td><Link href={`/teams/${abbr}`} className="plain"><Text as="span" size="inherit" weight="semibold" tone="inherit">{abbr}</Text></Link></td>
                  {Array.from({ length: periods }, (_, i) => <td key={i} data-align="end">{lines[i] ?? cfg.emptyPeriod?.(g, k, i) ?? '–'}</td>)}
                  {totals.map((t) => (
                    <td key={t.label} data-align="end">{t.strong ? <Text as="span" size="inherit" weight="semibold" tone="strong">{t.value(g, k)}</Text> : t.value(g, k)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </SimpleTable>
        </Section>
      )}

      {away && home && cfg.boxStats.some((s) => away.stats[s.key] !== undefined) && (
        <Section title="Team stats">
          <SimpleTable bordered={false} header="rule" verticalAlign="middle" mono className="compare">
            <thead>
              <tr>
                <th>
                  <Link href={`/teams/${g.away}`} className="plain">
                    <Stack direction="row" align="center" gap="small" as="span">
                      {g.away}
                      <Logo abbr={g.away} size={28} />
                    </Stack>
                  </Link>
                </th>
                <th />
                <th>
                  <Link href={`/teams/${g.home}`} className="plain">
                    <Stack direction="row" align="center" justify="end" gap="small" as="span">
                      <Logo abbr={g.home} size={28} />
                      {g.home}
                    </Stack>
                  </Link>
                </th>
              </tr>
            </thead>
            <tbody>
              {cfg.boxStats.filter((s) => away.stats[s.key] !== undefined).map((s) => {
                const lead = leader(Boolean(s.lowerIsBetter), away.stats[s.key], home.stats[s.key]);
                return (
                  <tr key={s.key}>
                    <td className={lead === 'a' ? 'lead' : ''}>{away.stats[s.key]}</td>
                    <td>{s.label}</td>
                    <td className={lead === 'b' ? 'lead' : ''}>{home.stats[s.key]}</td>
                  </tr>
                );
              })}
            </tbody>
          </SimpleTable>
        </Section>
      )}

      {away && home && (away.groups.length > 0 || home.groups.length > 0) && (
        <Section title={`Box score${g.state === 'in' ? ' · live' : ''}`}>
          <Stack gap="3xLarge">
            <TeamPlayers box={away} />
            <TeamPlayers box={home} />
          </Stack>
        </Section>
      )}

      <Section title="Broadcasts">
        {g.broadcasts.length === 0 ? (
          <Text tone="muted">None listed{g.state === 'pre' ? ' yet' : ''}.</Text>
        ) : (
          <Grid minColumnWidth="14rem" gap="2xLarge">
            {SCOPES.map(({ scope, label }) => {
              const list = g.broadcasts.filter((b) => b.scope === scope);
              if (list.length === 0) return null;
              return (
                <Stack key={scope} gap="small">
                  <Eyebrow marker={false}>{label}</Eyebrow>
                  <Stack as="ul" gap="xSmall" className="plain-list">
                    {list.map((b) => {
                      const c = league.watch.classify(b.name);
                      return (
                        <Stack as="li" key={b.name} direction="row" justify="between" align="baseline" gap="medium">
                          <Text as="span">{b.name}</Text>
                          <Text as="span" size="xSmall" mono tone="muted">{c.known && c.services[0] ? league.watch.serviceLabel(c.services[0]) : 'unknown'}</Text>
                        </Stack>
                      );
                    })}
                  </Stack>
                </Stack>
              );
            })}
          </Grid>
        )}
      </Section>
    </Stack>
  );
}
