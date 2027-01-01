import { Button, Dropdown, Menu, MenuDivider, MenuItem } from '@mozabes/ygg-ui';
import { ALL_SPORTS, SPORTS } from '../core/sports';
import { sportUrl } from '../web/sports';

const icon = (sport: { url: string; devPort: number }) => `${sportUrl(sport)}/favicon.svg`;

/** A row of the menu. The Navbar styles every link in it as a section link, so these set their own look. */
function SportItem({ name, sport, current }: { name: string; sport: { url: string; devPort: number }; current?: boolean }) {
  return (
    <MenuItem
      href={sportUrl(sport)}
      label={name}
      prefix={<img src={icon(sport)} alt="" width={28} height={28} loading="lazy" />}
      aria-current={current ? 'page' : undefined}
      style={{
        gap: 14,
        paddingBlock: 10,
        fontSize: 16,
        fontWeight: current ? 700 : 500,
        color: current ? 'var(--ygg-text-accent)' : 'var(--ygg-text-strong)',
        textDecoration: 'none',
      }}
    />
  );
}

/** The current sport's icon, at the end of the bar: opens the list of sports. */
export function SportMenu({ current }: { current: string }) {
  return (
    <Dropdown
      placement="bottom-end"
      distance={12}
      trigger={
        <Button circle variant="text" aria-label="Switch sport">
          {/* The page's own icon, so it's there at once. */}
          <img src="/favicon.svg" alt="" width={28} height={28} style={{ display: 'block' }} />
        </Button>
      }
    >
      <Menu style={{ minWidth: '13rem' }}>
        {SPORTS.map((s) => (
          <SportItem key={s.name} name={s.name} sport={s} current={s.name === current} />
        ))}
        <MenuDivider />
        <SportItem name="All sports" sport={ALL_SPORTS} />
      </Menu>
    </Dropdown>
  );
}
