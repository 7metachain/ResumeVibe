import { HolidayUtil, Solar } from 'lunar-javascript';

/** 公历日下方展示：法定节假日名 + 当日节气（lunar-javascript）。 */
export function calendarDayLabels(year: number, month: number, day: number): string[] {
  const lines: string[] = [];
  try {
    const holiday = HolidayUtil.getHoliday(year, month, day);
    if (holiday) lines.push(String(holiday));
  } catch {
    /* ignore */
  }
  try {
    const solar = Solar.fromYmd(year, month, day);
    const jq = solar.getLunar().getJieQi();
    if (jq) lines.push(String(jq));
  } catch {
    /* ignore */
  }
  return lines;
}
