import { describe, expect, it } from 'vitest';
import {
  addDays,
  addMonths,
  berlinOffsetMinutes,
  berlinToEpoch,
  diffDays,
  formatDate,
  formatDuration,
  isValidISODate,
  startOfWeek,
  weekdayOf,
  zonedParts,
} from '../src/domain/dates';
import { countSchoolDays, dayInfo, easterSunday, firstSchoolDayAfter, holidayCountdown, isoWeek, monthGrid, publicHolidaysMV } from '../src/domain/calendar';
import { breaks, daySlots, liveStatus, nextLessonDate, weeklyTimeBySubject, type TimetableContext } from '../src/domain/timetable';
import { DEFAULT_PERIODS, OFFICIAL_HOLIDAYS_MV, seedLessons } from '../src/domain/seed';
import type { LessonChange, Settings } from '../src/domain/types';

const H = 3_600_000;
const D = 24 * H;

describe('Datum & Zeitzone Europe/Berlin', () => {
  it('Winterzeit (MEZ, UTC+1) und Sommerzeit (MESZ, UTC+2)', () => {
    expect(berlinToEpoch('2026-11-30', '08:15')).toBe(Date.UTC(2026, 10, 30, 7, 15));
    expect(berlinToEpoch('2027-06-01', '08:15')).toBe(Date.UTC(2027, 5, 1, 6, 15));
    expect(berlinOffsetMinutes(Date.UTC(2027, 0, 15))).toBe(60);
    expect(berlinOffsetMinutes(Date.UTC(2027, 6, 15))).toBe(120);
  });

  it('Countdown über die Zeitumstellung im Frühjahr (28.03.2027)', () => {
    const fri = berlinToEpoch('2027-03-26', '14:20');
    const mon = berlinToEpoch('2027-03-29', '08:15');
    expect(mon - fri).toBe(2 * D + 16 * H + 55 * 60_000);
  });

  it('Countdown über die Zeitumstellung im Herbst (25.10.2026)', () => {
    const fri = berlinToEpoch('2026-10-23', '14:20');
    const mon = berlinToEpoch('2026-10-26', '08:15');
    expect(mon - fri).toBe(2 * D + 18 * H + 55 * 60_000);
  });

  it('Tageswechsel nach Berliner Zeit unabhängig von UTC', () => {
    const p = zonedParts(Date.UTC(2026, 10, 28, 23, 30));
    expect(p.date).toBe('2026-11-29');
    expect(p.minutes).toBe(30);
    expect(p.weekday).toBe(7);
  });

  it('Kalenderrechnungen', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(diffDays('2027-03-01', '2027-02-01')).toBe(28);
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28');
    expect(weekdayOf('2026-11-30')).toBe(1);
    expect(startOfWeek('2026-11-29')).toBe('2026-11-23');
    expect(isValidISODate('2027-02-29')).toBe(false);
    expect(isValidISODate('2028-02-29')).toBe(true);
    expect(isValidISODate('2026-13-01')).toBe(false);
    expect(formatDate('2026-11-28', 'long')).toBe('Samstag, 28. November 2026');
    expect(formatDuration(2 * H + 5 * 60_000)).toBe('2 Std. 5 Min.');
    expect(isoWeek('2026-11-30')).toBe(49);
    expect(monthGrid(2026, 11)[0][0]).toBe('2026-10-26');
  });
});

describe('Ferien & Feiertage Mecklenburg-Vorpommern', () => {
  it('Ostersonntag', () => {
    expect(easterSunday(2024)).toBe('2024-03-31');
    expect(easterSunday(2026)).toBe('2026-04-05');
    expect(easterSunday(2027)).toBe('2027-03-28');
    expect(easterSunday(2028)).toBe('2028-04-16');
  });

  it('gesetzliche Feiertage inkl. Frauentag und Reformationstag', () => {
    const list = publicHolidaysMV(2027);
    expect(list).toHaveLength(11);
    const dates = list.map((p) => p.date);
    for (const d of ['2027-01-01', '2027-03-08', '2027-03-26', '2027-03-29', '2027-05-01', '2027-05-06', '2027-05-17', '2027-10-03', '2027-10-31', '2027-12-25', '2027-12-26']) {
      expect(dates).toContain(d);
    }
  });

  it('Schultage, Ferien und freie Tage', () => {
    const hol = OFFICIAL_HOLIDAYS_MV;
    expect(dayInfo('2026-12-21', hol, []).kind).toBe('holiday');
    expect(dayInfo('2026-10-03', hol, []).kind).toBe('publicHoliday');
    expect(dayInfo('2026-11-30', hol, []).kind).toBe('school');
    expect(dayInfo('2027-05-07', hol, []).kind).toBe('holiday');
    expect(dayInfo('2026-11-29', hol, []).kind).toBe('weekend');
    const free = [{ id: 'e', title: 'Projekttag', date: '2026-12-02', allDay: true, category: 'unterrichtsfrei' as const, createdAt: '', updatedAt: '' }];
    expect(dayInfo('2026-12-02', hol, free).kind).toBe('free');
    expect(countSchoolDays('2026-11-30', '2026-12-21', hol, [])).toBe(15);
    expect(firstSchoolDayAfter('2026-10-24', hol, [])).toBe('2026-10-26');
    expect(firstSchoolDayAfter('2027-01-02', hol, [])).toBe('2027-01-04');
  });

  it('Ferien-Countdown mit verbleibenden Schultagen', () => {
    const c = holidayCountdown('2026-11-29', OFFICIAL_HOLIDAYS_MV, [])!;
    expect(c.holiday.id).toBe('we-2026');
    expect(c.daysUntil).toBe(22);
    expect(c.schoolDays).toBe(15);
  });
});

const groups = (over: Partial<Settings['groups']> = {}): Settings['groups'] => ({ language: null, elective: null, electiveName: '', support: null, ...over });

function ctx(over: Partial<TimetableContext> = {}): TimetableContext {
  return { periods: DEFAULT_PERIODS, lessons: seedLessons(), changes: [], groups: groups(), showAll: false, holidays: OFFICIAL_HOLIDAYS_MV, events: [], ...over };
}

const at = (date: string, time: string) => berlinToEpoch(date, time);

describe('Stundenplan', () => {
  it('aktueller und nächster Unterricht', () => {
    const s = liveStatus(at('2026-11-30', '08:30'), ctx());
    expect(s.current?.slot.attended?.title).toBe('Deutsch');
    expect(s.next?.slot.attended?.title).toBe('Informatik');
    expect(s.next!.start - at('2026-11-30', '08:30')).toBe(95 * 60_000);
    expect(s.breakUntil).toBeNull();
  });

  it('Pause zwischen zwei Blöcken', () => {
    const s = liveStatus(at('2026-11-30', '09:50'), ctx());
    expect(s.current).toBeNull();
    expect(s.breakUntil).toBe(at('2026-11-30', '10:05'));
    expect(breaks(DEFAULT_PERIODS).map((b) => b.minutes)).toEqual([20, 15, 60]);
  });

  it('vor Schulbeginn keine Pause, Unterrichtsende bekannt', () => {
    const s = liveStatus(at('2026-11-30', '07:00'), ctx());
    expect(s.current).toBeNull();
    expect(s.breakUntil).toBeNull();
    expect(s.next?.slot.attended?.title).toBe('Deutsch');
    expect(s.dayEnd).toEqual({ time: '14:20', known: true });
  });

  it('Alternativgruppen zählen nur einmal', () => {
    const unresolved = daySlots('2026-12-01', ctx());
    const p3 = unresolved.find((x) => x.period.id === 'p3')!;
    expect(p3.unresolvedGroup).toBe('language');
    expect(p3.counts).toBe(true);
    expect(p3.attended).toBeNull();
    expect(p3.entries).toHaveLength(4);

    const mine = daySlots('2026-12-01', ctx({ groups: groups({ language: 'spa1' }) })).find((x) => x.period.id === 'p3')!;
    expect(mine.attended?.title).toBe('Spanisch 1');
    expect(mine.entries).toHaveLength(1);
    const all = daySlots('2026-12-01', ctx({ groups: groups({ language: 'spa1' }), showAll: true })).find((x) => x.period.id === 'p3')!;
    expect(all.entries).toHaveLength(4);
    expect(all.counts).toBe(true);

    const timeUnresolved = weeklyTimeBySubject(ctx());
    expect(timeUnresolved.find((r) => r.label.startsWith('Fremdsprache'))).toMatchObject({ lessons: 2, minutes: 135 });
    const time = weeklyTimeBySubject(ctx({ groups: groups({ language: 'spa1', elective: 'wpmu5', support: [] }) }));
    expect(time.find((r) => r.subjectId === 'spa')).toMatchObject({ lessons: 2, minutes: 135 });
    expect(time.find((r) => r.subjectId === 'ma')).toMatchObject({ lessons: 2, minutes: 180 });
    expect(time.find((r) => r.subjectId === 'wpu')).toMatchObject({ lessons: 1, minutes: 45 });
  });

  it('kein laufender Unterricht in den Ferien, am Wochenende und an freien Tagen', () => {
    const s = liveStatus(at('2026-12-21', '08:30'), ctx());
    expect(s.day.kind).toBe('holiday');
    expect(s.current).toBeNull();
    expect(s.next?.date).toBe('2027-01-04');
    expect(s.next?.slot.attended?.title).toBe('Deutsch');
    const we = liveStatus(at('2026-11-29', '10:30'), ctx());
    expect(we.current).toBeNull();
    expect(we.next?.date).toBe('2026-11-30');
    const free = liveStatus(at('2026-12-02', '10:30'), ctx({ events: [{ id: 'e', title: 'Projekttag', date: '2026-12-02', allDay: true, category: 'unterrichtsfrei', createdAt: '', updatedAt: '' }] }));
    expect(free.current).toBeNull();
    expect(free.day.kind).toBe('free');
  });

  it('Ausfall, Raumänderung und Vertretung', () => {
    const changes: LessonChange[] = [
      { id: 'c1', date: '2026-11-30', periodId: 'p1', type: 'ausfall', createdAt: '' },
      { id: 'c2', date: '2026-11-30', periodId: 'p2', type: 'raum', room: 'KR7a', createdAt: '' },
      { id: 'c3', date: '2026-12-03', periodId: 'p1', type: 'vertretung', teacher: 'XY', createdAt: '' },
    ];
    const s = liveStatus(at('2026-11-30', '08:30'), ctx({ changes }));
    expect(s.current).toBeNull();
    expect(s.next?.slot.attended?.title).toBe('Informatik');
    expect(s.next?.slot.attended?.room).toBe('KR7a');
    expect(s.next?.slot.attended?.roomChanged).toBe(true);
    const thu = daySlots('2026-12-03', ctx({ changes })).find((x) => x.period.id === 'p1')!;
    expect(thu.attended).toMatchObject({ teacher: 'XY', substitution: true, originalTeacher: 'VOß' });
  });

  it('0. Block ohne bekannte Uhrzeit wird nicht erfunden', () => {
    const s = liveStatus(at('2026-11-30', '07:00'), ctx({ groups: groups({ support: ['mafoe'] }) }));
    expect(s.untimed.map((x) => x.period.id)).toEqual(['p0']);
    expect(s.next?.slot.period.id).toBe('p1');
  });

  it('nächste Stunde eines Fachs (für Hausaufgaben)', () => {
    expect(nextLessonDate('ma', '2026-11-30', ctx())).toBe('2026-12-02');
    expect(nextLessonDate('ma', '2026-12-17', ctx())).toBe('2027-01-06');
  });
});
