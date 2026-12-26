export function summarize(employees, query, position) {
  const text = query.trim().toLowerCase()
  const rows = employees.filter(p =>
    (!position || (p.position ?? 'none') === position) &&
    [p.fullName, p.email].some(value => value?.toLowerCase().includes(text)))
  const submitted = rows.filter(p => p.preference)
  const count = (field, value) => submitted.filter(p => p.preference[field] === value).length
  return {
    rows, submitted: submitted.length, missing: rows.length - submitted.length,
    day: count('period', 'DAY'), night: count('period', 'NIGHT'),
    eight: count('duration', 8), twelve: count('duration', 12)
  }
}
