const BANGLADESH_OFFSET_MS = 6 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

function bangladeshDateParts(date) {
  const shifted = new Date(date.getTime() + BANGLADESH_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth(),
    day: shifted.getUTCDate(),
    weekday: shifted.getUTCDay(),
  };
}

function localMidnight(year, month, day) {
  return new Date(Date.UTC(year, month, day) - BANGLADESH_OFFSET_MS);
}

export function startOfBangladeshDay(date = new Date()) {
  const { year, month, day } = bangladeshDateParts(date);
  return localMidnight(year, month, day);
}

export function startOfBangladeshWeek(date = new Date()) {
  const { weekday } = bangladeshDateParts(date);
  const mondayOffset = (weekday + 6) % 7;
  return new Date(startOfBangladeshDay(date).getTime() - mondayOffset * DAY_MS);
}

export function startOfBangladeshMonth(date = new Date()) {
  const { year, month } = bangladeshDateParts(date);
  return localMidnight(year, month, 1);
}

export function previousBangladeshMonthToDate(date = new Date()) {
  const { year, month, day } = bangladeshDateParts(date);
  const previousMonth = new Date(Date.UTC(year, month - 1, 1));
  const previousMonthDays = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return {
    start: localMidnight(previousMonth.getUTCFullYear(), previousMonth.getUTCMonth(), 1),
    end: localMidnight(previousMonth.getUTCFullYear(), previousMonth.getUTCMonth(), Math.min(day, previousMonthDays) + 1),
  };
}

export function bangladeshDateKey(date) {
  const { year, month, day } = bangladeshDateParts(date);
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}
