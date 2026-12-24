export function withEndTime(shift) {
  const end = shift.startHour + shift.duration
  return { ...shift, endHour: end % 24, nextDay: end >= 24 }
}
