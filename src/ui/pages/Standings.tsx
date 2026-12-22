import { useState } from 'react';
import { Card, EmptyState, Grid, Heading, Link, SimpleTable, Stack, Text, Toggle, VisuallyHidden } from '@mozabes/ygg-ui';
import type { StandingBase } from '../../core/types';
import { useStandings } from '../api';
import { Logo, MineDot, useNames } from '../components';
import { useLeague, type StandingsTable } from '../league';

function Table({ table, mine }: { table: StandingsTable<StandingBase>; mine: string[] }) {
  const { standings: cfg } = useLeague();
  const { team } = useNames();
  return (
    <Card header={table.title} className={`standings-card ${cfg.compact ? 'compact' : ''}`}>
      <SimpleTable bordered={false} header="rule" verticalAlign="middle" mono stickyColumn>
        <thead>
          <tr>
            <th>
              <Stack direction="row" align="center" gap="small" as="span">
                {cfg.rank && <span className="seed">#</span>}
                Team
              </Stack>
            </th>
            {cfg.columns.map((c) => (
              <th key={c.label} data-align="end">{c.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((s, i) => {
            const t = team(s.team);
            const rank = cfg.rank === 'seed' ? s.seed : cfg.rank === 'place' ? i + 1 : null;
            return (
              // The whole row opens the team; the name is the real link for keyboards and screen readers.
              <tr
                key={s.team}
                data-highlight={mine.includes(s.team) || undefined}
                data-break={table.cut === i + 1 ? 'strong' : table.dashed === i + 1 ? 'dashed' : undefined}
              >
                <td>
                  <Stack direction="row" align="center" gap="small">
                    {rank !== null && <Text as="span" size="xSmall" tone="faint" className="seed">{rank}</Text>}
                    <Logo abbr={s.team} size={28} />
                    <Link href={`/teams/${s.team}`} data-row-link className="plain" aria-label={cfg.compact ? t?.name : undefined}>
                      <Text as="span" size="small" weight="semibold" tone="inherit">{cfg.compact && <span className="on-phone">{s.team}</span>}
                        <span className={cfg.compact ? 'off-phone' : undefined}>{t ? (cfg.teamLabel === 'city' ? t.city || t.name : t.name) : s.team}</span>
                      </Text>
                    </Link>
                    {cfg.badge?.(s)}
                    {mine.includes(s.team) && <MineDot />}
                  </Stack>
                </td>
                {cfg.columns.map((c) => (
                  <td key={c.label} data-align="end">
                    {c.strong ? <Text as="span" size="inherit" weight="semibold" tone="strong">{c.value(s, table)}</Text> : c.value(s, table)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </SimpleTable>
    </Card>
  );
}

/** The standings: the league's sections of tables, a view toggle if it has views, and its legend. */
export function StandingsPage() {
  const { standings: cfg, prefs } = useLeague();
  const { data, isPending, error } = useStandings();
  const { teams } = prefs.usePrefs();
  const [view, setView] = useState(cfg.views?.[0]?.id ?? '');
  const rows = data?.rows ?? [];
  const sections = rows.length > 0 ? cfg.sections(rows, view) : [];
  return (
    <Stack gap="3xLarge">
      {/* The nav already says where you are; the heading is for screen readers. */}
      <VisuallyHidden as="h1">Standings</VisuallyHidden>
      {cfg.views && cfg.views.length > 1 && (
        <Stack direction="row" gap="small" role="group" aria-label="Standings view">
          {cfg.views.map((v) => (
            <Toggle key={v.id} pressed={view === v.id} onPressedChange={() => setView(v.id)}>
              {v.label}
            </Toggle>
          ))}
        </Stack>
      )}
      {isPending && <Text tone="muted">Loading…</Text>}
      {error && <EmptyState title="Couldn’t load standings" />}
      {data && rows.length === 0 && <EmptyState title="No standings yet" description="The server saves them after its first sync." />}
      {sections.length > 0 && (
        <>
          <Grid minColumnWidth={cfg.minSectionWidth ?? '100%'} gap="3xLarge">
            {sections.map((sec, k) => (
              <Stack key={sec.title ?? k} gap="medium">
                {sec.title && <Heading level={2} size="3xLarge">{sec.title}</Heading>}
                <Stack gap="large">
                  {sec.tables.map((t, j) => (
                    <Table key={t.title ?? j} table={t} mine={teams} />
                  ))}
                </Stack>
              </Stack>
            ))}
          </Grid>
          <Text size="small" tone="muted" className="narrow-copy">
            {cfg.footnote(view)} <MineDot /> teams you follow.
          </Text>
        </>
      )}
    </Stack>
  );
}
