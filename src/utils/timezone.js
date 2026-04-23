import { format } from "date-fns";

// Bogotá is always UTC-5 (no DST)
const BOGOTA_OFFSET_MINUTES = -5 * 60;

/**
 * Converts a UTC date to America/Bogotá local time.
 */
export function toBogota(date) {
  const d = new Date(date);
  const utcMs = d.getTime() + d.getTimezoneOffset() * 60000;
  return new Date(utcMs + BOGOTA_OFFSET_MINUTES * 60000);
}

/**
 * Formats a UTC date using date-fns format string, displayed in Bogotá time.
 * Accepts optional options object (e.g. { locale: es })
 */
export function formatBogota(date, formatStr, options) {
  if (!date) return "";
  // If it's a date-only string (YYYY-MM-DD), parse it as local date to avoid UTC offset shifting the day
  if (typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
    const [year, month, day] = date.split("-").map(Number);
    return format(new Date(year, month - 1, day), formatStr, options);
  }
  return format(toBogota(date), formatStr, options);
}