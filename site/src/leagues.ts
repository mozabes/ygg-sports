import { SPORTS, type Sport } from '../../src/core/sports';
import type { UiLeague } from '../../src/ui/league';
import { sportSlug } from '../../src/web/sports';
import { league as mlb } from '../../../ygg-mlb/apps/web/src/league';
import { league as mls } from '../../../ygg-mls/apps/web/src/league';
import { league as nba } from '../../../ygg-nba/apps/web/src/league';
import { league as ncaaf } from '../../../ygg-ncaaf/apps/web/src/league';
import { league as nfl } from '../../../ygg-nfl/apps/web/src/league';
import { league as nhl } from '../../../ygg-nhl/apps/web/src/league';

const BY_SLUG: Record<string, UiLeague<any, any, any>> = { nfl, ncaaf, nba, mlb, nhl, mls };

export interface League {
  sport: Sport;
  league: UiLeague<any, any, any>;
  /** Its folder on this site: "/nba/". */
  base: string;
}

/** Every sport with its app's own league config, so its games read here as they do there. */
export const LEAGUES: readonly League[] = SPORTS.map((sport) => {
  const slug = sportSlug(sport);
  return { sport, league: BY_SLUG[slug]!, base: `/${slug}/` };
});
