const test = require("node:test");
const assert = require("node:assert/strict");
const {
  ensurePasswordResetUserIndex,
} = require("../src/utils/ensurePasswordResetUserIndex");

class MockCollection {
  constructor(indexes = [], duplicates = []) {
    this.indexes = indexes;
    this.duplicates = duplicates;
    this.dropped = [];
    this.created = [];
  }

  aggregate() {
    return { toArray: async () => this.duplicates };
  }

  listIndexes() {
    return { toArray: async () => this.indexes };
  }

  async dropIndex(name) {
    this.dropped.push(name);
    this.indexes = this.indexes.filter((index) => index.name !== name);
  }

  async createIndex(key, options) {
    const name = "userId_1";
    this.created.push({ key, options, name });
    this.indexes.push({ name, key, ...options });
    return name;
  }
}

test("replaces a legacy non-unique userId index after checking for duplicates", async () => {
  const collection = new MockCollection([
    { name: "_id_", key: { _id: 1 }, v: 2 },
    { name: "userId_1", key: { userId: 1 }, v: 2 },
  ]);
  const logs = [];

  const result = await ensurePasswordResetUserIndex(collection, {
    info: (message) => logs.push(message),
  });

  assert.deepEqual(collection.dropped, ["userId_1"]);
  assert.equal(collection.created.length, 1);
  assert.equal(collection.created[0].options.unique, true);
  assert.equal(result.status, "created");
  assert.match(logs[0], /replaced legacy non-unique index/);
});

test("does not replace an index when duplicate password-reset records exist", async () => {
  const collection = new MockCollection(
    [{ name: "userId_1", key: { userId: 1 }, v: 2 }],
    [{ _id: "user-1", count: 2 }]
  );

  await assert.rejects(
    ensurePasswordResetUserIndex(collection, { info() {} }),
    /Duplicate password-reset challenges/
  );
  assert.deepEqual(collection.dropped, []);
  assert.equal(collection.created.length, 0);
});

test("recognizes an already-correct unique userId index", async () => {
  const collection = new MockCollection([
    { name: "userId_1", key: { userId: 1 }, unique: true, v: 2 },
  ]);

  const result = await ensurePasswordResetUserIndex(collection, {
    info() {},
  });

  assert.equal(result.status, "already-present");
  assert.deepEqual(collection.dropped, []);
  assert.equal(collection.created.length, 0);
});
