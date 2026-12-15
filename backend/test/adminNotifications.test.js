const test = require("node:test");
const assert = require("node:assert/strict");
const complaintsController = require("../src/controllers/complaintsController");

function createResponse() {
  return {
    statusCode: 200,
    body: undefined,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

test("bulk notification read uses one updateMany scoped to the current admin", async () => {
  const updates = [];
  const auditLogs = [];
  const req = {
    user: { userId: "admin-123", role: "admin" },
    app: {
      locals: {
        collections: {
          Complaints: {
            async updateMany(filter, update) {
              updates.push({ filter, update });
              return { modifiedCount: 4 };
            },
          },
          AdminLogs: {
            async insertOne(log) {
              auditLogs.push(log);
            },
          },
        },
      },
    },
  };
  const res = createResponse();

  await complaintsController.markAllNotificationsRead(req, res);

  assert.equal(updates.length, 1);
  assert.deepEqual(updates[0].filter.$and[0].$or[1].readByAdminIds.$nin, [
    "admin-123",
  ]);
  assert.deepEqual(updates[0].update.$addToSet, {
    readByAdminIds: "admin-123",
  });
  assert.equal(auditLogs.length, 1);
  assert.equal(res.body.updatedCount, 4);
});

test("notification count query is scoped to the authenticated admin", async () => {
  let filter;
  const req = {
    user: { userId: "admin-456", role: "admin" },
    app: {
      locals: {
        collections: {
          Complaints: {
            async countDocuments(query) {
              filter = query;
              return 2;
            },
          },
        },
      },
    },
  };
  const res = createResponse();

  await complaintsController.getUnreadNotificationCount(req, res);

  assert.deepEqual(filter.$and[0].$or[1].readByAdminIds.$nin, ["admin-456"]);
  assert.deepEqual(res.body, { count: 2 });
});
