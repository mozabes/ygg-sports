import { Link, Navbar, Text, ThemeToggle, useIsLinkActive } from '@mozabes/ygg-ui';
import type { ReactNode } from 'react';
import type { ThemeChoice } from '../web/theme';

export interface MastheadLink {
  href: string;
  label: ReactNode;
  /** Active only on an exact match (the home link). */
  end?: boolean;
}

export interface MastheadProps {
  /** The wordmark's second word, in the accent colour: "NBA". */
  league: string;
  /** Section links. `false`/`null` entries are skipped, for links that come and go (Cup, Postseason). */
  links: (MastheadLink | false | null | undefined)[];
  /** The app's `createTheme()` result (or the two functions from it). */
  theme: { isDark: () => boolean; applyTheme: (choice: ThemeChoice) => void };
}

function NavItem({ link }: { link: MastheadLink }) {
  const active = useIsLinkActive()(link.href, link.end);
  return (
    <Link href={link.href} className="nav-link" aria-current={active ? 'page' : undefined}>
      {link.label}
    </Link>
  );
}

/** The top of every page: one sticky bar, wordmark left, section links and the theme toggle right. */
export function Masthead({ league, links, theme }: MastheadProps) {
  return (
    <Navbar
      contained="custom"
      sticky
      plainLinks
      wrapLinks
      linksAlign="end"
      navLabel="Main"
      brand={
        <Link href="/" className="wordmark">
          YGG <Text as="span" size="inherit" tone="accent">{league}</Text>
        </Link>
      }
      actions={
        <ThemeToggle target="html" defaultTheme={theme.isDark() ? 'dark' : 'light'} onChange={(t) => theme.applyTheme(t === 'light' ? 'light' : 'dark')} />
      }
    >
      {links.filter((l): l is MastheadLink => !!l).map((l) => <NavItem key={l.href} link={l} />)}
    </Navbar>
  );
}
