export function getPageNumbers(currentPage, totalPages, maxButtons = 5) {
  const total = Math.max(1, totalPages);
  const current = Math.min(Math.max(1, currentPage), total);
  const visible = Math.min(Math.max(1, maxButtons), total);
  let start = Math.max(1, current - Math.floor(visible / 2));
  const end = Math.min(total, start + visible - 1);
  start = Math.max(1, end - visible + 1);
  return Array.from({ length: end - start + 1 }, (_, index) => start + index);
}
