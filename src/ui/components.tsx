/** The pieces every page is made of: logos, game rows and cards, where-to-watch, the team list. */
import { useMemo } from 'react';
import { Card, Divider, Eyebrow, Grid, Image, Link, Stack, Tag, Text, Toggle } from '@mozabes/ygg-ui';
import { venueName } from '../core/places';
import type { Game } from '../core/types';
import { listing } from '../web/listing';
import { statusText, teamNames, winner } from './format';
import { useBase, useLeague } from './league';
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
  const base = useBase();
  const at = (src: string) => `${base}${src.slice(1)}`;
  const files = league.logo?.(abbr) ?? { src: `/logos/${abbr}.webp`, darkSrc: `/logos/${abbr}-dark.webp` };
  return <Image src={at(files.src)} darkSrc={files.darkSrc && at(files.darkSrc)} alt={teamName(abbr)} fit="contain" ratio={1} width={size} height={size} style={{ width: size, height: size, flex: 'none' }} />;
}

/** The accent dot after a team you follow. */
export const MineDot = () => <span className="mine-dot" role="img" aria-label="following" />;

/** The league's tag for a special game ("NBA Cup", "ALDS - Game 1"); nothing for ordinary ones. */
export function GameTag({ game }: { game: Game }) {
  const label = useLeague().game.tag?.(game);
  return label ? <Tag variant="primary" pill>{label}</Tag> : null;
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
      <Text as="div" size="xLarge" display tone={lit ? 'accent' : 'muted'}>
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

/** One line for a card: your answer (if you've set services), then what's listed. */
export function WatchInline({ game }: { game: Game }) {
  const w = useWatch(game);
  if (game.state === 'post') return null;
  const l = listing(game);
  const raw = [l.national, l.local].filter(Boolean).join(' / ');
  if (!raw) return <Text as="span" size="small" tone="muted">TV not posted yet</Text>;
  const answer = w.configured && w.options.length > 0 ? w.options.map((o) => o.label).join(' · ') : null;
  const top = answer ?? l.national;
  const below = answer ? (answer === raw ? '' : raw) : l.local;
  return (
    <Text as="span" size="small" tone="muted">
      {top && <Text as="span" size="inherit" tone="accent">{top}</Text>}
      {top && below && ' · '}
      {below}
    </Text>
  );
}

function TeamLine({ game: g, side, big, mine }: { game: Game; side: 'home' | 'away'; big: boolean; mine: string[] }) {
  const { shortName } = useNames();
  const rank = useLeague().game.rank?.(g, g[side]);
  const abbr = g[side];
  const score = side === 'home' ? g.homeScore : g.awayScore;
  const rec = side === 'home' ? g.homeRecord : g.awayRecord;
  const win = winner(g);
  return (
    <div className={`team-line ${win !== null && win !== abbr ? 'dim' : ''}`}>
      <Logo abbr={abbr} size={big ? 48 : 36} />
      <span className="team-line-name">
        {rank && <Text as="span" size="small" mono tone="muted">{rank}</Text>}
        <Text as="span" display size={big ? 'xLarge' : 'large'}>{shortName(abbr)}</Text>
        {mine.includes(abbr) && <MineDot />}
        {rec && <Text as="span" size="small" mono tone="muted">{rec}</Text>}
        {side === 'away' && <Text as="span" size="small" tone="muted">at</Text>}
      </span>
      <Text as="span" display size={big ? '3xLarge' : '2xLarge'} className="team-line-score">{score ?? ''}</Text>
    </div>
  );
}

/**
 * A game as a card: status, both teams with scores, the odds and how to watch. `big` for your
 * teams. `label` names it in a series or a round ("Game 3", "Dec 14").
 */
export function GameCard({ game: g, mine, big = false, label }: { game: Game; mine: string[]; big?: boolean; label?: string }) {
  return (
    <Card href={`/games/${g.id}`} interactive className={`game-card ${g.state === 'in' ? 'live' : ''}`} gap="medium">
      <Stack direction="row" justify="between" align="center" gap="small" wrap>
        {g.state === 'pre' ? (
          <Text as="span" size="small" mono tone="muted">{statusText(g)}</Text>
        ) : (
          <Tag variant={g.state === 'in' ? 'warning' : 'neutral'} pill>{g.state === 'in' ? `Live · ${g.detail}` : g.detail || 'Final'}</Tag>
        )}
        {label && <Text as="span" size="small" tone="muted">{label}</Text>}
        <GameTag game={g} />
        {g.venue && big && <Text as="span" size="small" tone="muted">{venueName(g)}</Text>}
      </Stack>
      <Stack gap="small">
        <TeamLine game={g} side="away" big={big} mine={mine} />
        <TeamLine game={g} side="home" big={big} mine={mine} />
      </Stack>
      <OddsInline game={g} />
      {big ? <WatchBlock game={g} /> : <WatchInline game={g} />}
    </Card>
  );
}

/** Games as a grid of cards; your teams' marked. `label` names each one. */
export function GameGrid<G extends Game>({ games, big = false, label }: { games: readonly G[]; big?: boolean; label?: (g: G, i: number) => string }) {
  const { teams } = useLeague().prefs.usePrefs();
  return (
    <Grid minColumnWidth="20rem" gap="large">
      {games.map((g, i) => <GameCard key={g.id} game={g} mine={teams} big={big} label={label?.(g, i)} />)}
    </Grid>
  );
}

export function FollowButton({ abbr, name }: { abbr: string; name: string }) {
  const { prefs } = useLeague();
  const { teams } = prefs.usePrefs();
  const on = teams.includes(abbr);
  return (
    <Toggle size="small" pressed={on} onPressedChange={() => prefs.toggleTeam(abbr)} aria-label={`Follow the ${name}`}>
      {on ? 'Following' : 'Follow'}
    </Toggle>
  );
}

/** Every team in a card per group, each with a follow button. Names link to the team page. */
export function TeamList() {
  const { teamGroups } = useLeague();
  return (
    <Grid minColumnWidth="19rem" gap="large">
      {teamGroups.map((grp) => (
        <Card key={grp.label} header={grp.label}>
          <Stack gap="small">
            {[...grp.teams].sort((a, b) => a.name.localeCompare(b.name)).map((t) => (
              <Stack key={t.abbr} direction="row" align="center" justify="between" gap="small">
                <Link href={`/teams/${t.abbr}`} className="plain">
                  <Stack direction="row" align="center" gap="small" as="span">
                    <Logo abbr={t.abbr} size={32} />
                    <Text as="span" weight="semibold" tone="inherit">{t.name}</Text>
                  </Stack>
                </Link>
                <FollowButton abbr={t.abbr} name={t.name} />
              </Stack>
            ))}
          </Stack>
        </Card>
      ))}
    </Grid>
  );
}
