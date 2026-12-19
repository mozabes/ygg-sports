/** Betting odds, pregame and closing: a line for cards and rows, a table for the game page. Nothing when turned off in Settings. */
import { SimpleTable, Stack, Text } from '@mozabes/ygg-ui';
import { settle, type Settled } from '../core/settle';
import type { Game, Odds } from '../core/types';
import { useLeague } from './league';

export const ODDS_HELP = 'The spread, moneyline and total before each game, and the closing line once it’s over.';

/** The game's odds, or null when there are none or they are turned off. */
export function useOdds(game: Game): Odds | null {
  const { odds } = useLeague().prefs.usePrefs();
  return odds ? (game.odds ?? null) : null;
}

/** "BUF -3 · O/U 56.5" before a game, "Closed BUF -3 · O/U 56.5" after it. Nothing while it is on. */
export function OddsInline({ game }: { game: Game }) {
  const o = useOdds(game);
  if (!o || game.state === 'in') return null;
  const text = [o.favorite, o.total !== null && `O/U ${o.total}`].filter(Boolean).join(' · ');
  return text ? <Text as="span" size="small" mono tone="muted">{game.state === 'post' && 'Closed '}{text}</Text> : null;
}

export const oddsTitle = (g: Game) => (g.state === 'post' ? 'Closing odds' : 'Pregame odds');

/** "TENN by 7 · total 51", to set against the line. */
function result(g: Game): string | null {
  if (g.state !== 'post' || g.homeScore === null || g.awayScore === null) return null;
  const by = g.homeScore - g.awayScore;
  return `${by === 0 ? 'Level' : `${by > 0 ? g.home : g.away} by ${Math.abs(by)}`} · total ${g.homeScore + g.awayScore}`;
}

/** A line, green if it won, red if it lost; plain for a push or before the game is over. */
function Line({ children, settled }: { children: string; settled: Settled | undefined }) {
  const tone = settled === 'won' ? 'success' : settled === 'lost' ? 'danger' : 'inherit';
  return <Text as="span" size="inherit" tone={tone} title={settled ?? undefined}>{children}</Text>;
}

/** Spread, moneyline and total for each side. Once the game is over, the result and which lines won. */
export function OddsTable({ game: g, odds: o }: { game: Game; odds: Odds }) {
  // The price goes under its number, so the table fits a phone.
  const priced = (main: string | null, price: string | null, settled: Settled | undefined) => (
    <td data-align="end">
      {main === null ? '–' : <Line settled={settled}>{main}</Line>}
      {main !== null && price && <Text as="div" size="small" mono tone="muted">{price}</Text>}
    </td>
  );
  const won = settle(g, o);
  const money = (side: 'away' | 'home' | 'draw', price: string | null) => (
    <td data-align="end">{price === null ? '–' : <Line settled={won?.moneyline[side]}>{price}</Line>}</td>
  );
  const row = (side: 'away' | 'home', total: string | null, price: string | null, settled: Settled | undefined) => (
    <tr>
      <td><Text as="span" size="inherit" weight="semibold">{g[side]}</Text></td>
      {priced(o[side].line, o[side].linePrice, won?.spread[side])}
      {money(side, o[side].moneyline)}
      {priced(total, price, settled)}
    </tr>
  );
  const final = result(g);
  return (
    <Stack gap="medium">
      {final && <Text><Text as="span" tone="muted">Result: </Text>{final}</Text>}
      <SimpleTable bordered={false} header="rule" verticalAlign="middle" mono>
        <thead>
          <tr>
            <th>Team</th>
            <th data-align="end">Spread</th>
            <th data-align="end">Money</th>
            <th data-align="end">Total</th>
          </tr>
        </thead>
        <tbody>
          {row('away', o.total === null ? null : `O ${o.total}`, o.over, won?.total.over)}
          {row('home', o.total === null ? null : `U ${o.total}`, o.under, won?.total.under)}
          {o.draw && (
            <tr>
              <td>Draw</td>
              <td />
              {money('draw', o.draw)}
              <td />
            </tr>
          )}
        </tbody>
      </SimpleTable>
      <Text size="small" tone="muted">{[o.book, g.state === 'in' && 'last odds before the start'].filter(Boolean).join(' · ')}</Text>
    </Stack>
  );
}
