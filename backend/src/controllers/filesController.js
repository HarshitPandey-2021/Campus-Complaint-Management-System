const { ObjectId } = require("mongodb");
const {
  getImageAttachmentId,
  getPdfAsset,
  getPrivateDeliveryUrl,
} = require("../utils/attachmentAssets");

const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

async function readLimitedResponse(response) {
  if (!response.body) {
    throw new Error("Attachment response has no body");
  }
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_ATTACHMENT_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks, total);
}

function canAccessComplaint(complaint, user) {
  if (["admin", "super-admin"].includes(user.role)) return true;
  return user.role === "student" && String(complaint.userId) === user.userId;
}

async function sendPrivateAsset(req, res, asset, contentType) {
  const assetUrl = getPrivateDeliveryUrl(asset);
  const response = await fetch(assetUrl, { redirect: "error" });
  if (!response.ok) {
    return res.status(404).json({ message: "Attachment not found" });
  }
  const upstreamType = response.headers.get("content-type") || "";
  if (!upstreamType.toLowerCase().startsWith(contentType)) {
    return res.status(404).json({ message: "Attachment not found" });
  }
  const contentLength = Number(response.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_ATTACHMENT_BYTES) {
    return res.status(413).json({ message: "Attachment is too large" });
  }
  const buffer = await readLimitedResponse(response);
  if (!buffer) {
    return res.status(413).json({ message: "Attachment is too large" });
  }

  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Content-Type", contentType === "image/" ? upstreamType : "application/pdf");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader(
    "Content-Disposition",
    contentType === "image/" ? "inline" : 'inline; filename="complaint.pdf"'
  );
  return res.send(buffer);
}

async function findAuthorizedComplaint(req, res) {
  const complaintId = req.params.complaintId;
  if (!ObjectId.isValid(complaintId)) {
    res.status(404).json({ message: "Attachment not found" });
    return null;
  }
  const { Complaints } = req.app.locals.collections;
  const complaint = await Complaints.findOne({
    _id: new ObjectId(complaintId),
  });
  if (!complaint || !canAccessComplaint(complaint, req.user)) {
    res.status(404).json({ message: "Attachment not found" });
    return null;
  }
  return complaint;
}

async function proxyImage(req, res) {
  try {
    const complaint = await findAuthorizedComplaint(req, res);
    if (!complaint) return;
    if (!/^[\w-]{1,80}$/.test(req.params.attachmentId)) {
      return res.status(404).json({ message: "Attachment not found" });
    }

    const image = (complaint.images || []).find(
      (item, index) =>
        item &&
        typeof item === "object" &&
        getImageAttachmentId(item, index) === req.params.attachmentId
    );
    if (!image) {
      return res.status(404).json({ message: "Attachment not found" });
    }
    return await sendPrivateAsset(req, res, image, "image/");
  } catch (error) {
    console.error("Image proxy error:", error.name);
    return res.status(500).json({ message: "Unable to fetch attachment" });
  }
}

async function proxyPdf(req, res) {
  try {
    const complaint = await findAuthorizedComplaint(req, res);
    if (!complaint) return;
    const asset = getPdfAsset(complaint);
    if (!asset) {
      return res.status(404).json({ message: "Attachment not found" });
    }
    return await sendPrivateAsset(req, res, asset, "application/pdf");
  } catch (error) {
    console.error("PDF proxy error:", error.name);
    return res.status(500).json({ message: "Unable to fetch attachment" });
  }
}

module.exports = { proxyImage, proxyPdf, canAccessComplaint };
