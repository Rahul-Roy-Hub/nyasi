// Dates, shown in India time, and small text helpers. Safe to use in the browser.

export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;
const IST = { timeZone: 'Asia/Kolkata' };
export const now = () => new Date().toISOString();
export const addDays = (iso, n) => new Date(Date.parse(iso) + n * DAY).toISOString();
export const addHours = (iso, n) => new Date(Date.parse(iso) + n * HOUR).toISOString();
export const addMonths = (iso, n) => { const d = new Date(iso); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString(); };
export const day = (iso) => (iso ? new Intl.DateTimeFormat('en-IN', { ...IST, day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso)) : '');
export const dayTime = (iso) => (iso ? `${new Intl.DateTimeFormat('en-IN', { ...IST, day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(iso))} IST` : '');
export const isoDay = (iso) => new Intl.DateTimeFormat('en-CA', { ...IST, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));
/** Value for <input type="datetime-local">, in India time. */
export const localInput = (iso) => (iso ? new Date(Date.parse(iso) + 5.5 * HOUR).toISOString().slice(0, 16) : '');
export function fromLocalInput(v) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v || '')) return null;
  const t = Date.parse(`${v.slice(0, 16)}:00+05:30`);
  return Number.isNaN(t) ? null : new Date(t).toISOString();
}
export const daysUntil = (isoDate, from = Date.now()) => Math.ceil((Date.parse(`${isoDate.slice(0, 10)}T00:00:00+05:30`) - from) / DAY);
export function timeLeft(iso, from = Date.now()) {
  const ms = Date.parse(iso) - from;
  const abs = Math.abs(ms);
  const text = abs >= 3 * DAY ? `${Math.floor(abs / DAY)} days` : abs >= HOUR ? `${Math.floor(abs / HOUR)} h ${Math.floor((abs % HOUR) / 60_000)} min` : `${Math.max(1, Math.floor(abs / 60_000))} min`;
  return ms >= 0 ? `${text} left` : `${text} overdue`;
}
export const plural = (n, one, many = `${one}s`) => `${n.toLocaleString('en-IN')} ${n === 1 ? one : many}`;
export const isEmail = (v) => /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+$/.test(v || '') && v.length <= 254;
