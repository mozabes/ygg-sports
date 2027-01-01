import type { Sport } from '../core/sports';

/** A sport's folder inside ygg-sports: "nba". The page of them all has none. */
export const sportSlug = (sport: Pick<Sport, 'name'>) => sport.name.toLowerCase();

/**
 * Where a link to a sport goes, with no slash at the end. Inside ygg-sports (built with VITE_YGG_SPORTS) every sport
 * is a folder of the same site, so switching never leaves the app. Otherwise it's the sport's own site, or its dev
 * server when this page is on one (dev addresses have a port, the real ones don't).
 */
export function sportUrl({ name, url, devPort }: Pick<Sport, 'name' | 'url' | 'devPort'>): string {
  if (import.meta.env.VITE_YGG_SPORTS) return name === 'SPORTS' ? location.origin : `${location.origin}/${sportSlug({ name })}`;
  return location.port ? `http://${location.hostname}:${devPort}` : url;
}
