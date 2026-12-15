const { isDeepStrictEqual } = require("node:util");

const COMPLAINT_INDEXES = [
  {
    key: { complaintId: 1 },
    options: {
      unique: true,
      partialFilterExpression: { complaintId: { $type: "string" } },
    },
  },
  { key: { submittedAt: -1 } },
  { key: { userId: 1, submittedAt: -1 } },
  { key: { status: 1, priority: 1 } },
  { key: { readByAdmin: 1, submittedAt: -1 } },
  { key: { category: 1, status: 1 } },
];

const ADMIN_LOG_INDEXES = [
  { key: { adminId: 1, timestamp: -1 } },
  { key: { complaintId: 1, timestamp: -1 } },
];

function getIndexName(index) {
  return (
    index.options?.name ||
    Object.entries(index.key)
      .map(([field, direction]) => `${field}_${direction}`)
      .join("_")
  );
}

async function ensureCollectionIndexes(collection, definitions, label) {
  let existingIndexes = [];
  try {
    existingIndexes = await collection.listIndexes().toArray();
  } catch (error) {
    if (error.code !== 26 && error.codeName !== "NamespaceNotFound") throw error;
  }
  const report = { created: [], alreadyPresent: [] };

  for (const definition of definitions) {
    const name = getIndexName(definition);
    const conflictingName = existingIndexes.find(
      (index) => index.name === name && !isDeepStrictEqual(index.key, definition.key)
    );
    if (conflictingName) {
      throw new Error(
        `Conflicting ${label} index name ${name}; index creation blocked. Resolve it before starting the API.`
      );
    }
    const existing = existingIndexes.find((index) =>
      isDeepStrictEqual(index.key, definition.key)
    );

    if (existing) {
      const expectedOptions = definition.options || {};
      const hasMatchingUnique =
        Boolean(existing.unique) === Boolean(expectedOptions.unique);
      const hasMatchingPartialFilter = isDeepStrictEqual(
        existing.partialFilterExpression,
        expectedOptions.partialFilterExpression
      );
      if (!hasMatchingUnique || !hasMatchingPartialFilter) {
        throw new Error(
          `Conflicting ${label} index definition for ${name}; index creation blocked. Resolve it before starting the API.`
        );
      }
      report.alreadyPresent.push(existing.name || name);
      continue;
    }

    await collection.createIndex(definition.key, definition.options || {});
    report.created.push(name);
  }
  return report;
}

async function findDuplicateComplaintIds(complaints) {
  const [result = { summary: [], conflicts: [] }] = await complaints
    .aggregate([
      { $match: { complaintId: { $type: "string" } } },
      { $group: { _id: "$complaintId", count: { $sum: 1 } } },
      { $match: { count: { $gt: 1 } } },
      {
        $facet: {
          summary: [{ $count: "duplicateValueCount" }],
          conflicts: [{ $sort: { _id: 1 } }, { $limit: 50 }],
        },
      },
    ])
    .toArray();

  return {
    duplicateValueCount: result.summary[0]?.duplicateValueCount || 0,
    conflicts: result.conflicts || [],
  };
}

function logIndexReport(logger, collectionName, report) {
  logger.info(
    `[db-index] ${collectionName}: created=${report.created.join(",") || "none"}; already-present=${report.alreadyPresent.join(",") || "none"}`
  );
}

async function ensureComplaintAndAdminLogIndexes(
  Complaints,
  AdminLogs,
  logger = console
) {
  const duplicateReport = await findDuplicateComplaintIds(Complaints);
  if (duplicateReport.duplicateValueCount > 0) {
    logger.error(
      `[db-index] Complaint unique index blocked: ${JSON.stringify(duplicateReport)}`
    );
    throw new Error(
      `Duplicate complaintId values exist (${duplicateReport.duplicateValueCount} conflicting values; up to 50 shown). Resolve them before creating the unique index.`
    );
  }

  const complaints = await ensureCollectionIndexes(
    Complaints,
    COMPLAINT_INDEXES,
    "Complaints"
  );
  const adminLogs = await ensureCollectionIndexes(
    AdminLogs,
    ADMIN_LOG_INDEXES,
    "AdminLogs"
  );

  logIndexReport(logger, "Complaints", complaints);
  logIndexReport(logger, "AdminLogs", adminLogs);
  return { Complaints: complaints, AdminLogs: adminLogs };
}

module.exports = {
  COMPLAINT_INDEXES,
  ADMIN_LOG_INDEXES,
  ensureComplaintAndAdminLogIndexes,
  findDuplicateComplaintIds,
};
