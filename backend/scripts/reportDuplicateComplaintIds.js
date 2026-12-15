const { MongoClient } = require("mongodb");
const { normalizeMongoUri } = require("../src/config/db");

const DUPLICATE_REPORT_LIMIT = 50;

function toBigInt(value) {
  const text = value == null ? "0" : String(value);
  return /^\d+$/.test(text) ? BigInt(text) : 0n;
}

function formatComplaintId(sequence) {
  return `CMP${sequence.toString().padStart(5, "0")}`;
}

async function buildDuplicateComplaintIdReport(
  Complaints,
  AdminLogs,
  Counters
) {
  const [duplicateResult = { summary: [], groups: [] }] = await Complaints
    .aggregate([
      { $match: { complaintId: { $type: "string" } } },
      { $group: { _id: "$complaintId", count: { $sum: 1 } } },
      { $match: { count: { $gt: 1 } } },
      {
        $facet: {
          summary: [{ $count: "duplicateValueCount" }],
          groups: [{ $sort: { _id: 1 } }, { $limit: DUPLICATE_REPORT_LIMIT }],
        },
      },
    ])
    .toArray();

  const duplicateValueCount =
    duplicateResult.summary[0]?.duplicateValueCount || 0;
  const duplicateGroups = duplicateResult.groups || [];
  const report = {
    readOnly: true,
    duplicateValueCount,
    groups: [],
    unreportedGroupCount: Math.max(
      0,
      duplicateValueCount - duplicateGroups.length
    ),
    notes: [
      "No database records are modified by this report.",
      "Choose which record keeps each existing complaintId after reviewing the records.",
      "AdminLogs references are counted by complaintId but cannot be mapped automatically to a duplicate record.",
    ],
  };

  if (duplicateGroups.length === 0) return report;

  const complaintIds = duplicateGroups.map((group) => group._id);
  const [records, adminLogCounts, maxSequenceResult, counter] =
    await Promise.all([
      Complaints.aggregate([
        { $match: { complaintId: { $in: complaintIds } } },
        {
          $project: {
            _id: { $toString: "$_id" },
            complaintId: 1,
            submittedAt: 1,
            status: 1,
            imageCount: {
              $cond: [
                { $isArray: "$images" },
                { $size: "$images" },
                { $cond: [{ $eq: [{ $ifNull: ["$images", null] }, null] }, 0, 1] },
              ],
            },
            hasPdf: {
              $or: [
                {
                  $ne: [
                    { $ifNull: ["$pdfAttachment", null] },
                    null,
                  ],
                },
                {
                  $ne: [
                    { $ifNull: ["$pdfDocument", null] },
                    null,
                  ],
                },
                {
                  $ne: [
                    { $ifNull: ["$pdfPublicId", null] },
                    null,
                  ],
                },
              ],
            },
          },
        },
        { $sort: { complaintId: 1, submittedAt: 1, _id: 1 } },
      ]).toArray(),
      AdminLogs.aggregate([
        { $match: { complaintId: { $in: complaintIds } } },
        { $group: { _id: "$complaintId", count: { $sum: 1 } } },
      ]).toArray(),
      Complaints.aggregate([
        { $match: { complaintId: /^CMP\d+$/ } },
        {
          $project: {
            sequence: {
              $convert: {
                input: { $substrBytes: ["$complaintId", 3, 100] },
                to: "long",
                onError: 0,
                onNull: 0,
              },
            },
          },
        },
        { $group: { _id: null, value: { $max: "$sequence" } } },
      ]).toArray(),
      Counters.findOne({ _id: "complaintId" }),
    ]);

  let nextSequence =
    toBigInt(maxSequenceResult[0]?.value) > toBigInt(counter?.value)
      ? toBigInt(maxSequenceResult[0]?.value)
      : toBigInt(counter?.value);
  const adminLogCountByComplaintId = new Map(
    adminLogCounts.map((entry) => [entry._id, entry.count])
  );

  report.groups = duplicateGroups.map((group) => {
    const replacementCandidates = [];
    for (let index = 1; index < group.count; index += 1) {
      nextSequence += 1n;
      replacementCandidates.push(formatComplaintId(nextSequence));
    }

    return {
      complaintId: group._id,
      recordCount: group.count,
      records: records
        .filter((record) => record.complaintId === group._id)
        .map((record) => ({
          recordId: record._id,
          submittedAt:
            record.submittedAt instanceof Date
              ? record.submittedAt.toISOString()
              : null,
          status: typeof record.status === "string" ? record.status : null,
          imageCount: record.imageCount,
          hasPdf: Boolean(record.hasPdf),
        })),
      adminLogReferenceCount:
        adminLogCountByComplaintId.get(group._id) || 0,
      candidateReplacementIds: replacementCandidates,
      recordAssignment: "manual-review-required",
    };
  });

  return report;
}

async function main() {
  require("dotenv").config();
  const uri = normalizeMongoUri(process.env.MONGODB_URI);
  const dbName = process.env.DB_NAME;
  if (!uri || !dbName) {
    throw new Error("MONGODB_URI and DB_NAME are required for the read-only report");
  }

  const client = new MongoClient(uri);
  try {
    await client.connect();
    const db = client.db(dbName);
    const report = await buildDuplicateComplaintIdReport(
      db.collection("Complaints"),
      db.collection("AdminLogs"),
      db.collection("Counters")
    );
    console.log(JSON.stringify(report, null, 2));
  } finally {
    await client.close();
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error("Duplicate complaint ID report failed:", error.name || "Error");
    process.exitCode = 1;
  });
}

module.exports = { buildDuplicateComplaintIdReport };
