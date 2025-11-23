// Форматирование даты в ISO YYYY-MM-DD
export const fmtDate = (d: Date) => d.toISOString().slice(0, 10);

// Парсинг строки "YYYY-MM-DD" в Date (локально, с 00:00)
export const parseDate = (s: string) => new Date(s + "T00:00:00");

// Клэмп значения в диапазон [a, b]
export const clamp = (n: number, a: number, b: number) =>
  Math.max(a, Math.min(b, n));

// Добавить N дней к дате
export const addDays = (d: Date, days: number) => {
  const nd = new Date(d);
  nd.setDate(nd.getDate() + days);
  return nd;
};

// Начало недели (понедельник)
export const startOfWeek = (d: Date) => {
  const nd = new Date(d);
  const day = nd.getDay();
  const diff = (day + 6) % 7; // смещаем так, чтобы 0 = понедельник
  nd.setDate(nd.getDate() - diff);
  nd.setHours(0, 0, 0, 0);
  return nd;
};

// Начало месяца
export const startOfMonth = (d: Date) =>
  new Date(d.getFullYear(), d.getMonth(), 1);

// Разница в днях (целое число)
export const diffDays = (a: Date, b: Date) => {
  const ms =
    parseDate(fmtDate(b)).getTime() - parseDate(fmtDate(a)).getTime();
  return Math.round(ms / 86400000);
};

// Сегодня в ISO
export const todayISO = fmtDate(new Date());

// Простейший UID-генератор (строка)
export const uid = (() => {
  let i = 100;
  return () => String(i++);
})();