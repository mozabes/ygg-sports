import { Link, Navbar, Stack, Text, ThemeToggle, useIsLinkActive } from '@mozabes/ygg-ui';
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
  /**
   * `stacked` (default): a newspaper masthead, wordmark and dateline over a heavy rule, links below.
   * `bar`: one sticky bar, wordmark left, links and theme toggle right. Pair it with
   * `<SportsShell mastheadVariant="bar">`.
   */
  variant?: 'stacked' | 'bar';
  /** Small mono line beside the theme toggle (`stacked` only): today's date and the season. */
  dateline?: ReactNode;
  /** The app's `createTheme()` result (or the two functions from it). */
  theme: { isDark: () => boolean; applyTheme: (choice: ThemeChoice) => void };
}

function NavItem({ link, bar }: { link: MastheadLink; bar: boolean }) {
  const active = useIsLinkActive()(link.href, link.end);
  return (
    <Link href={link.href} className={bar ? 'nav-link' : undefined} aria-current={active ? 'page' : undefined}>
      {bar ? link.label : <Text as="span" size="small" weight="semibold" tone="inherit">{link.label}</Text>}
    </Link>
  );
}

/** The top of every page: wordmark, section links and the theme toggle. */
export function Masthead({ league, links, variant = 'stacked', dateline, theme }: MastheadProps) {
  const bar = variant === 'bar';
  const toggle = (
    <ThemeToggle target="html" defaultTheme={theme.isDark() ? 'dark' : 'light'} onChange={(t) => theme.applyTheme(t === 'light' ? 'light' : 'dark')} />
  );
  const items = links.filter((l): l is MastheadLink => !!l).map((l) => <NavItem key={l.href} link={l} bar={bar} />);

  if (bar) {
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
        actions={toggle}
      >
        {items}
      </Navbar>
    );
  }

  return (
    <Navbar
      stacked
      plainLinks
      navLabel="Main"
      brand={
        <Link href="/" className="plain">
          <Text as="span" size="5xLarge" display>
            YGG <Text as="span" size="inherit" tone="accent">{league}</Text>
          </Text>
        </Link>
      }
      actions={
        <Stack direction="row" align="center" gap="large" className="mast-actions">
          {dateline !== undefined && <Text as="span" size="small" mono>{dateline}</Text>}
          {toggle}
        </Stack>
      }
    >
      {items}
    </Navbar>
  );
}
