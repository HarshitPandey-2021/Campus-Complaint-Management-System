function toDateExpression(field) {
  return {
    $convert: {
      input: `$${field}`,
      to: "date",
      onError: null,
      onNull: null,
    },
  };
}

function hasValidResolutionExpression() {
  return {
    $and: [
      { $eq: ["$status", "Resolved"] },
      { $ne: ["$_submittedDate", null] },
      { $ne: ["$_resolvedDate", null] },
      { $gte: ["$_resolvedDate", "$_submittedDate"] },
    ],
  };
}

function buildAnalyticsPipeline() {
  return [
    {
      $set: {
        _submittedDate: toDateExpression("submittedAt"),
        _resolvedDate: toDateExpression("resolvedAt"),
      },
    },
    {
      $facet: {
        stats: [
          {
            $group: {
              _id: null,
              total: { $sum: 1 },
              pending: {
                $sum: { $cond: [{ $eq: ["$status", "Pending"] }, 1, 0] },
              },
              inProgress: {
                $sum: { $cond: [{ $eq: ["$status", "In Progress"] }, 1, 0] },
              },
              resolved: {
                $sum: { $cond: [{ $eq: ["$status", "Resolved"] }, 1, 0] },
              },
              rejected: {
                $sum: { $cond: [{ $eq: ["$status", "Rejected"] }, 1, 0] },
              },
            },
          },
        ],
        categories: [
          { $group: { _id: "$category", count: { $sum: 1 } } },
          { $sort: { count: -1, _id: 1 } },
        ],
        priorities: [
          {
            $group: {
              _id: { $ifNull: ["$priority", "UNKNOWN"] },
              count: { $sum: 1 },
            },
          },
          { $sort: { count: -1, _id: 1 } },
        ],
        resolution: [
          { $match: { _submittedDate: { $type: "date" }, _resolvedDate: { $type: "date" } } },
          {
            $set: {
              _resolutionMs: { $subtract: ["$_resolvedDate", "$_submittedDate"] },
            },
          },
          { $match: { status: "Resolved", _resolutionMs: { $gte: 0 } } },
          {
            $group: {
              _id: null,
              avgHours: {
                $avg: { $divide: ["$_resolutionMs", 1000 * 60 * 60] },
              },
              count: { $sum: 1 },
            },
          },
        ],
      },
    },
  ];
}

function buildPublicStatsPipeline() {
  return [
    {
      $set: {
        _submittedDate: toDateExpression("submittedAt"),
        _resolvedDate: toDateExpression("resolvedAt"),
      },
    },
    {
      $group: {
        _id: null,
        totalComplaints: { $sum: 1 },
        totalResolved: {
          $sum: { $cond: [{ $eq: ["$status", "Resolved"] }, 1, 0] },
        },
        resolutionCount: {
          $sum: { $cond: [hasValidResolutionExpression(), 1, 0] },
        },
        avgResolutionHours: {
          $avg: {
            $cond: [
              hasValidResolutionExpression(),
              {
                $divide: [
                  { $subtract: ["$_resolvedDate", "$_submittedDate"] },
                  1000 * 60 * 60,
                ],
              },
              null,
            ],
          },
        },
      },
    },
  ];
}

function buildProfileStatsPipeline(userId) {
  return [
    { $match: { userId } },
    {
      $group: {
        _id: null,
        total: { $sum: 1 },
        pending: {
          $sum: { $cond: [{ $eq: ["$status", "Pending"] }, 1, 0] },
        },
        inProgress: {
          $sum: { $cond: [{ $eq: ["$status", "In Progress"] }, 1, 0] },
        },
        resolved: {
          $sum: { $cond: [{ $eq: ["$status", "Resolved"] }, 1, 0] },
        },
      },
    },
  ];
}

module.exports = {
  buildAnalyticsPipeline,
  buildPublicStatsPipeline,
  buildProfileStatsPipeline,
};
