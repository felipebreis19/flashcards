const DAY = 86_400_000

/** Dia de estudo: dias desde 1970-01-01 no fuso local, com o dia virando às `rolloverHour`. */
export function studyDay(epochMs: number, rolloverHour = 4): number {
  const offsetMin = new Date(epochMs).getTimezoneOffset()
  const local = epochMs - offsetMin * 60_000
  return Math.floor((local - rolloverHour * 3_600_000) / DAY)
}
