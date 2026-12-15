import { Container, Link, PageHeader, Section, Stack, Text } from '@mozabes/ygg-ui';
import { useLeague } from '../league';

/** Placeholder copy, marked so it's easy to find and replace. */
function Draft({ children }: { children: string }) {
  return <Text tone="muted">[Draft] {children}</Text>;
}

/** Why the site exists, in the league's words. */
export function AboutPage() {
  const { id, about } = useLeague();
  return (
    <Stack gap="4xLarge">
      <PageHeader title="About this site" size="5xLarge" subtitle={<Text as="span" tone="muted">Why {id} exists.</Text>} />
      <Container size="small" centered={false} gutter={false}>
        <Stack gap="3xLarge">
          <Section title="Why this exists" size="medium"><Draft>{about.why}</Draft></Section>
          <Section title="Why is this so hard?" size="medium"><Draft>{about.rant}</Draft></Section>
          <Section title="What this site does about it" size="medium"><Draft>{about.does}</Draft></Section>
          <Section title="Where the data comes from" size="medium"><Text>{about.sources}</Text></Section>
          <Text tone="muted">
            Built with <Link href="https://mozabes.github.io/ygg-ui/">ygg-ui</Link>.
          </Text>
        </Stack>
      </Container>
    </Stack>
  );
}
