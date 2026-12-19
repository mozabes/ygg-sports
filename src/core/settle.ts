/** Which side of each closing line won, once a game is over. */
import type { Game, Odds } from './types';

export type Settled = 'won' | 'lost' | 'push' | null;

export interface Settlement {
  spread: { away: Settled; home: Settled };
  moneyline: { away: Settled; home: Settled; draw: Settled };
  total: { over: Settled; under: Settled };
}

/** Above zero wins, below loses, level is a push. */
const by = (n: number): Settled => (n > 0 ? 'won' : n < 0 ? 'lost' : 'push');
const is = (won: boolean): Settled => (won ? 'won' : 'lost');

/** Null until the game is over (or if it was never played). A line that wasn't offered settles as null. */
export function settle(g: Game, o: Odds): Settlement | null {
  if (g.state !== 'post' || g.homeScore === null || g.awayScore === null || /postpon|cancel/i.test(g.detail)) return null;
  const margin = g.homeScore - g.awayScore;
  // Soccer's lines are on 90 minutes. Extra time or penalties mean it was level then, so the draw
  // won; the score at 90 isn't given, so its spread and total are left alone.
  const beyond = o.draw !== null && /AET|pens|extra|shootout/i.test(g.detail);
  const at90 = beyond ? 0 : margin;

  const spread = (line: string | null, m: number): Settled => {
    const n = line === null ? NaN : /^pk$/i.test(line) ? 0 : Number(line);
    return beyond || Number.isNaN(n) ? null : by(m + n);
  };
  // Level pays the draw where there is one, and is a push where there isn't (an NFL tie).
  const money = (price: string | null, m: number): Settled => (price === null ? null : m === 0 && o.draw === null ? 'push' : is(m > 0));
  const over = beyond || o.total === null ? null : by(g.homeScore + g.awayScore - o.total);
  return {
    spread: { away: spread(o.away.line, -margin), home: spread(o.home.line, margin) },
    moneyline: { away: money(o.away.moneyline, -at90), home: money(o.home.moneyline, at90), draw: o.draw === null ? null : is(at90 === 0) },
    total: { over, under: over === 'won' ? 'lost' : over === 'lost' ? 'won' : over },
  };
}
