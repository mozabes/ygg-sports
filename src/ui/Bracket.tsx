/**
 * A playoff bracket: each side's rounds as columns, every matchup between the two it was fed by,
 * joined by lines, then the final. A matchup shows both teams with their seeds, the series or the
 * score, when and where its next (or last) game is and who's at home, and links to that game.
 */
import { Card, Heading, Text } from '@mozabes/ygg-ui';
import type { Bracket as BracketModel, BracketSlot, Matchup } from '../core/bracket';
import { venueName } from '../core/places';
import type { Game } from '../core/types';
import { isLive, isUpcoming } from '../core/upcoming';
import { Logo, MineDot, useNames } from './components';
import { formatShortDay, formatWeekday, startTime } from './format';
import { useLeague } from './league';
import './bracket.css';

export function Bracket<G extends Game>({ bracket }: { bracket: BracketModel<G> }) {
  const mine = useLeague().prefs.usePrefs().teams;
  return (
    <div className="bracket-wrap">
      {bracket.sides.map((side) => (
        <section key={side.name} className="bracket-side" aria-label={side.name || 'Bracket'}>
          {side.name && <Heading level={2} size="2xLarge">{side.name}</Heading>}
          <div className="bracket-scroll">
            <div className="bracket" style={{ ['--bk-rounds' as string]: side.rounds.length }}>
              {side.rounds.map((list, r) => (
                <div key={r} className={`bracket-round${bracket.reseed && unset(side.rounds[r + 1]) ? ' no-out' : ''}${bracket.reseed && unset(list) ? ' no-in' : ''}`}>
                  <Text as="h3" size="small" mono tone="muted" className="bracket-round-name">{bracket.roundNames[r]}</Text>
                  <ol className="bracket-slots">
                    {slots(list, r === side.rounds.length - 1).map(({ m, cls }, i) => (
                      <li key={m?.key ?? `empty-${i}`} className={`bracket-slot ${cls}`}>
                        {m && <MatchupCard m={m} mine={mine} />}
                      </li>
                    ))}
                  </ol>
                </div>
              ))}
            </div>
          </div>
        </section>
      ))}
      {bracket.final && (
        <section className="bracket-side" aria-label={bracket.finalName ?? 'Final'}>
          <Heading level={2} size="2xLarge">{bracket.finalName}</Heading>
          <div className="bracket-final">
            <MatchupCard m={bracket.final} mine={mine} />
          </div>
        </section>
      )}
    </div>
  );
}

/** A round with no games set yet (in a reseeding league, who meets whom isn't known). */
const unset = (list?: Matchup[]) => !!list && list.every((m) => m.games.length === 0);

/**
 * How a round's matchups sit in their column. Each pair feeds one matchup in the next round, so
 * the top of a pair draws its line down and the bottom up. When one of a pair is a bye, the other
 * takes the whole pair's height, level with the matchup it feeds, and runs straight across to it.
 */
function slots<G extends Game>(list: Matchup<G>[], last: boolean): { m?: Matchup<G>; cls: string }[] {
  if (last) return list.map((m) => ({ m, cls: '' }));
  const out: { m?: Matchup<G>; cls: string }[] = [];
  for (let i = 0; i < list.length; i += 2) {
    const pair = list.slice(i, i + 2);
    const real = pair.filter((m) => m.status !== 'bye');
    if (pair.length === 2 && real.length < 2) out.push({ m: real[0], cls: real.length ? 'is-through' : 'is-empty' });
    else pair.forEach((m, j) => out.push({ m, cls: j === 0 ? 'is-top' : 'is-bottom' }));
  }
  return out;
}

/** The game a matchup card links to and describes: the one on now, else the next, else the last. */
function focusGame<G extends Game>(m: Matchup<G>): G | undefined {
  return m.games.find((g) => isLive(g)) ?? m.games.find((g) => isUpcoming(g)) ?? m.games.at(-1);
}

export function MatchupCard<G extends Game>({ m, mine }: { m: Matchup<G>; mine: string[] }) {
  const { shortName } = useNames();
  // A bye holds its place in the bracket (and its line) but has nothing to show.
  if (m.status === 'bye') return <div className="bracket-bye" aria-hidden="true" />;
  const g = focusGame(m);
  const unset = m.games.length === 0;
  const series = m.bestOf > 1;
  const name = (t: string) => shortName(t);

  const lines: { text: string; live?: boolean }[] = [];
  if (m.status === 'projected') lines.push({ text: m.round === 0 ? 'If the season ended today' : 'Projected' });
  else if (unset) {
    if (series) lines.push({ text: `Best of ${m.bestOf}` });
  } else if (series) {
    lines.push({ text: seriesSummary(m, name) });
    const first = m.games[0]!;
    const last = m.games.at(-1)!;
    if (m.status === 'final') lines.push({ text: first.day === last.day ? formatShortDay(first.day) : `${formatShortDay(first.day)} – ${formatShortDay(last.day)}` });
    else if (g) {
      lines.push({ text: `Game ${m.games.indexOf(g) + 1} · ${when(g)}`, live: g.state === 'in' });
      lines.push({ text: where(g, name) });
    }
  } else if (g) {
    lines.push({ text: when(g), live: g.state === 'in' });
    lines.push({ text: where(g, name) });
  }

  return (
    <Card
      href={g ? `/games/${g.id}` : undefined}
      interactive={!!g}
      variant={unset ? 'dashed' : 'default'}
      gap="xSmall"
      className={`bracket-match${m.live ? ' is-live' : ''}`}
      footer={
        lines.length > 0 ? (
          <div className="bracket-foot">
            {lines.map((l, i) => (
              <Text key={i} as="span" size="small" mono tone={l.live ? 'accent' : 'muted'}>{l.text}</Text>
            ))}
          </div>
        ) : undefined
      }
    >
      {m.teams.map((s, i) => (
        <TeamLine key={s.team ?? `open-${i}`} s={s} mine={!!s.team && mine.includes(s.team)} home={!!g && !!s.team && g.home === s.team && m.status !== 'final'} name={name} />
      ))}
    </Card>
  );
}

function TeamLine({ s, mine, home, name }: { s: BracketSlot; mine: boolean; home: boolean; name: (t: string) => string }) {
  const seed = s.label ?? (s.seed !== null ? String(s.seed) : '');
  return (
    <div className={`bracket-team${s.won ? ' won' : ''}${s.lost ? ' lost' : ''}`}>
      <Text as="span" size="small" mono tone="muted" className="bracket-seed">{s.team ? seed : ''}</Text>
      {s.team ? <Logo abbr={s.team} size={24} /> : <span className="bracket-logo-empty" aria-hidden="true" />}
      <span className="bracket-name">
        {s.team ? (
          <>
            <span className="bracket-team-name">{name(s.team)}</span>
            {home && <Text as="span" size="small" mono tone="muted" title="Home"> (H)</Text>}
            {mine && <MineDot />}
          </>
        ) : (
          <Text as="span" size="small" tone="muted">{s.pending ?? 'To be decided'}</Text>
        )}
      </span>
      <span className="bracket-wins">{s.wins ?? ''}</span>
    </div>
  );
}

/** "OKC wins 4–1", "BOS leads 3–2", "Tied 1–1". */
function seriesSummary(m: Matchup, name: (t: string) => string): string {
  const [a, b] = m.teams;
  const wa = a.wins ?? 0;
  const wb = b.wins ?? 0;
  if (m.winner) return `${name(m.winner)} win ${Math.max(wa, wb)}–${Math.min(wa, wb)}`;
  if (wa === wb) return wa === 0 ? `Best of ${m.bestOf}` : `Tied ${wa}–${wb}`;
  const lead = wa > wb ? a.team! : b.team!;
  return `${name(lead)} lead ${Math.max(wa, wb)}–${Math.min(wa, wb)}`;
}

/** "Sat, Dec 19 · 11:00 AM", the live status, or how it ended. */
function when(g: Game): string {
  if (g.state === 'in') return g.detail;
  if (g.state === 'post') return `${g.detail} · ${formatShortDay(g.day)}`;
  return `${formatWeekday(g.day)}, ${formatShortDay(g.day)} · ${startTime(g.start)}`;
}

/** "Rockets at Thunder · Paycom Center". */
function where(g: Game, name: (t: string) => string): string {
  const teams = [g.away, g.home].every((t) => t && t !== 'TBD') ? `${name(g.away)} at ${name(g.home)}` : '';
  return [teams, venueName(g)].filter(Boolean).join(' · ');
}
