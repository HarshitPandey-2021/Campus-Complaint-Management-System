import { getPageNumbers } from "../utils/pagination.js";

export default function PaginationControls({
  page,
  limit,
  total,
  onPageChange,
  disabled = false,
}) {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const visiblePage = Math.min(Math.max(1, page), totalPages);

  return (
    <nav
      aria-label="Complaint pages"
      className="flex flex-col gap-3 border-t border-gray-200 dark:border-gray-800 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
    >
      <p className="text-sm text-gray-600 dark:text-gray-400">
        Page <span className="font-semibold">{visiblePage}</span> of{" "}
        <span className="font-semibold">{totalPages}</span>
        <span className="mx-2">·</span>
        <span className="font-semibold">{total}</span> records
      </p>
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onPageChange(visiblePage - 1)}
          disabled={disabled || visiblePage <= 1}
          className="rounded-lg border border-gray-200 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800"
        >
          Previous
        </button>
        {getPageNumbers(visiblePage, totalPages).map((pageNumber) => (
          <button
            type="button"
            key={pageNumber}
            aria-current={pageNumber === visiblePage ? "page" : undefined}
            onClick={() => onPageChange(pageNumber)}
            disabled={disabled}
            className={`min-w-9 rounded-lg px-2.5 py-1.5 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50 ${
              pageNumber === visiblePage
                ? "bg-indigo-600 text-white"
                : "text-gray-700 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-800"
            }`}
          >
            {pageNumber}
          </button>
        ))}
        <button
          type="button"
          onClick={() => onPageChange(visiblePage + 1)}
          disabled={disabled || visiblePage >= totalPages}
          className="rounded-lg border border-gray-200 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800"
        >
          Next
        </button>
      </div>
    </nav>
  );
}
