import { localeTag, months } from '../i18n'
export const formatDate = (inputDate?: string | number) => {
  if (!inputDate) return undefined
  const monthNames = months()
  const date = new Date(inputDate)
  const formatNumber = (n: number) => n.toString().padStart(2, '0')
  // Croatian writes the day and the year as ordinals, with a dot: 25. studenoga 2026., 14:05.
  const dot = localeTag() === 'hr-HR' ? '.' : ''
  // Spanish and Portuguese join them with "de": 25 de noviembre de 2026, 14:05.
  const of = localeTag() === 'es-ES' || localeTag() === 'pt-BR' ? ' de' : ''
  return typeof inputDate === 'string'
    ? `${date.getUTCDate()}${dot}${of} ${monthNames[date.getUTCMonth()]}${of} ${date.getUTCFullYear()}${dot}, ${formatNumber(
        date.getUTCHours(),
      )}:${formatNumber(date.getUTCMinutes())}`
    : date.toLocaleString(localeTag(), {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })
}
