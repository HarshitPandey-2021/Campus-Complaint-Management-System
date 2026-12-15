const test = require("node:test");
const assert = require("node:assert/strict");
const {
  buildDuplicateComplaintIdReport,
} = require("../scripts/reportDuplicateComplaintIds");

function createCollection({
  aggregateResults = [],
  records = [],
  counter = null,
} = {}) {
  let aggregateCall = 0;
  return {
    aggregate() {
      const result = aggregateResults[aggregateCall] || [];
      aggregateCall += 1;
      return { toArray: async () => result };
    },
    find() {
      return {
        sort() {
          return this;
        },
        toArray: async () => records,
      };
    },
    findOne: async () => counter,
  };
}

test("duplicate ID report is read-only, sanitized, and suggests unused IDs", async () => {
  const complaints = createCollection({
    aggregateResults: [
      [
        {
          summary: [{ duplicateValueCount: 1 }],
          groups: [{ _id: "CMP00029", count: 2 }],
        },
      ],
      [
        {
          _id: "record-a",
          complaintId: "CMP00029",
          submittedAt: new Date("2026-01-01T10:00:00.000Z"),
          status: "Pending",
          imageCount: 1,
          hasPdf: false,
          subject: "must not appear",
          email: "private@example.test",
        },
        {
          _id: "record-b",
          complaintId: "CMP00029",
          submittedAt: new Date("2026-01-02T10:00:00.000Z"),
          status: "Resolved",
          imageCount: 0,
          hasPdf: true,
        },
      ],
      [{ _id: null, value: 35 }],
    ],
  });
  const adminLogs = createCollection({
    aggregateResults: [[{ _id: "CMP00029", count: 3 }]],
  });
  const counters = createCollection({ counter: { value: 35 } });

  const report = await buildDuplicateComplaintIdReport(
    complaints,
    adminLogs,
    counters
  );

  assert.equal(report.readOnly, true);
  assert.equal(report.duplicateValueCount, 1);
  assert.equal(report.groups[0].adminLogReferenceCount, 3);
  assert.deepEqual(report.groups[0].candidateReplacementIds, ["CMP00036"]);
  assert.equal(report.groups[0].recordAssignment, "manual-review-required");
  assert.equal(report.groups[0].records.length, 2);
  assert.equal(JSON.stringify(report).includes("must not appear"), false);
  assert.equal(JSON.stringify(report).includes("private@example.test"), false);
  assert.equal(JSON.stringify(report).includes("pdfPublicId"), false);
});

test("duplicate ID report handles a clean database without proposing changes", async () => {
  const complaints = createCollection({
    aggregateResults: [
      [{ summary: [], groups: [] }],
    ],
  });
  const report = await buildDuplicateComplaintIdReport(
    complaints,
    createCollection(),
    createCollection()
  );

  assert.equal(report.duplicateValueCount, 0);
  assert.deepEqual(report.groups, []);
  assert.equal(report.unreportedGroupCount, 0);
});
