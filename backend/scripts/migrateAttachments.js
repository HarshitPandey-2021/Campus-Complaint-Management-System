require("dotenv").config();

const crypto = require("node:crypto");
const { MongoClient } = require("mongodb");
const { createPrivateAsset, getPrivateDeliveryUrl } = require("../src/utils/attachmentAssets");
const { inventoryComplaint, parseCloudinaryUploadUrl } = require("../src/utils/attachmentInventory");
const { uploadToCloudinary } = require("../src/utils/cloudinaryUpload");
const { normalizeMongoUri } = require("../src/config/db");

const MAX_BYTES = 10 * 1024 * 1024;
const isApply = process.argv.includes("--apply");
const stagingDatabaseName =
  /(^|[-_])(dev|development|test|testing|stage|staging)([-_]|$)/i;

function isValidImage(buffer) {
  return (
    (buffer.length >= 8 &&
      buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) ||
    (buffer.length >= 3 && buffer[0] === 255 && buffer[1] === 216 && buffer[2] === 255) ||
    (buffer.length >= 6 &&
      ["GIF87a", "GIF89a"].includes(buffer.toString("ascii", 0, 6))) ||
    (buffer.length >= 12 &&
      buffer.toString("ascii", 0, 4) === "RIFF" &&
      buffer.toString("ascii", 8, 12) === "WEBP")
  );
}

async function fetchVerifiedSource(source, resourceType) {
  const response = await fetch(source.url, {
    redirect: "error",
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw new Error("source-unavailable");
  const length = Number(response.headers.get("content-length"));
  if (Number.isFinite(length) && length > MAX_BYTES) {
    throw new Error("source-too-large");
  }
  const buffer = await readLimitedResponse(response);
  const valid =
    resourceType === "image"
      ? isValidImage(buffer)
      : buffer.subarray(0, 5).toString("ascii") === "%PDF-";
  if (!valid) throw new Error("invalid-source-content");
  return buffer;
}

function digest(buffer) {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

function safeFailureReason(error) {
  const knownReasons = new Set([
    "source-unavailable",
    "source-too-large",
    "invalid-source-content",
    "private-verification-failed",
    "private-content-mismatch",
    "record-changed",
  ]);
  return knownReasons.has(error.message)
    ? error.message
    : "migration-operation-failed";
}

async function uploadAndVerify(sourceBuffer, resourceType) {
  const upload = await uploadToCloudinary(sourceBuffer, {
    folder: `campus-complaints/private-migration/${resourceType}`,
    resource_type: resourceType,
    type: "authenticated",
    access_mode: "authenticated",
    ...(resourceType === "raw" && { format: "pdf" }),
  });
  const asset = createPrivateAsset(upload, resourceType);
  const response = await fetch(getPrivateDeliveryUrl(asset), {
    redirect: "error",
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw new Error("private-verification-failed");
  const verifiedBuffer = await readLimitedResponse(response);
  if (
    verifiedBuffer.length > MAX_BYTES ||
    digest(verifiedBuffer) !== digest(sourceBuffer)
  ) {
    throw new Error("private-content-mismatch");
  }
  return asset;
}

async function readLimitedResponse(response) {
  if (!response.body) throw new Error("source-unavailable");
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BYTES) {
      await reader.cancel();
      throw new Error("source-too-large");
    }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks, total);
}

async function migrateComplaint(Complaints, complaint, cloudName, report) {
  const inventory = inventoryComplaint(complaint, cloudName);
  for (const entry of inventory.images) {
    if (entry.status !== "public-candidate") continue;
    const oldImage = complaint.images[entry.index];
    try {
      const sourceBuffer = await fetchVerifiedSource(entry.source, "image");
      const asset = await uploadAndVerify(sourceBuffer, "image");
      const result = await Complaints.updateOne(
        {
          _id: complaint._id,
          [`images.${entry.index}`]: oldImage,
        },
        {
          $set: { [`images.${entry.index}`]: asset },
          $push: {
            legacyAttachments: {
              kind: "image",
              reference: oldImage,
              migratedAt: new Date(),
            },
          },
        }
      );
      if (!result.modifiedCount) throw new Error("record-changed");
      report.images.migrated += 1;
    } catch (error) {
      report.images.failed += 1;
      report.failures.push({
        complaintId: inventory.complaintId,
        attachment: `image-${entry.index + 1}`,
        reason: safeFailureReason(error),
      });
    }
  }

  if (inventory.pdf?.status !== "public-candidate") return;
  try {
    const sourceBuffer = await fetchVerifiedSource(inventory.pdf.source, "raw");
    const asset = await uploadAndVerify(sourceBuffer, "raw");
    const oldReference = {
      pdfDocument: complaint.pdfDocument,
      pdfPublicId: complaint.pdfPublicId || null,
      pdfAccessMode: complaint.pdfAccessMode || null,
    };
    const pdfFilter = {
      _id: complaint._id,
      pdfDocument: complaint.pdfDocument,
      pdfPublicId: Object.hasOwn(complaint, "pdfPublicId")
        ? complaint.pdfPublicId
        : { $exists: false },
      pdfAccessMode: Object.hasOwn(complaint, "pdfAccessMode")
        ? complaint.pdfAccessMode
        : { $exists: false },
      pdfAttachment: Object.hasOwn(complaint, "pdfAttachment")
        ? complaint.pdfAttachment
        : { $exists: false },
    };
    const result = await Complaints.updateOne(
      pdfFilter,
      {
        $set: {
          pdfAttachment: asset,
          pdfDocument: null,
          pdfPublicId: null,
          pdfAccessMode: null,
        },
        $push: {
          legacyAttachments: {
            kind: "pdf",
            reference: oldReference,
            migratedAt: new Date(),
          },
        },
      }
    );
    if (!result.modifiedCount) throw new Error("record-changed");
    report.pdfs.migrated += 1;
  } catch (error) {
    report.pdfs.failed += 1;
    report.failures.push({
      complaintId: inventory.complaintId,
      attachment: "pdf",
      reason: safeFailureReason(error),
    });
  }
}

function assertSafeDatabase() {
  const name = process.env.DB_NAME || "";
  if (
    process.env.NODE_ENV === "production" ||
    process.env.ATTACHMENT_MIGRATION_ENV !== "isolated-staging" ||
    !stagingDatabaseName.test(name)
  ) {
    throw new Error(
      "Attachment migration requires ATTACHMENT_MIGRATION_ENV=isolated-staging and an isolated dev, test, or staging DB_NAME"
    );
  }
  if (isApply) {
    if (
      process.env.ALLOW_ATTACHMENT_MIGRATION !== "1" ||
      process.env.ATTACHMENT_MIGRATION_DB_NAME !== name
    ) {
      throw new Error(
        "Apply requires ALLOW_ATTACHMENT_MIGRATION=1 and an exact ATTACHMENT_MIGRATION_DB_NAME match"
      );
    }
    if (
      !process.env.CLOUDINARY_CLOUD_NAME ||
      !process.env.CLOUDINARY_API_KEY ||
      !process.env.CLOUDINARY_API_SECRET
    ) {
      throw new Error("Cloudinary credentials are required for an apply run");
    }
  }
}

async function run() {
  assertSafeDatabase();
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  if (!cloudName) throw new Error("CLOUDINARY_CLOUD_NAME is required");
  const uri = normalizeMongoUri(process.env.ATTACHMENT_MIGRATION_MONGODB_URI);
  if (!uri) {
    throw new Error("A dedicated isolated ATTACHMENT_MIGRATION_MONGODB_URI is required");
  }

  const client = new MongoClient(uri);
  try {
    await client.connect();
    const complaints = client.db(process.env.DB_NAME).collection("Complaints");
    const report = {
      mode: isApply ? "apply-without-revocation" : "inventory-only",
      images: { total: 0, private: 0, candidates: 0, unmapped: 0, migrated: 0, failed: 0 },
      pdfs: { total: 0, private: 0, candidates: 0, unmapped: 0, migrated: 0, failed: 0 },
      archived: {
        images: { total: 0, private: 0, candidates: 0, unmapped: 0 },
        pdfs: { total: 0, private: 0, candidates: 0, unmapped: 0 },
        unmappedReferences: 0,
      },
      failures: [],
      reviewRequired: [],
    };

    for await (const complaint of complaints.find({})) {
      const inventory = inventoryComplaint(complaint, cloudName);
      report.images.total += inventory.images.length;
      for (const image of inventory.images) {
        report.images[image.status === "private" ? "private" : image.status === "public-candidate" ? "candidates" : "unmapped"] += 1;
        if (image.status === "unmapped") {
          report.reviewRequired.push({
            complaintId: inventory.complaintId,
            attachment: `image-${image.index + 1}`,
            status: "unmapped",
          });
        }
      }
      if (inventory.pdf) {
        report.pdfs.total += 1;
        report.pdfs[
          inventory.pdf.status === "private"
            ? "private"
            : inventory.pdf.status === "public-candidate"
              ? "candidates"
              : "unmapped"
        ] += 1;
        if (inventory.pdf.status === "unmapped") {
          report.reviewRequired.push({
            complaintId: inventory.complaintId,
            attachment: "pdf",
            status: "unmapped",
          });
        }
      }
      for (const attachment of inventory.archived) {
        const category =
          attachment.kind === "image"
            ? report.archived.images
            : attachment.kind === "pdf"
              ? report.archived.pdfs
              : null;
        if (!category) {
          report.archived.unmappedReferences += 1;
          report.reviewRequired.push({
            complaintId: inventory.complaintId,
            attachment: `archived-reference-${attachment.index + 1}`,
            status: "unmapped",
          });
          continue;
        }
        category.total += 1;
        category[
          attachment.status === "private"
            ? "private"
            : attachment.status === "public-candidate"
              ? "candidates"
              : "unmapped"
        ] += 1;
        if (attachment.status !== "private") {
          report.reviewRequired.push({
            complaintId: inventory.complaintId,
            attachment: `archived-${attachment.kind}-${attachment.index + 1}`,
            status: attachment.status,
          });
        }
      }
      if (isApply) {
        await migrateComplaint(complaints, complaint, cloudName, report);
      }
    }

    console.log(JSON.stringify(report, null, 2));
    if (report.failures.length) process.exitCode = 2;
  } finally {
    await client.close();
  }
}

if (require.main === module) {
  run().catch((error) => {
    console.error("Attachment migration stopped:", error.name || "Error");
    process.exitCode = 1;
  });
}

module.exports = {
  fetchVerifiedSource,
  isValidImage,
  uploadAndVerify,
};
