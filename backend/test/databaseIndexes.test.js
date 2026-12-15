const test = require("node:test");
const assert = require("node:assert/strict");
const {
  COMPLAINT_INDEXES,
  ADMIN_LOG_INDEXES,
  ensureComplaintAndAdminLogIndexes,
} = require("../src/utils/ensureComplaintIndexes");

class MockCollection {
  constructor(duplicates = []) {
    this.indexes = [{ name: "_id_", key: { _id: 1 } }];
    this.duplicates = duplicates;
    this.created = [];
    this.listCalls = 0;
  }

  aggregate(pipeline) {
    this.duplicatePipeline = pipeline;
    return {
      toArray: async () => [
        {
          summary: this.duplicates.length
            ? [{ duplicateValueCount: this.duplicates.length }]
            : [],
          conflicts: this.duplicates,
        },
      ],
    };
  }

  listIndexes() {
    this.listCalls += 1;
    return { toArray: async () => this.indexes };
  }

  async createIndex(key, options) {
    const name =
      options.name ||
      Object.entries(key)
        .map(([field, direction]) => `${field}_${direction}`)
        .join("_");
    const index = { name, key, ...options };
    this.indexes.push(index);
    this.created.push(index);
    return name;
  }
}

test("creates requested indexes once and reports existing indexes on reinitialization", async () => {
  const complaints = new MockCollection();
  const adminLogs = new MockCollection();
  const log = { info() {}, error() {} };

  const first = await ensureComplaintAndAdminLogIndexes(
    complaints,
    adminLogs,
    log
  );
  const second = await ensureComplaintAndAdminLogIndexes(
    complaints,
    adminLogs,
    log
  );

  assert.equal(first.Complaints.created.length, COMPLAINT_INDEXES.length);
  assert.equal(first.AdminLogs.created.length, ADMIN_LOG_INDEXES.length);
  assert.equal(second.Complaints.created.length, 0);
  assert.equal(second.Complaints.alreadyPresent.length, COMPLAINT_INDEXES.length);
  assert.equal(second.AdminLogs.alreadyPresent.length, ADMIN_LOG_INDEXES.length);
  assert.equal(complaints.created.length, COMPLAINT_INDEXES.length);
  assert.equal(adminLogs.created.length, ADMIN_LOG_INDEXES.length);
  assert.equal(complaints.duplicatePipeline[2].$match.count.$gt, 1);
});

test("duplicate complaint IDs block all requested index creation and report conflicts", async () => {
  const conflicts = [{ _id: "CMP-17", count: 2 }];
  const complaints = new MockCollection(conflicts);
  const adminLogs = new MockCollection();
  const errors = [];
  const logger = { info() {}, error(message) { errors.push(message); } };

  await assert.rejects(
    ensureComplaintAndAdminLogIndexes(complaints, adminLogs, logger),
    /1 conflicting values/
  );

  assert.equal(complaints.listCalls, 0);
  assert.equal(adminLogs.listCalls, 0);
  assert.equal(complaints.created.length, 0);
  assert.equal(adminLogs.created.length, 0);
  assert.match(errors[0], /CMP-17/);
});

test("a conflicting existing complaintId index stops initialization", async () => {
  const complaints = new MockCollection();
  complaints.indexes.push({
    name: "complaintId_1",
    key: { complaintId: 1 },
    unique: false,
  });
  const adminLogs = new MockCollection();

  await assert.rejects(
    ensureComplaintAndAdminLogIndexes(complaints, adminLogs, {
      info() {},
      error() {},
    }),
    /Conflicting Complaints index definition/
  );
  assert.equal(complaints.created.length, 0);
  assert.equal(adminLogs.created.length, 0);
});
