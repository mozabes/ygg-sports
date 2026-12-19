/** Pregame betting odds: a line for cards and rows, a table for the game page. Nothing when turned off in Settings. */
import { SimpleTable, Stack, Text } from '@mozabes/ygg-ui';
import type { Game, Odds } from '../core/types';
import { useLeague } from './league';

export const ODDS_HELP = 'The spread, moneyline and total on each game before it starts.';

/** The game's odds, or null when there are none or they are turned off. */
export function useOdds(game: Game): Odds | null {
  const { odds } = useLeague().prefs.usePrefs();
  return odds ? (game.odds ?? null) : null;
}

/** "BUF -3 · O/U 56.5", until the game starts. */
export function OddsInline({ game }: { game: Game }) {
  const o = useOdds(game);
  if (!o || game.state !== 'pre') return null;
  const text = [o.favorite, o.total !== null && `O/U ${o.total}`].filter(Boolean).join(' · ');
  return text ? <Text as="span" size="small" mono tone="muted">{text}</Text> : null;
}

/** Spread, moneyline and total for each side. Once the game starts these are the last odds before it. */
export function OddsTable({ game: g, odds: o }: { game: Game; odds: Odds }) {
  // The price goes under its number, so the table fits a phone.
  const priced = (main: string | number | null, price: string | null) => (
    <td data-align="end">
      {main ?? '–'}
      {main !== null && price && <Text as="div" size="small" mono tone="muted">{price}</Text>}
    </td>
  );
  const row = (side: 'away' | 'home', total: string | null, price: string | null) => (
    <tr>
      <td><Text as="span" size="inherit" weight="semibold">{g[side]}</Text></td>
      {priced(o[side].line, o[side].linePrice)}
      <td data-align="end">{o[side].moneyline ?? '–'}</td>
      {priced(total, price)}
    </tr>
  );
  return (
    <Stack gap="medium">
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
          {row('away', o.total === null ? null : `O ${o.total}`, o.over)}
          {row('home', o.total === null ? null : `U ${o.total}`, o.under)}
          {o.draw && (
            <tr>
              <td>Draw</td>
              <td />
              <td data-align="end">{o.draw}</td>
              <td />
            </tr>
          )}
        </tbody>
      </SimpleTable>
      <Text size="small" tone="muted">{[o.book, g.state !== 'pre' && 'last odds before the start'].filter(Boolean).join(' · ')}</Text>
    </Stack>
  );
}
