/** The pieces every page is made of: logos, game rows and cards, where-to-watch, the team list. */
import { useMemo } from 'react';
import { Card, Divider, Eyebrow, Grid, Heading, Image, Link, Row, Stack, Tag, Text, Toggle } from '@mozabes/ygg-ui';
import type { Game } from '../core/types';
import { listing } from '../web/listing';
import { statusText, teamNames, winner } from './format';
import { useLeague } from './league';
import { OddsInline } from './odds';

/** The league's team lookups: team(abbr), teamName ("Boston Celtics"), shortName ("Celtics"). */
export function useNames() {
  const league = useLeague();
  return useMemo(() => teamNames(league), [league]);
}

/**
 * A team's logo at `size` px, with the version drawn for dark backgrounds under a dark theme.
 * Files: public/logos/<ABBR>.webp and <ABBR>-dark.webp (192 px, from ESPN's logo CDN), unless the
 * league says otherwise. The height is set as well as the ratio: in a table cell Safari ignores the
 * ratio when it sizes the image, which then overflows its frame and is cut off.
 */
export function Logo({ abbr, size = 32 }: { abbr: string; size?: number }) {
  const league = useLeague();
  const { teamName } = useNames();
  const files = league.logo?.(abbr) ?? { src: `/logos/${abbr}.webp`, darkSrc: `/logos/${abbr}-dark.webp` };
  return <Image src={files.src} darkSrc={files.darkSrc} alt={teamName(abbr)} fit="contain" ratio={1} width={size} height={size} style={{ width: size, height: size, flex: 'none' }} />;
}

/** The accent dot after a team you follow. */
export const MineDot = () => <span className="mine-dot" role="img" aria-label="following" />;

/** The league's tag for a special game ("NBA Cup", "ALDS - Game 1"); nothing for ordinary ones. */
export function GameTag({ game }: { game: Game }) {
  const label = useLeague().game.tag?.(game);
  return label ? <Tag variant="primary">{label}</Tag> : null;
}

/** The resolved answer for one game, as a hook so cards and rows agree. */
export function useWatch(game: Game) {
  const league = useLeague();
  const prefs = league.prefs.usePrefs();
  return { ...league.watch.resolve(game, prefs), configured: prefs.services.length > 0 };
}

function Block({ label, main, lit, note }: { label: string; main: string; lit: boolean; note?: string }) {
  return (
    <Stack gap="xSmall">
      <Divider spacing="none" />
      <Eyebrow marker={false}>{label}</Eyebrow>
      <Text as="div" size="2xLarge" display tone={lit ? 'accent' : 'muted'}>
        {main}
      </Text>
      {note && <Text size="small" tone="muted">{note}</Text>}
    </Stack>
  );
}

/** "Watch on" block for feature cards and the game page. Nothing once a game is over. */
export function WatchBlock({ game }: { game: Game }) {
  const w = useWatch(game);
  const hint = useLeague().watch.postedHint;
  if (game.state === 'post') return null;
  const l = listing(game);
  if (!w.configured || game.broadcasts.length === 0) {
    return (
      <Block
        label={l.national ? 'National TV' : 'On TV'}
        main={l.national || (l.local ? 'Local broadcasts' : 'Not posted yet')}
        lit={game.broadcasts.length > 0}
        note={l.local || (game.broadcasts.length === 0 ? hint : undefined)}
      />
    );
  }
  const note = [w.note, w.elsewhere.length > 0 ? `Also on ${w.elsewhere.join(', ')}.` : ''].filter(Boolean).join(' ');
  return (
    <Block
      label={w.status === 'maybe' ? 'Probably on' : 'Watch on'}
      main={w.options.map((o) => o.label).join(' · ') || 'Not on your services'}
      lit={w.status !== 'none'}
      note={note || undefined}
    />
  );
}

/** Two-line version for list rows: your answer (if you've set services), then what's listed. */
export function WatchInline({ game }: { game: Game }) {
  const w = useWatch(game);
  if (game.state === 'post') return null;
  const l = listing(game);
  const raw = [l.national, l.local].filter(Boolean).join(' / ');
  if (!raw) return <Text as="span" size="small" tone="muted">Not posted yet</Text>;
  const answer = w.configured && w.options.length > 0 ? w.options.map((o) => o.label).join(' · ') : null;
  const top = answer ?? l.national;
  const below = answer ? raw : l.local;
  return (
    <Stack gap="3xSmall">
      {top && <Text as="span" size="small" tone="accent">{top}</Text>}
      {below && <Text as="span" size="xSmall" tone="muted">{below}</Text>}
    </Stack>
  );
}

/** A game you follow, big: both teams with logos and scores, the status, where to watch. */
export function GameFeature({ game: g, mine }: { game: Game; mine: string[] }) {
  const { shortName } = useNames();
  const rank = useLeague().game.rank;
  const win = winner(g);
  const line = (side: 'home' | 'away') => {
    const abbr = side === 'home' ? g.home : g.away;
    const rec = side === 'home' ? g.homeRecord : g.awayRecord;
    const score = side === 'home' ? g.homeScore : g.awayScore;
    const tone = win !== null && win !== abbr ? 'faint' : 'default';
    return (
      <Row padded={false} gap="medium" start={<Logo abbr={abbr} size={56} />} end={<Text as="span" size={score === null ? 'small' : '4xLarge'} display={score !== null} mono={score === null} tone={score === null ? 'muted' : tone}>{score ?? rec ?? ''}</Text>}>
        <Text as="span" size="4xLarge" display tone={tone} className="with-dot">
          {side === 'home' && <Text as="span" size="inherit" tone="faint">@ </Text>}
          {rank?.(g, abbr) && <Text as="span" size="small" mono tone="muted">{rank(g, abbr)} </Text>}
          {abbr}
          {mine.includes(abbr) && <MineDot />}
        </Text>
      </Row>
    );
  };
  return (
    <Card href={`/games/${g.id}`} variant="ghost" padded={false} gap="large" className="feature">
      <Stack direction="row" justify="between" align="center" gap="medium">
        <Stack direction="row" align="center" gap="small">
          <Text as="span" size="small" mono tone={g.state === 'in' ? 'accent' : 'default'}>{statusText(g)}</Text>
          <GameTag game={g} />
        </Stack>
        <Text as="span" size="small" mono tone="muted">{shortName(mine.includes(g.away) ? g.away : g.home)}</Text>
      </Stack>
      <Stack gap="small">
        {line('away')}
        {line('home')}
      </Stack>
      <OddsInline game={g} />
      <WatchBlock game={g} />
    </Card>
  );
}

function Matchup({ game: g, size }: { game: Game; size: 'medium' | 'large' }) {
  const win = winner(g);
  const rank = useLeague().game.rank;
  const team = (abbr: string, score: number | null) => (
    <Stack direction="row" align="center" gap="small" as="span">
      <Logo abbr={abbr} size={32} />
      <Text as="span" size={size} weight="semibold" tone={win && win !== abbr ? 'faint' : 'default'}>
        {rank?.(g, abbr) && <Text as="span" size="xSmall" mono tone="muted">{rank(g, abbr)} </Text>}
        {abbr}
        {score !== null && <Text as="span" size="inherit" mono> {score}</Text>}
      </Text>
    </Stack>
  );
  return (
    <Stack direction="row" align="center" gap="small" wrap className="game-teams">
      {team(g.away, g.awayScore)}
      <Text as="span" size={size} tone="muted" className="game-at">at</Text>
      {team(g.home, g.homeScore)}
      <GameTag game={g} />
    </Stack>
  );
}

/** Places a long status may break in the narrow time column of a phone: "Final/" "OT", "Post-" "poned". */
const breakable = (s: string) =>
  s.replace(/\//g, '/\u200b').replace(/postponed|canceled|delayed|scheduled|halftime/i, (w) => {
    const at = { p: 4, c: 3, d: 2, s: 5, h: 4 }[w[0]!.toLowerCase()]!;
    return `${w.slice(0, at)}\u00ad${w.slice(at)}`;
  });

/** One game in a list: time | matchup | where to watch (just time and matchup once it's over). Compact rows put the
 * watch line under the matchup. On a phone the teams are always two lines, away over home (layout.css). */
export function GameRow({ game: g, label, compact = false }: { game: Game; label?: string; compact?: boolean }) {
  const time = <Text as="span" size="small" mono tone={g.state === 'in' ? 'accent' : 'muted'}>{breakable(label ?? statusText(g))}</Text>;
  if (compact) {
    return (
      <Row href={`/games/${g.id}`} className="game-row" start={time} startWidth="var(--ys-time-width, 4.75rem)" align="start">
        <Matchup game={g} size="medium" />
        <OddsInline game={g} />
        <WatchInline game={g} />
      </Row>
    );
  }
  return (
    <Row
      href={`/games/${g.id}`}
      className="game-row"
      start={time}
      startWidth="var(--ys-time-width, 4.75rem)"
      gap="large"
      detail={g.state === 'post' ? undefined : <WatchInline game={g} />}
      detailWidth={0.7}
    >
      <Stack gap="xSmall">
        <Matchup game={g} size="large" />
        <OddsInline game={g} />
      </Stack>
    </Row>
  );
}

export function FollowButton({ abbr, name }: { abbr: string; name: string }) {
  const { prefs } = useLeague();
  const { teams } = prefs.usePrefs();
  const on = teams.includes(abbr);
  return (
    <Toggle pressed={on} onPressedChange={() => prefs.toggleTeam(abbr)} aria-label={`Follow the ${name}`}>
      {on ? 'Following' : 'Follow'}
    </Toggle>
  );
}

/** Every team, by the league's groups, each with a follow button. Names link to the team page. */
export function TeamList() {
  const { teamGroups } = useLeague();
  return (
    <Stack gap="2xLarge">
      {teamGroups.map((grp) => (
        <Stack key={grp.label} as="section" gap="small">
          <Heading level={3} size="xLarge" tone="muted">{grp.label}</Heading>
          <Grid minColumnWidth="21rem" gap="none" className="team-grid">
            {[...grp.teams].sort((a, b) => a.city.localeCompare(b.city) || a.name.localeCompare(b.name)).map((t) => (
              <Row key={t.abbr} padded={false} className="team-cell" start={<Logo abbr={t.abbr} size={36} />} end={<FollowButton abbr={t.abbr} name={t.name} />}>
                <Link href={`/teams/${t.abbr}`} className="plain">
                  {t.city && t.city !== t.name ? `${t.city} ${t.name}` : t.name}
                </Link>
              </Row>
            ))}
          </Grid>
        </Stack>
      ))}
    </Stack>
  );
}
