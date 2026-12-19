import { Checkbox, Container, Grid, PageHeader, Section, Select, Stack, Switch, Text, Toggle } from '@mozabes/ygg-ui';
import { THEME_CHOICES } from '../../web/theme';
import { TeamList } from '../components';
import { useLeague } from '../league';
import { ODDS_HELP } from '../odds';

/** Followed teams, TV market, services, odds and theme, saved in this browser. */
export function SettingsPage() {
  const { prefs: store, watch, theme: themes } = useLeague();
  const prefs = store.usePrefs();
  const theme = themes.useTheme();

  return (
    <Stack gap="3xLarge">
      <PageHeader title="Settings" size="5xLarge" subtitle={<Text as="span" tone="muted">Saved in this browser only. No account needed.</Text>} />

      <Section title="Teams you follow" divider="heavy">
        <TeamList />
      </Section>

      {watch.markets.length > 0 && (
        <Section title="Where you watch from" divider="heavy">
          <Container size="xSmall" centered={false} gutter={false}>
            <Select label="TV market" helpText={watch.marketHelp} value={prefs.market ?? ''} onChange={(e) => store.setPrefs({ market: e.currentTarget.value || null })}>
              <option value="">Outside every team’s market</option>
              {watch.markets.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </Select>
          </Container>
        </Section>
      )}

      <Section title="What you have" divider="heavy">
        <Grid minColumnWidth="18rem" gap="large">
          {watch.services.map((s) => (
            <Checkbox key={s.id} label={s.label} helpText={s.help} checked={prefs.services.includes(s.id)} onChange={() => store.toggleService(s.id)} />
          ))}
        </Grid>
      </Section>

      <Section id="odds" title="Betting odds" divider="heavy">
        <Switch label="Show betting odds" helpText={ODDS_HELP} checked={prefs.odds} onChange={(e) => store.setPrefs({ odds: e.currentTarget.checked })} />
      </Section>

      <Section title="Theme" divider="heavy">
        <Stack direction="row" gap="small" wrap role="group" aria-label="Theme">
          {THEME_CHOICES.map((o) => (
            <Toggle key={o.value} pressed={theme === o.value} onPressedChange={() => themes.applyTheme(o.value)}>
              {o.label}
            </Toggle>
          ))}
        </Stack>
      </Section>
    </Stack>
  );
}
