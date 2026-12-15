const assert = require("node:assert/strict");
const test = require("node:test");
const {
  inventoryComplaint,
  parseCloudinaryUploadUrl,
} = require("../src/utils/attachmentInventory");

test("inventory classifies private, public-candidate, and unmapped images without exposing URLs", () => {
  const inventory = inventoryComplaint(
    {
      _id: "complaint-1",
      images: [
        {
          id: "private-image",
          publicId: "private-id",
          resourceType: "image",
          deliveryType: "authenticated",
        },
        "https://res.cloudinary.com/demo/image/upload/v1234/complaints/photo.jpg",
        "https://example.com/image.jpg",
      ],
    },
    "demo"
  );

  assert.deepEqual(
    inventory.images.map(({ status }) => status),
    ["private", "public-candidate", "unmapped"]
  );
  assert.equal(inventory.images[1].source.publicId, "complaints/photo");
  assert.equal(inventory.images[1].source.version, 1234);
});

test("inventory identifies a public legacy PDF but leaves malformed references unmapped", () => {
  const publicPdf = inventoryComplaint(
    {
      complaintId: "CMP-1",
      pdfDocument:
        "https://res.cloudinary.com/demo/raw/upload/v9876/complaints/report.pdf",
    },
    "demo"
  );
  const malformedPdf = inventoryComplaint(
    { pdfDocument: "https://example.com/report.pdf" },
    "demo"
  );

  assert.equal(publicPdf.pdf.status, "public-candidate");
  assert.equal(publicPdf.pdf.source.publicId, "complaints/report.pdf");
  assert.equal(malformedPdf.pdf.status, "unmapped");
});

test("inventory includes archived public image and PDF references for manual review", () => {
  const inventory = inventoryComplaint(
    {
      complaintId: "CMP-2",
      legacyAttachments: [
        {
          kind: "image",
          reference:
            "https://res.cloudinary.com/demo/image/upload/v12/complaints/old.jpg",
        },
        {
          kind: "pdf",
          reference: {
            pdfDocument:
              "https://res.cloudinary.com/demo/raw/upload/v13/complaints/old.pdf",
          },
        },
      ],
    },
    "demo"
  );
  assert.deepEqual(
    inventory.archived.map((attachment) => [
      attachment.kind,
      attachment.status,
    ]),
    [
      ["image", "public-candidate"],
      ["pdf", "public-candidate"],
    ]
  );
});

test("Cloudinary URL parser rejects non-Cloudinary, wrong-cloud, and unversioned URLs", () => {
  assert.equal(
    parseCloudinaryUploadUrl(
      "https://attacker.example/demo/image/upload/v1/file.jpg",
      "image",
      "demo"
    ),
    null
  );
  assert.equal(
    parseCloudinaryUploadUrl(
      "https://res.cloudinary.com/other/image/upload/v1/file.jpg",
      "image",
      "demo"
    ),
    null
  );
  assert.equal(
    parseCloudinaryUploadUrl(
      "https://res.cloudinary.com/demo/image/upload/file.jpg",
      "image",
      "demo"
    ),
    null
  );
  assert.equal(
    parseCloudinaryUploadUrl(
      "https://res.cloudinary.com:8443/demo/image/upload/v1/file.jpg",
      "image",
      "demo"
    ),
    null
  );
  assert.equal(
    parseCloudinaryUploadUrl(
      "https://user:pass@res.cloudinary.com/demo/image/upload/v1/file.jpg",
      "image",
      "demo"
    ),
    null
  );
});
