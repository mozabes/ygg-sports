import { Link, Navbar, Text, useIsLinkActive } from '@mozabes/ygg-ui';
import type { ReactNode } from 'react';
import { SportMenu } from './SportMenu';

export interface MastheadLink {
  href: string;
  label: ReactNode;
  /** Active only on an exact match (the home link). */
  end?: boolean;
}

export interface MastheadProps {
  /** The wordmark's second word, in the accent colour: "NBA". Also marks the current sport in the menu of sports. */
  league: string;
  /** The sport's icon at the end of the bar, which opens the list of sports. Off on the ygg-sports site, whose page is that list. */
  sportMenu?: boolean;
  /** Section links. `false`/`null` entries are skipped, for links that come and go (Cup, Postseason). */
  links?: (MastheadLink | false | null | undefined)[];
}

function NavItem({ link }: { link: MastheadLink }) {
  const active = useIsLinkActive()(link.href, link.end);
  return (
    <Link href={link.href} className="nav-link" aria-current={active ? 'page' : undefined}>
      {link.label}
    </Link>
  );
}

/** The top of every page: one sticky bar, wordmark left, section links and the menu of sports right. The theme is chosen in Settings. */
export function Masthead({ league, sportMenu = true, links = [] }: MastheadProps) {
  return (
    <Navbar
      contained="custom"
      sticky
      plainLinks
      wrapLinks={links.length > 0}
      linksAlign="end"
      navLabel="Main"
      brand={
        <Link href="/" className="wordmark">
          YGG <Text as="span" size="inherit" tone="accent">{league}</Text>
        </Link>
      }
      actions={sportMenu && <SportMenu current={league} />}
    >
      {links.filter((l): l is MastheadLink => !!l).map((l) => <NavItem key={l.href} link={l} />)}
    </Navbar>
  );
}
