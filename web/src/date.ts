const WEEKDAYS = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

export function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function todayISO(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function shortDate(d: Date = new Date()): string {
  return `${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} · ${WEEKDAYS[d.getDay()]}`;
}

export function longDate(d: Date = new Date()): string {
  return `${d.getMonth() + 1} 月 ${d.getDate()} 日 · ${WEEKDAYS[d.getDay()]}`;
}

// 周一为一周起点，与课表口径一致。
export function startOfWeek(d: Date = new Date()): Date {
  const start = new Date(d);
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  start.setHours(0, 0, 0, 0);
  return start;
}

export function endOfWeek(d: Date = new Date()): Date {
  const end = startOfWeek(d);
  end.setDate(end.getDate() + 6);
  end.setHours(23, 59, 59, 999);
  return end;
}