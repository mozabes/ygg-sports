/** Every sports app, in the order the menu of sports and the ygg-sports site show them. A new league goes here. */
export interface Sport {
  /** The wordmark's second word, and what `<Masthead league>` is given: "NFL". */
  name: string;
  /** Its own site, which also serves its icon at /favicon.svg. */
  url: string;
  /** Its web dev server's port. */
  devPort: number;
  /** One plain line for the ygg-sports site. */
  text: string;
}

export const SPORTS: readonly Sport[] = [
  { name: 'NFL', url: 'https://ygg-nfl.mikeobrien.io', devPort: 5195, text: 'Football, week by week, with the playoff picture.' },
  { name: 'NCAAF', url: 'https://ygg-ncaaf.mikeobrien.io', devPort: 5198, text: 'College football, with the rankings, bowls, and playoff.' },
  { name: 'NBA', url: 'https://ygg-nba.mikeobrien.io', devPort: 5194, text: 'Basketball: tonight’s games, standings, and highlights.' },
  { name: 'MLB', url: 'https://ygg-mlb.mikeobrien.io', devPort: 5196, text: 'Baseball, day by day, through the World Series.' },
  { name: 'NHL', url: 'https://ygg-nhl.mikeobrien.io', devPort: 5197, text: 'Hockey: tonight’s games, standings, and highlights.' },
  { name: 'MLS', url: 'https://ygg-mls.mikeobrien.io', devPort: 5199, text: 'Soccer: matches, standings, and the playoffs.' },
];

/** The page that links to them all. */
export const ALL_SPORTS = { url: 'https://ygg-sports.mikeobrien.io', devPort: 5208 };
