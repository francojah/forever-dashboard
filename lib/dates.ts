/** Fecha (YYYY-MM-DD) en horario de Argentina (UTC-3, sin horario de verano). */
export function argentinaDateStr(date: Date): string {
  const ms = date.getTime() - 3 * 60 * 60 * 1000
  return new Date(ms).toISOString().split('T')[0]
}
