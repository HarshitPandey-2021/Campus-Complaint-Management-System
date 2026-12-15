const { isDeepStrictEqual } = require("node:util");

const USER_ID_INDEX_KEY = { userId: 1 };
const INDEX_METADATA_FIELDS = new Set(["v", "key", "name", "ns"]);

function isPlainNonUniqueIndex(index) {
  return (
    !index.unique &&
    Object.keys(index).every((field) => INDEX_METADATA_FIELDS.has(field))
  );
}

function isExpectedUniqueIndex(index) {
  return (
    index.unique === true &&
    !index.sparse &&
    !index.partialFilterExpression &&
    !index.expireAfterSeconds &&
    !index.collation &&
    !index.hidden
  );
}

async function ensurePasswordResetUserIndex(collection, logger = console) {
  const duplicates = await collection
    .aggregate([
      { $group: { _id: "$userId", count: { $sum: 1 } } },
      { $match: { count: { $gt: 1 } } },
      { $limit: 1 },
    ])
    .toArray();
  if (duplicates.length > 0) {
    throw new Error(
      "Duplicate password-reset challenges exist. Resolve them before creating the unique index."
    );
  }

  const indexes = await collection.listIndexes().toArray();
  const expectedName = "userId_1";
  const namedConflict = indexes.find(
    (index) =>
      index.name === expectedName &&
      !isDeepStrictEqual(index.key, USER_ID_INDEX_KEY)
  );
  if (namedConflict) {
    throw new Error(
      `Conflicting PasswordResets index name ${expectedName}; index initialization blocked.`
    );
  }

  const existing = indexes.find((index) =>
    isDeepStrictEqual(index.key, USER_ID_INDEX_KEY)
  );
  if (existing && isExpectedUniqueIndex(existing)) {
    logger.info("[db-index] PasswordResets: userId_1 already present");
    return { status: "already-present", name: existing.name };
  }

  if (existing && !isPlainNonUniqueIndex(existing)) {
    throw new Error(
      `Conflicting PasswordResets index options for ${existing.name}; index initialization blocked.`
    );
  }

  if (existing) {
    await collection.dropIndex(existing.name);
    logger.info(
      `[db-index] PasswordResets: replaced legacy non-unique index ${existing.name} after duplicate check`
    );
  }

  const name = await collection.createIndex(USER_ID_INDEX_KEY, {
    unique: true,
  });
  logger.info(`[db-index] PasswordResets: created=${name}`);
  return { status: "created", name };
}

module.exports = { ensurePasswordResetUserIndex };
