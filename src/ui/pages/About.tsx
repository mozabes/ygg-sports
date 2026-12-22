import type { ReactNode } from 'react';
import { Container, Link, PageHeader, Section, Stack, Text } from '@mozabes/ygg-ui';
import { useStatus } from '../api';
import { useLeague } from '../league';

const stamp = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });

/** "Last updated Dec 19, 10:32 AM CST": when the server last heard from ESPN. Nothing until it has. */
function LastUpdated() {
  const at = useStatus().data?.updatedAt;
  return at ? <Text tone="muted">Last updated <time dateTime={at}>{stamp.format(new Date(at))}</time>.</Text> : null;
}

/** The page's sections, for an app that lays them out its own way. The times are the scheduler's (server/league.ts). */
export function useAboutSections(): { title: string; body: ReactNode }[] {
  const { id, about, watch } = useLeague();
  return [
    {
      title: 'Why this exists',
      body: (
        <Stack gap="large">
          <Text>
            I built this originally because it was impossible to find out what channel or streaming service games were
            on. I wanted to go to one site and see what all of tonight’s games were and where I could watch them. That
            naturally led to adding game logs, standings, highlights, stadium and location data, and more.
          </Text>
          <Text>
            <Link href="/settings">Pick your teams</Link>
            {watch.markets.length > 0 ? ', say where you live and what you pay for,' : ' and say what you pay for,'} and it shows
            you where to watch every game.
          </Text>
          <Text>
            Sites like ESPN, the league sites and Google’s search widgets are horrible to use, waste the most valuable
            screen real estate on articles no one will read, and are littered with ads.
          </Text>
          <Text>
            This site will <strong>always</strong> remain ad free.
          </Text>
          <Text>
            Eventually I decided to add betting odds. I’m a non-gambler myself, but many of my friends do gamble, so it
            made sense to add it to get them using and testing the product. If you’re like me and couldn’t care less
            about the odds, <Link href="/settings#odds">turn them off in Settings</Link> and they’re gone site-wide.
          </Text>
          <Text>
            Hope you enjoy the product. If you have feedback or want to make a change, all of this code is open source{' '}
            <Link href={`https://github.com/mozabes/${id}`} target="_blank">on GitHub</Link>. Feel free to open an issue
            or a pull request and I may take a look.
          </Text>
        </Stack>
      ),
    },
    {
      title: 'Where the data comes from',
      body: (
        <Stack gap="large">
          <Text>{about.sources}</Text>
          <Text>
            Betting odds come from ESPN too, and are usually DraftKings’ lines. You see the latest line before a game and
            the closing line once it’s over.
          </Text>
          <Text>
            Scores update every 30 seconds while games are on. Odds and TV listings update every 10 minutes on game days
            until the last game starts, and every hour the rest of the time. The wider schedule and the standings update
            every 3 hours, and standings also update when a game ends. New highlights are checked for every 10 minutes.
          </Text>
          <LastUpdated />
        </Stack>
      ),
    },
  ];
}

/** Why the site exists and where its data comes from, in the league's words. */
export function AboutPage() {
  return (
    <Stack gap="3xLarge">
      <PageHeader title="About this site" size="4xLarge" />
      <Container size="small" centered={false} gutter={false}>
        <Stack gap="3xLarge">
          {useAboutSections().map((s) => <Section key={s.title} title={s.title} size="medium">{s.body}</Section>)}
          <Text tone="muted">
            Built with <Link href="https://ygg-ui.mikeobrien.io/">ygg-ui</Link>.
          </Text>
        </Stack>
      </Container>
    </Stack>
  );
}
