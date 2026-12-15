const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;
const MAX_PAGE = 100_000;

const SORT_FIELDS = {
  subject: "subject",
  category: "category",
  submittedAt: "submittedAt",
  status: "status",
  priority: "priority",
};

const LIST_PROJECTION = {
  _id: 1,
  complaintId: 1,
  subject: 1,
  title: 1,
  category: 1,
  department: 1,
  location: 1,
  priority: 1,
  status: 1,
  submittedAt: 1,
  createdAt: 1,
  updatedAt: 1,
  assignedTo: 1,
  isAnonymous: 1,
  submittedBy: 1,
  images: 1,
  pdfDocument: 1,
  pdfPublicId: 1,
  pdfAttachment: 1,
  adminRemarks: 1,
  timeline: 1,
};

class ComplaintListQueryError extends Error {
  constructor(message) {
    super(message);
    this.name = "ComplaintListQueryError";
    this.statusCode = 400;
  }
}

function parsePositiveInteger(value, name, fallback, maximum = Number.MAX_SAFE_INTEGER) {
  if (value === undefined) return fallback;
  if (typeof value !== "string" && typeof value !== "number") {
    throw new ComplaintListQueryError(`Invalid ${name}`);
  }

  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > maximum) {
    throw new ComplaintListQueryError(`Invalid ${name}`);
  }
  return parsed;
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parseComplaintListOptions(query = {}) {
  const requestedPage = parsePositiveInteger(
    query.page,
    "page",
    DEFAULT_PAGE,
    MAX_PAGE
  );
  const requestedLimit = parsePositiveInteger(query.limit, "limit", DEFAULT_LIMIT);
  if (
    (query.sortBy !== undefined && typeof query.sortBy !== "string") ||
    (query.direction !== undefined && typeof query.direction !== "string")
  ) {
    throw new ComplaintListQueryError("Invalid sorting parameters");
  }
  const sortBy = query.sortBy || "submittedAt";
  const direction = query.direction || "desc";

  if (!SORT_FIELDS[sortBy]) {
    throw new ComplaintListQueryError("Invalid sort field");
  }
  if (!["asc", "desc"].includes(direction)) {
    throw new ComplaintListQueryError("Invalid sort direction");
  }

  return {
    requestedPage,
    limit: Math.min(requestedLimit, MAX_LIMIT),
    sort: {
      [SORT_FIELDS[sortBy]]: direction === "asc" ? 1 : -1,
      _id: direction === "asc" ? 1 : -1,
    },
    filters: {
      status: query.status,
      priority: query.priority,
      category: query.category,
      search: query.search,
      dateRange: query.dateRange,
    },
  };
}

function buildComplaintListFilter(filters, requester, { mine = false, now = new Date() } = {}) {
  const clauses = [];
  const isAdmin = ["admin", "super-admin"].includes(requester?.role);
  for (const key of ["status", "priority", "category", "search", "dateRange"]) {
    if (filters[key] !== undefined && typeof filters[key] !== "string") {
      throw new ComplaintListQueryError(`Invalid ${key} filter`);
    }
  }

  if (mine || !isAdmin) {
    clauses.push({ userId: requester?.userId });
  }

  const statusValue = typeof filters.status === "string" ? filters.status.trim() : "";
  if (statusValue && statusValue.toLowerCase() !== "all") {
    const statuses = ["Pending", "In Progress", "Resolved", "Rejected"];
    const status = statuses.find(
      (candidate) => candidate.toLowerCase() === statusValue.toLowerCase()
    );
    if (!status) throw new ComplaintListQueryError("Invalid status filter");
    clauses.push({ status });
  }

  const priorityValue =
    typeof filters.priority === "string" ? filters.priority.trim().toLowerCase() : "";
  if (priorityValue && priorityValue !== "all") {
    if (!["high", "medium", "low"].includes(priorityValue)) {
      throw new ComplaintListQueryError("Invalid priority filter");
    }
    clauses.push({
      priority: new RegExp(priorityValue === "high" ? "high|urgent" : priorityValue, "i"),
    });
  }

  const category =
    typeof filters.category === "string" ? filters.category.trim() : "";
  if (category && category.toLowerCase() !== "all") {
    if (category.length > 100) {
      throw new ComplaintListQueryError("Category filter is too long");
    }
    clauses.push({ category: new RegExp(`^${escapeRegex(category)}$`, "i") });
  }

  const search = typeof filters.search === "string" ? filters.search.trim() : "";
  if (search) {
    if (search.length > 100) {
      throw new ComplaintListQueryError("Search term is too long");
    }
    const expression = new RegExp(escapeRegex(search), "i");
    clauses.push({
      $or: [
        { subject: expression },
        { title: expression },
        { category: expression },
        { department: expression },
        { location: expression },
        { complaintId: expression },
        { description: expression },
        {
          $and: [
            { isAnonymous: { $ne: true } },
            { submittedBy: expression },
          ],
        },
      ],
    });
  }

  const dateRange =
    typeof filters.dateRange === "string" ? filters.dateRange.trim().toLowerCase() : "";
  if (dateRange && dateRange !== "all") {
    const threshold = new Date(now);
    if (dateRange === "today") {
      threshold.setHours(0, 0, 0, 0);
    } else if (dateRange === "week") {
      threshold.setDate(threshold.getDate() - 7);
    } else if (dateRange === "month") {
      threshold.setDate(threshold.getDate() - 30);
    } else {
      throw new ComplaintListQueryError("Invalid date range filter");
    }
    clauses.push({ submittedAt: { $gte: threshold } });
  }

  if (clauses.length === 0) return {};
  return clauses.length === 1 ? clauses[0] : { $and: clauses };
}

module.exports = {
  DEFAULT_LIMIT,
  MAX_LIMIT,
  MAX_PAGE,
  LIST_PROJECTION,
  ComplaintListQueryError,
  parseComplaintListOptions,
  buildComplaintListFilter,
};
