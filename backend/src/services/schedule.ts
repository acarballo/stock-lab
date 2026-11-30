export function nextSundayAt(hour: number, now: Date = new Date()): Date {
  const date = new Date(now);
  date.setHours(hour, 0, 0, 0);

  let days = (0 - date.getDay() + 7) % 7;
  if (days === 0 && date.getTime() <= now.getTime()) {
    days = 7;
  }

  date.setDate(date.getDate() + days);
  return date;
}

export function nextWeekdayAt(hour: number, now: Date = new Date()): Date {
  const date = new Date(now);
  date.setHours(hour, 0, 0, 0);

  if (date.getTime() <= now.getTime()) {
    date.setDate(date.getDate() + 1);
  }

  while (date.getDay() === 0 || date.getDay() === 6) {
    date.setDate(date.getDate() + 1);
  }

  return date;
}
