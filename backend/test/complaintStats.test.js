const test = require("node:test");
const assert = require("node:assert/strict");
const complaintsController = require("../src/controllers/complaintsController");
const profileController = require("../src/controllers/profileController");
const {
  buildAnalyticsPipeline,
  buildPublicStatsPipeline,
  buildProfileStatsPipeline,
} = require("../src/utils/complaintStatsPipelines");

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

function createRequest(aggregateResult, user = { userId: "student-1" }) {
  const calls = [];
  const Complaints = {
    aggregate(pipeline) {
      calls.push(pipeline);
      return { toArray: async () => aggregateResult };
    },
  };
  return {
    calls,
    req: {
      user,
      app: { locals: { collections: { Complaints } } },
    },
  };
}

test("analytics uses one facet aggregation and returns status/category/priority/resolution summaries", async () => {
  const { req, calls } = createRequest([
    {
      stats: [
        { total: 8, pending: 2, inProgress: 1, resolved: 4, rejected: 1 },
      ],
      categories: [{ _id: "Electrical", count: 5 }],
      priorities: [{ _id: "High", count: 3 }, { _id: "UNKNOWN", count: 1 }],
      resolution: [{ avgHours: 2.25, count: 2 }],
    },
  ]);
  const res = createResponse();

  await complaintsController.getAnalytics(req, res);

  assert.equal(calls.length, 1);
  assert.equal(calls[0].some((stage) => stage.$facet), true);
  assert.deepEqual(Object.keys(calls[0][1].$facet), [
    "stats",
    "categories",
    "priorities",
    "resolution",
  ]);
  assert.deepEqual(res.body.stats, {
    total: 8,
    pending: 2,
    inProgress: 1,
    resolved: 4,
    rejected: 1,
  });
  assert.deepEqual(res.body.byPriority, { High: 3, UNKNOWN: 1 });
  assert.equal(res.body.avgResolutionTime, 2.25);
  assert.equal(res.body.resolutionCount, 2);
  assert.equal(calls[0][0].$set._submittedDate.$convert.onError, null);
});

test("public stats use one aggregation and return zeros for an empty collection", async () => {
  const { req, calls } = createRequest([]);
  const res = createResponse();

  await complaintsController.getPublicStats(req, res);

  assert.equal(calls.length, 1);
  assert.equal(calls[0].length, 2);
  assert.deepEqual(res.body, {
    totalResolved: 0,
    avgResponseTime: "0 Hrs",
    satisfactionRate: 0,
  });
});

test("public stats calculate satisfaction and rounded average from valid resolved rows", async () => {
  const { req } = createRequest([
    {
      totalComplaints: 4,
      totalResolved: 2,
      resolutionCount: 2,
      avgResolutionHours: 1.6,
    },
  ]);
  const res = createResponse();

  await complaintsController.getPublicStats(req, res);

  assert.deepEqual(res.body, {
    totalResolved: 2,
    avgResponseTime: "2 Hrs",
    satisfactionRate: 50,
  });
});

test("profile stats use one aggregation scoped to the current user and handle no rows", async () => {
  const { req, calls } = createRequest([], {
    userId: "student-owner",
    role: "student",
  });
  const res = createResponse();

  await profileController.getProfileStats(req, res);

  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0][0], { $match: { userId: "student-owner" } });
  assert.deepEqual(res.body, {
    total: 0,
    pending: 0,
    inProgress: 0,
    resolved: 0,
  });
});

test("aggregation pipelines reject invalid and negative resolution intervals", () => {
  const analyticsPipeline = buildAnalyticsPipeline();
  const publicPipeline = buildPublicStatsPipeline();
  const resolutionFacet = analyticsPipeline[1].$facet.resolution;

  assert.equal(resolutionFacet[0].$match._submittedDate.$type, "date");
  assert.deepEqual(resolutionFacet[2].$match, {
    status: "Resolved",
    _resolutionMs: { $gte: 0 },
  });
  assert.equal(
    publicPipeline[1].$group.avgResolutionHours.$avg.$cond[0].$and.length,
    4
  );
  assert.equal(buildProfileStatsPipeline("user-1")[0].$match.userId, "user-1");
});
