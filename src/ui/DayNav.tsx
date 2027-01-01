import { Button, DatePicker, Stack } from '@mozabes/ygg-ui';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { addDays } from '../core/days';

export interface DayNavProps {
  /** The day showing, YYYY-MM-DD. */
  day: string;
  /** Today (Eastern), which links to "/" rather than "/day/…". */
  today: string;
  /** A button's text: "Sat Dec 12". */
  label: (day: string) => ReactNode;
}

/** The day before, this day and the day after, and a calendar for any other, for a Day page header. On a phone the calendar gets a row of its own. */
export function DayNav({ day, today, label }: DayNavProps) {
  const navigate = useNavigate();
  const href = (d: string) => (d === today ? '/' : `/day/${d}`);
  return (
    <Stack as="nav" direction="row" gap="small" wrap aria-label="Days" className="day-nav">
      {/* Keyed by slot, not date: the middle button stays one node, so its colour never fades across. */}
      {[addDays(day, -1), day, addDays(day, 1)].map((d, i) => (
        <Button key={i} href={href(d)} variant={d === day ? 'primary' : 'default'} aria-current={d === day ? 'page' : undefined}>
          {label(d)}
        </Button>
      ))}
      <div className="day-pick">
        <DatePicker aria-label="Pick a day" value={day} onChange={(d) => d && navigate(href(d))} />
      </div>
    </Stack>
  );
}
