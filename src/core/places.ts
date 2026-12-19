/** Where a stadium is, written one way for every league: "Austin, TX", "Bayamon, Puerto Rico". */
import type { Game } from './types';

const STATES = 'Alabama AL,Alaska AK,Arizona AZ,Arkansas AR,California CA,Colorado CO,Connecticut CT,Delaware DE,District of Columbia DC,Florida FL,Georgia GA,Hawaii HI,Idaho ID,Illinois IL,Indiana IN,Iowa IA,Kansas KS,Kentucky KY,Louisiana LA,Maine ME,Maryland MD,Massachusetts MA,Michigan MI,Minnesota MN,Mississippi MS,Missouri MO,Montana MT,Nebraska NE,Nevada NV,New Hampshire NH,New Jersey NJ,New Mexico NM,New York NY,North Carolina NC,North Dakota ND,Ohio OH,Oklahoma OK,Oregon OR,Pennsylvania PA,Rhode Island RI,South Carolina SC,South Dakota SD,Tennessee TN,Texas TX,Utah UT,Vermont VT,Virginia VA,Washington WA,West Virginia WV,Wisconsin WI,Wyoming WY,Alberta AB,British Columbia BC,Manitoba MB,Ontario ON,Quebec QC';
const SHORT = new Map(STATES.split(',').map((s) => [s.slice(0, -3), s.slice(-2)]));

/**
 * The source gives "Austin" + "TX" (most leagues), "Milwaukee" + "Wisconsin" (MLB) or
 * "Chester, Pennsylvania" (MLS). Outside the US, a city with no state or province gets its country.
 */
export function placeName(a?: { city?: string; state?: string; country?: string } | null): string | null {
  if (!a?.city) return null;
  const [city, inCity] = a.city.split(/,\s*/);
  const state = a.state || inCity;
  const region = state ? (SHORT.get(state) ?? state) : a.country && a.country !== 'USA' ? a.country : null;
  return [city, region].filter(Boolean).join(', ');
}

/** "DKR-Texas Memorial Stadium, Austin, TX"; null when the stadium isn't known. */
export const venueName = (g: Pick<Game, 'venue' | 'place'>): string | null => (g.venue ? [g.venue, g.place].filter(Boolean).join(', ') : null);
