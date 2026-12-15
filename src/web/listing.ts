import type { WatchBroadcast as Broadcast } from '../core/watch';

const names = (list: Broadcast[]) => [...new Set(list.map((b) => b.name))].join(' · ');

/** What the source lists, unresolved: "Prime Video", or "NYR: MSG / BOS: NESN". */
export function listing(game: { home: string; away: string; broadcasts: Broadcast[] }): { national: string; local: string } {
  const national = names(game.broadcasts.filter((b) => b.scope === 'national'));
  const away = names(game.broadcasts.filter((b) => b.scope === 'away'));
  const home = names(game.broadcasts.filter((b) => b.scope === 'home'));
  const local = [away && `${game.away}: ${away}`, home && `${game.home}: ${home}`].filter(Boolean).join(' / ');
  return { national, local };
}
