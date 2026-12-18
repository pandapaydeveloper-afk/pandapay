export const VENUE_TIMEZONE = "America/Argentina/Buenos_Aires";

export const WEEKDAY_LABELS_ES = [
  "Domingo",
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
] as const;

export interface ScheduleWindowInput {
  id?: string;
  dayOfWeek: number;
  openTime: string;
  closeTime: string;
  closesNextDay?: boolean;
  isActive?: boolean;
}

/**
 * Convierte HH:MM (o HH:MM:SS) en minutos desde las 00:00.
 */
export function parseTimeToMinutes(raw: string): number | null {
  const match = /^([01]?\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/.exec(raw.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return hours * 60 + minutes;
}

export function formatTimeShort(raw: string): string {
  const mins = parseTimeToMinutes(raw);
  if (mins === null) return raw;
  const h = String(Math.floor(mins / 60)).padStart(2, "0");
  const m = String(mins % 60).padStart(2, "0");
  return `${h}:${m}`;
}

/**
 * Determina automáticamente si un horario cruza medianoche cuando close <= open.
 */
export function inferClosesNextDay(
  openTime: string,
  closeTime: string,
  explicit?: boolean,
): boolean {
  const openMin = parseTimeToMinutes(openTime);
  const closeMin = parseTimeToMinutes(closeTime);
  if (openMin === null || closeMin === null) return Boolean(explicit);
  if (closeMin <= openMin) return true;
  return Boolean(explicit);
}

/**
 * Expande un horario recurrente en segmentos [inicio, fin) dentro de una semana
 * de 10.080 minutos (0..10080), incluyendo wrap-around domingo -> lunes si cruza medianoche.
 */
export function expandScheduleWeeklySegments(
  schedule: ScheduleWindowInput,
): Array<[number, number]> {
  const openMin = parseTimeToMinutes(schedule.openTime);
  const closeMin = parseTimeToMinutes(schedule.closeTime);
  if (
    openMin === null ||
    closeMin === null ||
    schedule.dayOfWeek < 0 ||
    schedule.dayOfWeek > 6
  ) {
    return [];
  }

  const closesNextDay = inferClosesNextDay(
    schedule.openTime,
    schedule.closeTime,
    schedule.closesNextDay,
  );
  const weekMinutes = 7 * 1440;
  const start = schedule.dayOfWeek * 1440 + openMin;
  const duration = closesNextDay
    ? 1440 - openMin + closeMin
    : closeMin - openMin;

  if (duration <= 0) return [];
  const end = start + duration;

  if (end <= weekMinutes) {
    return [[start, end]];
  }
  return [
    [start, weekMinutes],
    [0, end - weekMinutes],
  ];
}

/**
 * Verifica si dos franjas horarias recurrentes se solapan (incluyendo cruces de medianoche).
 */
export function doSchedulesOverlap(
  a: ScheduleWindowInput,
  b: ScheduleWindowInput,
): boolean {
  if (a.isActive === false || b.isActive === false) return false;
  const segA = expandScheduleWeeklySegments(a);
  const segB = expandScheduleWeeklySegments(b);

  for (const [s1, e1] of segA) {
    for (const [s2, e2] of segB) {
      if (s1 < e2 && s2 < e1) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Convierte un Date UTC a { dayOfWeek, minuteOfDay } en America/Argentina/Buenos_Aires.
 */
export function getLocalWeekdayAndMinute(at: Date = new Date()): {
  dayOfWeek: number;
  minuteOfDay: number;
} {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: VENUE_TIMEZONE,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  const parts = formatter.formatToParts(at);
  const weekdayMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };

  const weekdayPart = parts.find((p) => p.type === "weekday")?.value ?? "Sun";
  const hourRaw = Number(parts.find((p) => p.type === "hour")?.value ?? "0");
  const minuteRaw = Number(
    parts.find((p) => p.type === "minute")?.value ?? "0",
  );
  const hour = hourRaw === 24 ? 0 : hourRaw;

  return {
    dayOfWeek: weekdayMap[weekdayPart] ?? 0,
    minuteOfDay: hour * 60 + minuteRaw,
  };
}

/**
 * Evalúa si un establecimiento está dentro de alguna franja horaria activa en el instante dado.
 * Si no hay horarios configurados activos, devuelve true (sin restricción horaria).
 */
export function isVenueOpenAt(
  schedules: ScheduleWindowInput[],
  at: Date = new Date(),
): boolean {
  const active = schedules.filter((s) => s.isActive !== false);
  if (active.length === 0) return true;

  const { dayOfWeek, minuteOfDay } = getLocalWeekdayAndMinute(at);
  const currentWeekMinute = dayOfWeek * 1440 + minuteOfDay;

  for (const sched of active) {
    const segments = expandScheduleWeeklySegments(sched);
    for (const [start, end] of segments) {
      if (currentWeekMinute >= start && currentWeekMinute <= end) {
        return true;
      }
    }
  }

  return false;
}
