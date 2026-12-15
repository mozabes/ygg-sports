/**
 * Where to watch, the parts every league shares: the shapes, and the resolver for leagues whose
 * out-of-market package carries every game that is neither local nor a national exclusive (NBA
 * League Pass, MLB.TV, ESPN+ for the NHL). The NFL's regional Sunday model has its own resolver.
 */

export interface WatchBroadcast {
  name: string;
  scope: 'national' | 'home' | 'away';
}

/** What the viewer has told us. Kept in the browser, never on the server. */
export interface WatchPrefs<S extends string = string> {
  market: string | null;
  services: S[];
}

export interface WatchOption<S extends string = string> {
  /** What to show: the broadcaster's name, or the out-of-market package. */
  label: string;
  service: S;
  /** Why it applies: "National", "Local", "Out of market". */
  note: string;
}

export interface WatchResult<S extends string = string> {
  /** watch: you can see it. maybe: nothing posted yet, but the package probably works. none: not with your services. */
  status: 'watch' | 'maybe' | 'none';
  options: WatchOption<S>[];
  /** Broadcasts that apply to you but need a service you don't have. */
  elsewhere: string[];
  /** One plain sentence for the card. */
  note: string;
}

export interface WatchGame {
  home: string;
  away: string;
  broadcasts: WatchBroadcast[];
  /** 3 is the postseason (ESPN's numbering). */
  seasonType?: number;
}

/** A league's rules for resolvePassWatch. */
export interface PassRules<S extends string> {
  classify(name: string): { services: S[]; exclusive: boolean; pass?: boolean };
  teamsInMarket(market: string | null): readonly string[];
  /** The out-of-market package's service id and its short name ("League Pass"). */
  pass: S;
  passLabel: string;
  /** Every postseason game is national-only (MLB). */
  postseasonExclusive?: boolean;
}

/**
 * Resolves how this viewer can watch a game. The rules, simplified from the real ones:
 * - national broadcasts apply everywhere; the exclusive ones black the game out on the out-of-market package;
 * - a home or away broadcast applies only inside that team's market;
 * - the out-of-market package carries every game that is neither national-exclusive nor local to you.
 *   Some sources list the package itself as a broadcast; rules flag those `pass` and they're skipped.
 */
export function resolvePassWatch<S extends string>(game: WatchGame, prefs: WatchPrefs<S>, rules: PassRules<S>): WatchResult<S> {
  const { pass, passLabel } = rules;
  const local = rules.teamsInMarket(prefs.market);
  const inHome = local.includes(game.home);
  const inAway = local.includes(game.away);
  const has = (s: S) => prefs.services.includes(s);

  const options: WatchOption<S>[] = [];
  const elsewhere: string[] = [];
  let exclusive = Boolean(rules.postseasonExclusive) && game.seasonType === 3;

  const listed = game.broadcasts.filter((b) => !rules.classify(b.name).pass);
  const applies = listed.filter(
    (b) => b.scope === 'national' || (b.scope === 'home' && inHome) || (b.scope === 'away' && inAway),
  );
  for (const b of applies) {
    const c = rules.classify(b.name);
    if (b.scope === 'national' && c.exclusive) exclusive = true;
    const svc = c.services.find(has);
    if (svc) options.push({ label: b.name, service: svc, note: b.scope === 'national' ? 'National' : 'Local' });
    else elsewhere.push(b.name);
  }

  const passOk = has(pass) && !exclusive && !inHome && !inAway;
  if (passOk) options.push({ label: passLabel, service: pass, note: 'Out of market' });

  if (game.broadcasts.length === 0) {
    return {
      status: passOk ? 'maybe' : 'none',
      options,
      elsewhere,
      note: passOk ? `Broadcasts aren’t posted yet. ${passLabel}, unless it turns out to be national.` : 'Broadcasts aren’t posted yet.',
    };
  }

  if (options.length > 0) {
    const first = options[0]!;
    const note =
      first.service === pass && first.note === 'Out of market'
        ? `Out of your market, so it’s on ${passLabel}.`
        : first.note === 'Local'
          ? `Local to you, so it’s blacked out on ${passLabel}.`
          : 'National broadcast.';
    return { status: 'watch', options, elsewhere, note };
  }

  let note = 'Not on any of your services.';
  if (exclusive) note = `National exclusive on ${applies.filter((b) => b.scope === 'national').map((b) => b.name).join(' / ')}.`;
  else if (inHome || inAway) note = `Local to you, so it’s blacked out on ${passLabel}.`;
  return { status: 'none', options, elsewhere, note };
}

/** A league's rules for resolveListedWatch. */
export interface ListedRules<S extends string> {
  classify(name: string): { services: S[] };
  /** A service that carries every game, listed or not (MLS: Apple TV). */
  everyGame?: { service: S; label: string };
}

/**
 * Resolves how this viewer can watch a game in a league with no out-of-market package or
 * blackouts (college football, MLS): every listed broadcast is open to anyone with a service that
 * carries it, and a league-wide service, if there is one, carries the rest.
 */
export function resolveListedWatch<S extends string>(game: WatchGame, prefs: WatchPrefs<S>, rules: ListedRules<S>): WatchResult<S> {
  const has = (s: S) => prefs.services.includes(s);
  const options: WatchOption<S>[] = [];
  const elsewhere: string[] = [];
  for (const b of game.broadcasts) {
    const svc = rules.classify(b.name).services.find(has);
    if (svc) options.push({ label: b.name, service: svc, note: b.scope === 'national' ? 'National' : 'Local' });
    else elsewhere.push(b.name);
  }
  const every = rules.everyGame;
  if (every && has(every.service) && !options.some((o) => o.service === every.service)) {
    options.push({ label: every.label, service: every.service, note: 'Every game' });
  }
  if (game.broadcasts.length === 0) {
    return {
      status: options.length > 0 ? 'maybe' : 'none',
      options,
      elsewhere,
      note: options.length > 0 ? `Broadcasts aren’t posted yet, but every game is on ${every!.label}.` : 'Broadcasts aren’t posted yet.',
    };
  }
  if (options.length > 0) return { status: 'watch', options, elsewhere, note: `On ${options.map((o) => o.label).join(' and ')}.` };
  return { status: 'none', options, elsewhere, note: 'Not on any of your services.' };
}
