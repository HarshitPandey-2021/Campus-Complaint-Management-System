const test = require("node:test");
const assert = require("node:assert/strict");
const { ObjectId } = require("mongodb");
const complaintsController = require("../src/controllers/complaintsController");
const {
  ComplaintListQueryError,
  parseComplaintListOptions,
  buildComplaintListFilter,
} = require("../src/utils/complaintPagination");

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

function createComplaintsCollection({ total = 0, documents = [] } = {}) {
  const state = {};
  return {
    state,
    async countDocuments(query) {
      state.countQuery = query;
      return total;
    },
    find(query, options) {
      state.findQuery = query;
      state.projection = options.projection;
      let offset = 0;
      let limit = 0;
      const cursor = {
        sort(sort) {
          state.sort = sort;
          return cursor;
        },
        skip(value) {
          offset = value;
          state.skip = value;
          return cursor;
        },
        limit(value) {
          limit = value;
          state.limit = value;
          return cursor;
        },
        async toArray() {
          return documents.slice(offset, offset + limit);
        },
      };
      return cursor;
    },
  };
}

test("pagination defaults to 20, caps page size at 50, and rejects invalid values", () => {
  assert.deepEqual(
    {
      requestedPage: parseComplaintListOptions({}).requestedPage,
      limit: parseComplaintListOptions({}).limit,
    },
    { requestedPage: 1, limit: 20 }
  );
  assert.deepEqual(
    {
      requestedPage: parseComplaintListOptions({ page: "3", limit: "500" })
        .requestedPage,
      limit: parseComplaintListOptions({ page: "3", limit: "500" }).limit,
    },
    { requestedPage: 3, limit: 50 }
  );

  for (const query of [
    { page: "0" },
    { page: "-2" },
    { page: "100001" },
    { page: "nope" },
    { limit: "0" },
    { limit: "3.5" },
  ]) {
    assert.throws(() => parseComplaintListOptions(query), ComplaintListQueryError);
  }
});

test("filters are compiled before pagination and user queries are ownership-scoped", () => {
  const now = new Date("2026-04-15T12:00:00Z");
  const options = parseComplaintListOptions({
    status: "in progress",
    priority: "high",
    category: "Room 1",
    search: "chair.*",
    dateRange: "week",
  });
  const query = buildComplaintListFilter(
    options.filters,
    { userId: "student-1", role: "student" },
    { now }
  );

  assert.deepEqual(query.$and[0], { userId: "student-1" });
  assert.deepEqual(query.$and[1], { status: "In Progress" });
  assert.equal(query.$and[2].priority.test("Urgent"), true);
  assert.equal(query.$and[3].category.source, "^Room 1$");
  assert.equal(query.$and[4].$or[0].subject.test("chair.*"), true);
  assert.equal(query.$and[4].$or[0].subject.test("chairXX"), false);
  assert.equal(query.$and[5].submittedAt.$gte.getTime(), now.getTime() - 7 * 86400000);
  assert.deepEqual(
    buildComplaintListFilter({}, { userId: "student-1", role: "student" }),
    { userId: "student-1" }
  );
});

test("admin list response is paginated, stable-sorted, and excludes private or heavy fields", async () => {
  const complaintId = new ObjectId();
  const Complaints = createComplaintsCollection({
    total: 26,
    documents: [
      {
        _id: complaintId,
        complaintId: "CMP-26",
        subject: "Anonymous report",
        description: "private and intentionally long",
        submittedBy: "Hidden Student",
        email: "private@example.test",
        userId: "student-secret",
        isAnonymous: true,
        images: [
          {
            id: "opaque-image-id",
            publicId: "cloud/private-image",
            deliveryType: "authenticated",
          },
        ],
        pdfAttachment: { publicId: "cloud/private-pdf", resourceType: "raw" },
        timeline: [{ status: "Pending", timestamp: new Date() }],
      },
    ],
  });
  const req = {
    query: { page: "2" },
    user: { userId: "admin-1", role: "admin" },
    app: { locals: { collections: { Complaints } } },
  };
  const res = createResponse();

  await complaintsController.getAllComplaints(req, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.page, 2);
  assert.equal(res.body.limit, 20);
  assert.equal(res.body.total, 26);
  assert.equal(res.body.items.length, 0);
  assert.deepEqual(res.body.timeline, []);
  assert.deepEqual(res.body.images, []);
  assert.deepEqual(Complaints.state.sort, { submittedAt: -1, _id: -1 });
  assert.equal(Complaints.state.skip, 20);
  assert.equal(Complaints.state.limit, 20);
  assert.equal(Complaints.state.projection.submittedAt, 1);
  assert.equal("description" in Complaints.state.projection, false);
});

test("maximum page size is enforced and filters are counted before page selection", async () => {
  const Complaints = createComplaintsCollection({ total: 76 });
  const res = createResponse();
  await complaintsController.getAllComplaints(
    {
      query: { page: "3", limit: "500", status: "Resolved" },
      user: { userId: "admin-1", role: "admin" },
      app: { locals: { collections: { Complaints } } },
    },
    res
  );

  assert.equal(Complaints.state.countQuery.status, "Resolved");
  assert.equal(Complaints.state.limit, 50);
  assert.equal(Complaints.state.skip, 50);
  assert.equal(res.body.page, 2);
  assert.equal(res.body.limit, 50);
  assert.equal(res.body.total, 76);
});

test("student /mine list queries remain scoped to the authenticated owner", async () => {
  const Complaints = createComplaintsCollection({ total: 4 });
  const res = createResponse();
  await complaintsController.getUserComplaints(
    {
      query: { status: "Pending" },
      user: { userId: "student-owner", role: "student" },
      app: { locals: { collections: { Complaints } } },
    },
    res
  );

  assert.deepEqual(Complaints.state.countQuery.$and, [
    { userId: "student-owner" },
    { status: "Pending" },
  ]);
  assert.deepEqual(Complaints.state.findQuery, Complaints.state.countQuery);
});

test("list items omit descriptions, anonymous identity, and Cloudinary metadata", async () => {
  const complaintId = new ObjectId();
  const Complaints = createComplaintsCollection({
    total: 1,
    documents: [
      {
        _id: complaintId,
        complaintId: "CMP-1",
        subject: "Anonymous report",
        description: "not returned",
        submittedBy: "Hidden Student",
        email: "private@example.test",
        userId: "student-secret",
        isAnonymous: true,
        images: [
          {
            id: "opaque-image-id",
            publicId: "cloud/private-image",
            deliveryType: "authenticated",
          },
        ],
        pdfAttachment: { publicId: "cloud/private-pdf", resourceType: "raw" },
        timeline: [
          { status: "Pending", message: "submitted", timestamp: new Date() },
        ],
      },
    ],
  });
  const res = createResponse();
  await complaintsController.getAllComplaints(
    {
      query: {},
      user: { userId: "admin-1", role: "admin" },
      app: { locals: { collections: { Complaints } } },
    },
    res
  );

  const item = res.body.items[0];
  assert.equal(item.isAnonymous, true);
  assert.equal("submittedBy" in item, false);
  assert.equal("email" in item, false);
  assert.equal("userId" in item, false);
  assert.equal("description" in item, false);
  assert.equal(JSON.stringify(item).includes("cloud/private"), false);
  assert.deepEqual(item.images, [
    `/api/files/image/${complaintId}/opaque-image-id`,
  ]);
  assert.deepEqual(item.timeline, {
    count: 1,
    latestStatus: "Pending",
    latestAt: item.timeline.latestAt,
  });
  assert.equal(res.body.images[0].count, 1);
});

test("invalid query parameters return 400 before database access", async () => {
  const Complaints = createComplaintsCollection();
  const res = createResponse();
  await complaintsController.listComplaints(
    {
      query: { page: "-1" },
      user: { userId: "student-1", role: "student" },
      app: { locals: { collections: { Complaints } } },
    },
    res
  );
  assert.equal(res.statusCode, 400);
  assert.equal(Complaints.state.countQuery, undefined);
});
