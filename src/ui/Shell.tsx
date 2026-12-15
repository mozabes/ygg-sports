import { BrowserRouter, Link as RouterLink, useLocation } from 'react-router';
import { Container, Link, LinkProvider, matchHref, SiteFooter, Stack, Text, type LinkComponentProps } from '@mozabes/ygg-ui';
import type { ReactNode } from 'react';

/** ygg-ui renders every internal link (Link, Button href, Card href) through the router. */
function AppLink({ href, download, ...rest }: LinkComponentProps) {
  // Downloads are plain anchors (ygg-ui never routes them); react-router's Link has no `download`.
  if (download) return <a href={href} download={download === true ? '' : download} {...rest} />;
  return <RouterLink to={href} {...rest} />;
}

function Routing({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return (
    <LinkProvider component={AppLink} isActive={(href, end) => matchHref(pathname, href, end)}>
      {children}
    </LinkProvider>
  );
}

/** The one-line footer every app ends with. */
export function SportsFooter({ highlightsFrom }: { highlightsFrom: string }) {
  return (
    <SiteFooter
      className="site-foot"
      end={
        <Stack direction="row" gap="large" wrap as="span" className="foot-end">
          <Text as="span" size="inherit" tone="muted">Data from ESPN · Highlights from {highlightsFrom} on YouTube</Text>
          <Link href="/about">About this site</Link>
        </Stack>
      }
    >
      Made by <Link href="https://mikeobrien.io">Mike O’Brien</Link> with <Link href="https://mozabes.github.io/ygg-ui/">ygg-ui</Link>.
    </SiteFooter>
  );
}

export interface SportsShellProps {
  /** The app's `<Masthead>`. */
  masthead: ReactNode;
  /** A `bar` masthead runs the full width above the page column (and sticks); a `stacked` one sits in it. */
  mastheadVariant?: 'stacked' | 'bar';
  /** Who the highlights come from, in the footer: "the NBA", "MLB". */
  highlightsFrom: string;
  /** The app's `<Routes>`. */
  children: ReactNode;
}

/** Router, routed links, the page column, the masthead, `<main>` and the footer. */
export function SportsShell({ masthead, mastheadVariant = 'stacked', highlightsFrom, children }: SportsShellProps) {
  const bar = mastheadVariant === 'bar';
  return (
    <BrowserRouter>
      <Routing>
        {bar && masthead}
        <Container size="custom" className="page">
          {!bar && masthead}
          <main>{children}</main>
          <SportsFooter highlightsFrom={highlightsFrom} />
        </Container>
      </Routing>
    </BrowserRouter>
  );
}
