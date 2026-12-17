export function formatResolutionTime(hours, count) {
  const numericHours = Number(hours);
  if (!Number.isFinite(numericHours) || numericHours < 0) return "Unavailable";
  if (!count) return "No data";
  if (numericHours >= 24) return `${(numericHours / 24).toFixed(1)} days`;
  return `${numericHours.toFixed(1)} hrs`;
}
