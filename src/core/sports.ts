/** Every sports app, in the order the menu of sports and ygg-sports show them. A new league goes here. */
export interface Sport {
  /** The wordmark's second word, and what `<Masthead league>` is given: "NFL". */
  name: string;
  /** Its own site, which also serves its icon at /favicon.svg. */
  url: string;
  /** Its web dev server's port. */
  devPort: number;
}

export const SPORTS: readonly Sport[] = [
  { name: 'NFL', url: 'https://ygg-nfl.mikeobrien.io', devPort: 5195 },
  { name: 'NCAAF', url: 'https://ygg-ncaaf.mikeobrien.io', devPort: 5198 },
  { name: 'NBA', url: 'https://ygg-nba.mikeobrien.io', devPort: 5194 },
  { name: 'MLB', url: 'https://ygg-mlb.mikeobrien.io', devPort: 5196 },
  { name: 'NHL', url: 'https://ygg-nhl.mikeobrien.io', devPort: 5197 },
  { name: 'MLS', url: 'https://ygg-mls.mikeobrien.io', devPort: 5199 },
];

/** All of them in one app: today's games in every sport, and each sport's app in a folder. */
export const ALL_SPORTS = { name: 'SPORTS', url: 'https://ygg-sports.mikeobrien.io', devPort: 5208 };
