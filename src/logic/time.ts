// All app times are Malaysia time (UTC+8, no DST), stored as epoch ms.
export const MIN = 60_000
export const HOUR = 60 * MIN
export const DAY = 24 * HOUR
const MYT = 8 * HOUR

/** 'yyyy-mm-dd' of the Malaysia date containing ms */
export const mytDate = (ms: number) => new Date(ms + MYT).toISOString().slice(0, 10)
/** 'HH:mm' Malaysia time */
export const mytHHmm = (ms: number) => new Date(ms + MYT).toISOString().slice(11, 16)
/** 0=Mon .. 6=Sun */
export const mytDow = (ms: number) => (new Date(ms + MYT).getUTCDay() + 6) % 7
/** epoch ms of date 'yyyy-mm-dd' at 'HH:mm' Malaysia time */
export const mytAt = (date: string, hhmm: string) => Date.parse(`${date}T${hhmm}:00Z`) - MYT

export const fmtTime = (ms: number) => {
  const [h, m] = mytHHmm(ms).split(':').map(Number)
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`
}
