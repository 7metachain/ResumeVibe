declare module 'lunar-javascript' {
  export class Solar {
    static fromYmd(year: number, month: number, day: number): Solar;
    getLunar(): { getJieQi(): string };
  }
  export class HolidayUtil {
    static getHoliday(year: number, month: number, day: number): string | null;
  }
}
