import { addDays, easternDay } from './days';
import type { Game } from './types';

type When = Pick<Game, 'state' | 'day'>;

/** Still to be played, by the source and by the calendar: a past day's game never counts, whatever its state says. */
export const isUpcoming = (g: When, now: Date = new Date()): boolean => g.state === 'pre' && g.day >= easternDay(now);

/** Being played now. Late games run past midnight, so yesterday's still count. */
export const isLive = (g: When, now: Date = new Date()): boolean => g.state === 'in' && g.day >= addDays(easternDay(now), -1);
