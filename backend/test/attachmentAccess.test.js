const assert = require("node:assert/strict");
const test = require("node:test");
const { ObjectId } = require("mongodb");
const filesController = require("../src/controllers/filesController");
const { cloudinary } = require("../src/config/cloudinary");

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

test("complaint attachment authorization is owner- and role-scoped", () => {
  const complaint = { userId: "student-1" };
  assert.equal(
    filesController.canAccessComplaint(complaint, {
      role: "student",
      userId: "student-1",
    }),
    true
  );
  assert.equal(
    filesController.canAccessComplaint(complaint, {
      role: "student",
      userId: "student-2",
    }),
    false
  );
  assert.equal(
    filesController.canAccessComplaint(complaint, {
      role: "admin",
      userId: "admin-1",
    }),
    true
  );
  assert.equal(
    filesController.canAccessComplaint(complaint, {
      role: "super-admin",
      userId: "root-1",
    }),
    true
  );
});

test("unauthorized students cannot retrieve another complaint's image", async () => {
  const complaintId = new ObjectId();
  const req = {
    params: { complaintId: complaintId.toString(), attachmentId: "image-1" },
    user: { role: "student", userId: "student-2" },
    app: {
      locals: {
        collections: {
          Complaints: {
            findOne: async () => ({
              _id: complaintId,
              userId: "student-1",
              images: [
                {
                  id: "image-1",
                  publicId: "private-id",
                  resourceType: "image",
                  deliveryType: "authenticated",
                },
              ],
            }),
          },
        },
      },
    },
  };
  const res = createResponse();
  await filesController.proxyImage(req, res);
  assert.equal(res.statusCode, 404);
  assert.deepEqual(res.body, { message: "Attachment not found" });
});

test("legacy public PDF references are not fetched or exposed by the protected endpoint", async () => {
  const complaintId = new ObjectId();
  const req = {
    params: { complaintId: complaintId.toString() },
    user: { role: "student", userId: "student-1" },
    app: {
      locals: {
        collections: {
          Complaints: {
            findOne: async () => ({
              _id: complaintId,
              userId: "student-1",
              pdfDocument:
                "https://res.cloudinary.com/demo/raw/upload/v1/report.pdf",
            }),
          },
        },
      },
    },
  };
  const res = createResponse();
  const originalFetch = global.fetch;
  global.fetch = async () => {
    assert.fail("legacy public URL must not be fetched");
  };
  try {
    await filesController.proxyPdf(req, res);
    assert.equal(res.statusCode, 404);
    assert.deepEqual(res.body, { message: "Attachment not found" });
  } finally {
    global.fetch = originalFetch;
  }
});

test("authorized students receive private PDF bytes through the backend proxy", async () => {
  const previousConfig = cloudinary.config();
  const originalFetch = global.fetch;
  const complaintId = new ObjectId();
  const pdfBytes = Buffer.from("%PDF-1.7\nprivate test content");
  const res = {
    statusCode: 200,
    headers: {},
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
    setHeader(name, value) {
      this.headers[name] = value;
    },
    send(body) {
      this.body = body;
      return this;
    },
  };
  cloudinary.config({
    cloud_name: "test-cloud",
    api_key: "test-key",
    api_secret: "test-secret",
  });
  global.fetch = async (url, options) => {
    assert.equal(options.redirect, "error");
    assert.match(String(url), /^https:\/\/res\.cloudinary\.com\//);
    return new Response(pdfBytes, {
      status: 200,
      headers: { "content-type": "application/pdf" },
    });
  };
  try {
    await filesController.proxyPdf(
      {
        params: { complaintId: complaintId.toString() },
        user: { role: "student", userId: "student-1" },
        app: {
          locals: {
            collections: {
              Complaints: {
                findOne: async () => ({
                  _id: complaintId,
                  userId: "student-1",
                  pdfAttachment: {
                    id: "document",
                    publicId: "private/document",
                    resourceType: "raw",
                    deliveryType: "authenticated",
                    format: "pdf",
                    version: 123,
                  },
                }),
              },
            },
          },
        },
      },
      res
    );
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body, pdfBytes);
    assert.equal(res.headers["Cache-Control"], "private, no-store");
    assert.equal(res.headers["Content-Type"], "application/pdf");
  } finally {
    global.fetch = originalFetch;
    cloudinary.config(previousConfig);
  }
});
