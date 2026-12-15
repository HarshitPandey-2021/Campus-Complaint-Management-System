const assert = require("node:assert/strict");
const test = require("node:test");
const jwt = require("jsonwebtoken");
const { ObjectId } = require("mongodb");
const authController = require("../src/controllers/authController");
const {
  auth,
  legacySessionAuth,
  JWT_AUDIENCE,
  JWT_ISSUER,
} = require("../src/middlewares/auth");
const {
  csrfProtection,
  getClientCookieName,
  setCookie,
} = require("../src/middlewares/csrf");

function createResponse() {
  return {
    statusCode: 200,
    body: undefined,
    headers: {},
    status(code) {
      this.statusCode = code;
      return this;
    },
    append(name, value) {
      this.headers[name] = [...(this.headers[name] || []), value];
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

test("public registration always creates a student, regardless of submitted role", async () => {
  const previousSecret = process.env.JWT_SECRET;
  const previousRefreshSecret = process.env.JWT_REFRESH_SECRET;
  process.env.JWT_SECRET = "test-secret-with-sufficient-entropy";
  process.env.JWT_REFRESH_SECRET = "test-refresh-secret-with-sufficient-entropy";
  const insertedUsers = [];
  const insertedSessions = [];
  const userId = new ObjectId();
  const req = {
    body: {
      name: "Test Student",
      email: "  TEST@example.com ",
      password: "StrongPass!123",
      roll: "R-123",
      role: "super-admin",
    },
    ccmsClient: "student",
    app: {
      locals: {
        collections: {
          Users: {
            find: () => ({ limit: () => ({ toArray: async () => [] }) }),
            insertOne: async (user) => {
              insertedUsers.push(user);
              return { insertedId: userId };
            },
          },
          RefreshSessions: {
            insertOne: async (session) => insertedSessions.push(session),
          },
        },
      },
    },
  };
  const res = createResponse();

  try {
    await authController.register(req, res);
    assert.equal(res.statusCode, 201);
    assert.equal(insertedUsers[0].role, "student");
    assert.equal(insertedUsers[0].email, "test@example.com");
    assert.equal(res.body.user.role, "student");
    assert.equal(Object.hasOwn(res.body.user, "password"), false);
    assert.equal(Object.hasOwn(res.body, "accessToken"), false);
    assert.equal(Object.hasOwn(res.body, "refreshToken"), false);
    const cookieHeaders = res.headers["Set-Cookie"];
    assert.equal(cookieHeaders.length, 2);
    assert.ok(cookieHeaders.every((cookie) => cookie.includes("HttpOnly")));
    assert.ok(cookieHeaders.every((cookie) => cookie.includes("SameSite=Lax")));
    const accessCookie = cookieHeaders.find((cookie) =>
      cookie.startsWith("ccms-student-access=")
    );
    const refreshCookie = cookieHeaders.find((cookie) =>
      cookie.startsWith("ccms-student-refresh=")
    );
    const accessToken = decodeURIComponent(accessCookie.split(";")[0].split("=")[1]);
    const refreshToken = decodeURIComponent(refreshCookie.split(";")[0].split("=")[1]);
    assert.equal(jwt.decode(accessToken).type, undefined);
    const refreshPayload = jwt.decode(refreshToken);
    assert.equal(refreshPayload.type, "refresh");
    assert.equal(insertedSessions[0].jti, refreshPayload.jti);
  } finally {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
    if (previousRefreshSecret === undefined) delete process.env.JWT_REFRESH_SECRET;
    else process.env.JWT_REFRESH_SECRET = previousRefreshSecret;
  }
});

test("authentication resolves the role from the current database user", async () => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "test-secret-with-sufficient-entropy";
  const userId = new ObjectId();
  const token = jwt.sign(
    {
      userId: userId.toString(),
      role: "student",
      authVersion: 2,
    },
    process.env.JWT_SECRET,
    {
      algorithm: "HS256",
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      expiresIn: "1h",
    }
  );
  const req = {
    ccmsClient: "student",
    cookies: { [getClientCookieName("student", "access")]: token },
    app: {
      locals: {
        collections: {
          Users: {
            findOne: async () => ({
              _id: userId,
              email: "admin@example.com",
              role: "super-admin",
              name: "Admin",
              authVersion: 2,
            }),
          },
        },
      },
    },
  };
  const res = createResponse();
  let nextCalled = false;

  try {
    await auth(req, res, () => {
      nextCalled = true;
    });
    assert.equal(nextCalled, true);
    assert.equal(req.user.role, "super-admin");
  } finally {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  }
});

test("authentication rejects bearer-only tokens and refresh cookies as access tokens", async () => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "test-secret-with-sufficient-entropy";
  const token = jwt.sign(
    {
      userId: new ObjectId().toString(),
      type: "refresh",
    },
    process.env.JWT_SECRET,
    {
      algorithm: "HS256",
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      expiresIn: "1h",
    }
  );
  const req = {
    ccmsClient: "student",
    headers: { authorization: `Bearer ${token}` },
    cookies: { [getClientCookieName("student", "access")]: token },
    app: { locals: { collections: { Users: { findOne: async () => null } } } },
  };
  const res = createResponse();

  try {
    await auth(req, res, () => assert.fail("next should not be called"));
    assert.equal(res.statusCode, 401);
  } finally {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  }
});

test("authentication rejects an expired access cookie", async () => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "test-secret-with-sufficient-entropy";
  const userId = new ObjectId();
  const token = jwt.sign(
    { userId: userId.toString(), role: "student", authVersion: 0 },
    process.env.JWT_SECRET,
    {
      algorithm: "HS256",
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      expiresIn: -1,
    }
  );
  const req = {
    ccmsClient: "student",
    cookies: { [getClientCookieName("student", "access")]: token },
    app: {
      locals: {
        collections: { Users: { findOne: async () => assert.fail("expired token queried user") } },
      },
    },
  };
  const res = createResponse();
  try {
    await auth(req, res, () => assert.fail("next should not be called"));
    assert.equal(res.statusCode, 401);
  } finally {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  }
});

test("legacy session migration accepts an unexpired signed token without newer claims", async () => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "test-secret-with-sufficient-entropy";
  const userId = new ObjectId();
  const token = jwt.sign(
    { userId: userId.toString(), role: "student" },
    process.env.JWT_SECRET,
    { algorithm: "HS256", expiresIn: "1h" }
  );
  const req = {
    headers: { authorization: `Bearer ${token}` },
    get(name) {
      return this.headers[name.toLowerCase()];
    },
    app: {
      locals: {
        collections: {
          Users: {
            findOne: async () => ({
              _id: userId,
              email: "student@example.com",
              role: "student",
              name: "Student",
              authVersion: 0,
            }),
          },
        },
      },
    },
  };
  const res = createResponse();
  let nextCalled = false;
  try {
    await legacySessionAuth(req, res, () => {
      nextCalled = true;
    });
    assert.equal(nextCalled, true);
    assert.equal(req.user.role, "student");
  } finally {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  }
});

test("refresh tokens rotate once and reject replay", async () => {
  const previousSecret = process.env.JWT_SECRET;
  const previousRefreshSecret = process.env.JWT_REFRESH_SECRET;
  process.env.JWT_SECRET = "test-secret-with-sufficient-entropy";
  process.env.JWT_REFRESH_SECRET = "test-refresh-secret-with-sufficient-entropy";
  const userId = new ObjectId();
  const refreshToken = jwt.sign(
    {
      userId: userId.toString(),
      role: "student",
      authVersion: 0,
      type: "refresh",
      jti: "refresh-session-once",
    },
    process.env.JWT_REFRESH_SECRET,
    {
      algorithm: "HS256",
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      expiresIn: "1h",
    }
  );
  let consumptionCount = 0;
  const insertedSessions = [];
  const req = {
    ccmsClient: "student",
    cookies: { [getClientCookieName("student", "refresh")]: refreshToken },
    app: {
      locals: {
        collections: {
          Users: {
            findOne: async () => ({
              _id: userId,
              email: "student@example.com",
              role: "student",
              name: "Student",
              authVersion: 0,
            }),
          },
          RefreshSessions: {
            updateOne: async () => ({
              modifiedCount: ++consumptionCount === 1 ? 1 : 0,
            }),
            insertOne: async (session) => insertedSessions.push(session),
          },
        },
      },
    },
  };
  const firstResponse = createResponse();
  const replayResponse = createResponse();
  try {
    await authController.refresh(req, firstResponse);
    assert.equal(firstResponse.statusCode, 200);
    assert.equal(Object.hasOwn(firstResponse.body, "accessToken"), false);
    assert.equal(firstResponse.headers["Set-Cookie"].length, 2);
    assert.equal(insertedSessions.length, 1);

    await authController.refresh(req, replayResponse);
    assert.equal(replayResponse.statusCode, 401);
    assert.equal(insertedSessions.length, 1);
  } finally {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
    if (previousRefreshSecret === undefined) delete process.env.JWT_REFRESH_SECRET;
    else process.env.JWT_REFRESH_SECRET = previousRefreshSecret;
  }
});

test("refresh rejects expired refresh cookies", async () => {
  const previousSecret = process.env.JWT_SECRET;
  const previousRefreshSecret = process.env.JWT_REFRESH_SECRET;
  process.env.JWT_SECRET = "test-secret-with-sufficient-entropy";
  process.env.JWT_REFRESH_SECRET = "test-refresh-secret-with-sufficient-entropy";
  const token = jwt.sign(
    {
      userId: new ObjectId().toString(),
      type: "refresh",
      jti: "expired-refresh-session",
    },
    process.env.JWT_REFRESH_SECRET,
    {
      algorithm: "HS256",
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      expiresIn: -1,
    }
  );
  const req = {
    ccmsClient: "student",
    cookies: { [getClientCookieName("student", "refresh")]: token },
    app: {
      locals: {
        collections: {
          Users: { findOne: async () => assert.fail("expired token queried user") },
        },
      },
    },
  };
  const res = createResponse();
  try {
    await authController.refresh(req, res);
    assert.equal(res.statusCode, 401);
  } finally {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
    if (previousRefreshSecret === undefined) delete process.env.JWT_REFRESH_SECRET;
    else process.env.JWT_REFRESH_SECRET = previousRefreshSecret;
  }
});

test("logout invalidates account sessions and clears app-scoped cookies", async () => {
  let updatedUser;
  let deletedSessions;
  const userId = new ObjectId();
  const req = {
    ccmsClient: "student",
    user: { userId: userId.toString(), role: "student" },
    app: {
      locals: {
        collections: {
          Users: {
            updateOne: async (filter, update) => {
              updatedUser = { filter, update };
            },
          },
          RefreshSessions: {
            deleteMany: async (filter) => {
              deletedSessions = filter;
            },
          },
        },
      },
    },
  };
  const res = createResponse();
  await authController.logout(req, res);
  assert.equal(res.statusCode, 200);
  assert.equal(updatedUser.filter._id.toString(), userId.toString());
  assert.equal(updatedUser.update.$inc.authVersion, 1);
  assert.deepEqual(deletedSessions, { userId: userId.toString() });
  assert.equal(res.headers["Set-Cookie"].length, 2);
  assert.ok(res.headers["Set-Cookie"].every((cookie) => /Max-Age=0/.test(cookie)));
});

test("production session cookies use Secure and the __Host- prefix", () => {
  const previousNodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  const res = createResponse();
  try {
    setCookie(res, getClientCookieName("admin", "access"), "opaque", {
      httpOnly: true,
    });
    assert.match(res.headers["Set-Cookie"][0], /^__Host-ccms-admin-access=/);
    assert.match(res.headers["Set-Cookie"][0], /; Secure/);
    assert.match(res.headers["Set-Cookie"][0], /; Path=\//);
    assert.match(res.headers["Set-Cookie"][0], /; HttpOnly/);
    assert.match(res.headers["Set-Cookie"][0], /; SameSite=Lax/);
  } finally {
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
  }
});

test("CSRF protection rejects missing tokens and untrusted origins", () => {
  const res = createResponse();
  const baseRequest = {
    method: "POST",
    ccmsClient: "student",
    cookies: { [getClientCookieName("student", "csrf")]: "valid-token" },
    get(name) {
      return this.headers[name.toLowerCase()];
    },
    headers: {
      origin: "http://localhost:5174",
      "x-csrf-token": "invalid-token",
    },
  };
  csrfProtection(baseRequest, res, () => assert.fail("next called"));
  assert.equal(res.statusCode, 403);

  const missingToken = {
    ...baseRequest,
    headers: { origin: "http://localhost:5174" },
  };
  csrfProtection(missingToken, res, () => assert.fail("next called"));
  assert.equal(res.statusCode, 403);

  const untrusted = {
    ...baseRequest,
    headers: { origin: "https://attacker.example", "x-csrf-token": "valid-token" },
  };
  csrfProtection(untrusted, res, () => assert.fail("next called"));
  assert.equal(res.statusCode, 403);
});
