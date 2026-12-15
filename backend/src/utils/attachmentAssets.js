const crypto = require("node:crypto");
const { cloudinary } = require("../config/cloudinary");

function createPrivateAsset(uploadResult, resourceType) {
  if (!uploadResult?.public_id || !["image", "raw"].includes(resourceType)) {
    throw new Error("Cloudinary did not return valid private asset metadata");
  }
  return {
    id: crypto.randomUUID(),
    publicId: uploadResult.public_id,
    resourceType,
    deliveryType: "authenticated",
    format: uploadResult.format || (resourceType === "raw" ? "pdf" : null),
    version: uploadResult.version || null,
  };
}

function getImageAttachmentId(image, index) {
  return image && typeof image === "object" && typeof image.id === "string"
    ? image.id
    : `legacy-${index}`;
}

function getPrivateDeliveryUrl(asset) {
  if (
    !asset ||
    typeof asset.publicId !== "string" ||
    asset.deliveryType !== "authenticated" ||
    !["image", "raw"].includes(asset.resourceType)
  ) {
    throw new Error("Private attachment metadata is invalid");
  }
  return cloudinary.url(asset.publicId, {
    resource_type: asset.resourceType,
    type: "authenticated",
    secure: true,
    sign_url: true,
    ...(asset.format && { format: asset.format }),
    ...(asset.version && { version: asset.version }),
  });
}

function getPdfAsset(complaint) {
  if (complaint.pdfAttachment) return complaint.pdfAttachment;
  if (
    complaint.pdfPublicId &&
    complaint.pdfAccessMode === "authenticated"
  ) {
    return {
      id: "document",
      publicId: complaint.pdfPublicId,
      resourceType: "raw",
      deliveryType: "authenticated",
      format: "pdf",
    };
  }
  return null;
}

module.exports = {
  createPrivateAsset,
  getImageAttachmentId,
  getPdfAsset,
  getPrivateDeliveryUrl,
};
