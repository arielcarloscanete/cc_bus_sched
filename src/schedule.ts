import p1wd from "./data/p1_wd.txt?raw";
import p1we from "./data/p1_we.txt?raw";
import p2wd from "./data/p2_wd.txt?raw";
import p2we from "./data/p2_we.txt?raw";

export const TZ = "Asia/Hong_Kong";
export const VALID_PHASES = [1, 2] as const;
export type Phase = (typeof VALID_PHASES)[number];
export const DEFAULT_PHASE: Phase = 1;

const HK_OFFSET_MS = 8 * 60 * 60 * 1000;
const DAY_MIN = 1440;

type ClockTime = { hour: number; minute: number };

type Schedule = {
  offsetsMin: number[];
  firstMin: number;
};

type PhaseFiles = {
  wd: Schedule;
  we: Schedule;
  wdName: string;
  weName: string;
};

export type Departure = {
  time: string;
  hhmm: string;
  at: Date;
};

export type DeparturePayload = {
  phase: Phase;
  serviceDate: string;
  scheduleFile: string;
  departures: Departure[];
};

type Ymd = { year: number; month: number; day: number };

const WEEKDAY_INDEX: Record<string, number> = {
  Mon: 0,
  Tue: 1,
  Wed: 2,
  Thu: 3,
  Fri: 4,
  Sat: 5,
  Sun: 6,
};

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function hkParts(date: Date): Ymd & ClockTime & { weekday: string } {
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    weekday: "short",
    hourCycle: "h23",
  });
  const parts = fmt.formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  let hour = Number(get("hour"));
  if (hour === 24) hour = 0;
  const weekday = get("weekday");
  return {
    year: Number(get("year")),
    month: Number(get("month")),
    day: Number(get("day")),
    hour,
    minute: Number(get("minute")),
    weekday,
  };
}

function hkMidnight(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day, 0, 0, 0) - HK_OFFSET_MS);
}

function addDays(ymd: Ymd, days: number): Ymd {
  const shifted = new Date(hkMidnight(ymd.year, ymd.month, ymd.day).getTime() + days * 24 * 60 * 60 * 1000);
  const parts = hkParts(shifted);
  return { year: parts.year, month: parts.month, day: parts.day };
}

function isoDate(ymd: Ymd): string {
  return `${ymd.year}-${pad(ymd.month)}-${pad(ymd.day)}`;
}

function parseHhmm(line: string): ClockTime {
  const parts = line.split(":");
  if (parts.length !== 2) throw new Error(`invalid time: ${line}`);
  const hour = Number(parts[0]);
  const minute = Number(parts[1]);
  if (!Number.isInteger(hour) || !Number.isInteger(minute) || hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    throw new Error(`invalid time: ${line}`);
  }
  return { hour, minute };
}

function loadSchedule(raw: string, name: string): Schedule {
  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith("#"));
  if (lines.length === 0) throw new Error(`Empty timetable file: ${name}`);

  const times = lines.map((line) => {
    try {
      return parseHhmm(line);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`Invalid time line in ${name}: ${message}`);
    }
  });

  const offsetsMin: number[] = [];
  let dayAdd = 0;
  let prevMin: number | null = null;
  for (const t of times) {
    const minutes = t.hour * 60 + t.minute;
    if (prevMin !== null && minutes < prevMin) dayAdd += DAY_MIN;
    offsetsMin.push(minutes + dayAdd);
    prevMin = minutes;
  }

  return {
    offsetsMin,
    firstMin: times[0].hour * 60 + times[0].minute,
  };
}

function loadHolidays(): Set<string> {
  const modules = import.meta.glob("./data/holidays/*.txt", {
    query: "?raw",
    import: "default",
    eager: true,
  }) as Record<string, string>;

  const dates = new Set<string>();
  for (const raw of Object.values(modules)) {
    for (const line of raw.split(/\r?\n/)) {
      const value = line.trim();
      if (!value || value.startsWith("#")) continue;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        throw new Error(`Invalid holiday date: ${value}`);
      }
      dates.add(value);
    }
  }
  return dates;
}

const HOLIDAYS = loadHolidays();

const PHASE_FILES: Record<Phase, PhaseFiles> = {
  1: {
    wd: loadSchedule(p1wd, "p1_wd.txt"),
    we: loadSchedule(p1we, "p1_we.txt"),
    wdName: "p1_wd.txt",
    weName: "p1_we.txt",
  },
  2: {
    wd: loadSchedule(p2wd, "p2_wd.txt"),
    we: loadSchedule(p2we, "p2_we.txt"),
    wdName: "p2_wd.txt",
    weName: "p2_we.txt",
  },
};

function isWeekendOrHoliday(ymd: Ymd): boolean {
  if (HOLIDAYS.has(isoDate(ymd))) return true;
  const noon = new Date(hkMidnight(ymd.year, ymd.month, ymd.day).getTime() + 12 * 60 * 60 * 1000);
  const weekday = WEEKDAY_INDEX[hkParts(noon).weekday];
  if (weekday === undefined) throw new Error("Could not read the Hong Kong weekday");
  return weekday >= 5;
}

function formatIso(date: Date): string {
  const parts = hkParts(date);
  return `${isoDate(parts)}T${pad(parts.hour)}:${pad(parts.minute)}:00+08:00`;
}

export function nextDepartures(now: Date, count: number, phase: Phase = DEFAULT_PHASE): DeparturePayload {
  if (!Number.isInteger(count) || count < 1 || count > 20) {
    throw new Error("count must be between 1 and 20");
  }
  if (phase !== 1 && phase !== 2) {
    throw new Error("phase must be 1 or 2");
  }

  const files = PHASE_FILES[phase];
  const boundaryFirst = Math.min(files.wd.firstMin, files.we.firstMin);
  const parts = hkParts(now);
  const nowMin = parts.hour * 60 + parts.minute;
  const today: Ymd = { year: parts.year, month: parts.month, day: parts.day };

  const serviceYmd = nowMin < boundaryFirst ? addDays(today, -1) : today;
  const nowOffset = nowMin < boundaryFirst ? nowMin + DAY_MIN : nowMin;
  const weekend = isWeekendOrHoliday(serviceYmd);
  const schedule = weekend ? files.we : files.wd;
  const scheduleFile = weekend ? files.weName : files.wdName;

  const serviceMidnight = hkMidnight(serviceYmd.year, serviceYmd.month, serviceYmd.day);
  const nextOffsets = schedule.offsetsMin.filter((offset) => offset > nowOffset).slice(0, count);
  if (nextOffsets.length < count) {
    const needed = count - nextOffsets.length;
    nextOffsets.push(...schedule.offsetsMin.slice(0, needed).map((offset) => offset + DAY_MIN));
  }

  const departures = nextOffsets.map((offset) => {
    const at = new Date(serviceMidnight.getTime() + offset * 60 * 1000);
    const atParts = hkParts(at);
    return {
      time: formatIso(at),
      hhmm: `${pad(atParts.hour)}:${pad(atParts.minute)}`,
      at,
    };
  });

  return {
    phase,
    serviceDate: isoDate(serviceYmd),
    scheduleFile,
    departures,
  };
}
