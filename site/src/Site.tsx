import { Card, Container, Grid, Link, PageHeader, SiteFooter, Stack, Text } from '@mozabes/ygg-ui';
import { SPORTS, type Sport } from '../../src/core/sports';
import { Masthead } from '../../src/ui/Masthead';
import { sportUrl } from '../../src/web/sports';
import { LOOKS } from './looks';

function SportCard({ sport }: { sport: Sport }) {
  const look = LOOKS[sport.name];
  return (
    <Card href={sportUrl(sport)} interactive className="sport" style={look?.card}>
      <Stack direction="row" gap="large" align="center">
        <img src={`${sportUrl(sport)}/favicon.svg`} alt="" width={72} height={72} />
        <div>
          <h2 className="sport-name" style={look?.title}>
            YGG <span style={{ color: look?.accent }}>{sport.name}</span>
          </h2>
          <p className="sport-text">{sport.text}</p>
        </div>
      </Stack>
    </Card>
  );
}

/** ygg-sports.mikeobrien.io: every sport on one page. */
export function Site() {
  return (
    <>
      <Masthead league="SPORTS" sportMenu={false} />
      <Container size="custom" className="page">
        <main>
          <Stack gap="3xLarge">
            <PageHeader
              title="Pick a sport"
              size="4xLarge"
              subtitle={<Text as="span" tone="muted">Games, scores, standings, and where to watch.</Text>}
            />
            <Grid minColumnWidth="min(100%, 24rem)" gap="large">
              {SPORTS.map((s) => <SportCard key={s.name} sport={s} />)}
            </Grid>
          </Stack>
        </main>
        <SiteFooter className="site-foot">
          Made by <Link href="https://mikeobrien.io">Mike O’Brien</Link> with <Link href="https://ygg-ui.mikeobrien.io/">ygg-ui</Link>.
        </SiteFooter>
      </Container>
    </>
  );
}
