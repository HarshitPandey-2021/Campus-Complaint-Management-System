function parseCloudinaryUploadUrl(value, resourceType, expectedCloudName) {
  if (typeof value !== "string" || !["image", "raw"].includes(resourceType)) {
    return null;
  }
  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (
    url.protocol !== "https:" ||
    url.hostname !== "res.cloudinary.com" ||
    url.username ||
    url.password ||
    (url.port && url.port !== "443") ||
    (expectedCloudName && url.pathname.split("/")[1] !== expectedCloudName)
  ) {
    return null;
  }
  const segments = url.pathname.split("/").filter(Boolean);
  if (segments[1] !== resourceType) return null;
  const uploadIndex = segments.indexOf("upload");
  if (uploadIndex < 2) return null;

  const versionIndex = segments.findIndex(
    (segment, index) => index > uploadIndex && /^v\d+$/.test(segment)
  );
  if (versionIndex < 0 || versionIndex === segments.length - 1) return null;
  const assetSegments = segments.slice(versionIndex + 1);
  const finalSegment = assetSegments[assetSegments.length - 1];
  const formatMatch = /\.([a-z0-9]+)$/i.exec(finalSegment);
  const format = formatMatch?.[1]?.toLowerCase() || null;
  if (resourceType === "image" && format) {
    assetSegments[assetSegments.length - 1] = finalSegment.slice(
      0,
      -formatMatch[0].length
    );
  }
  const publicId = assetSegments.join("/");
  if (!publicId) return null;
  return {
    url: url.toString(),
    publicId,
    resourceType,
    format,
    version: Number(segments[versionIndex].slice(1)),
  };
}

function isPrivateAsset(asset, resourceType) {
  return Boolean(
    asset &&
      typeof asset === "object" &&
      asset.deliveryType === "authenticated" &&
      asset.resourceType === resourceType &&
      typeof asset.publicId === "string" &&
      asset.publicId
  );
}

function getImageReference(image) {
  if (typeof image === "string") return image;
  if (!image || typeof image !== "object") return null;
  return (
    image.sourceUrl ||
    image.url ||
    image.secureUrl ||
    image.secure_url ||
    null
  );
}

function inventoryComplaint(complaint, cloudName) {
  const result = {
    complaintId: complaint.complaintId || String(complaint._id || "unknown"),
    images: [],
    pdf: null,
    archived: [],
  };

  const imageReferences = Array.isArray(complaint.images)
    ? complaint.images
    : [];
  for (const [index, image] of imageReferences.entries()) {
    if (isPrivateAsset(image, "image")) {
      result.images.push({ index, status: "private" });
      continue;
    }
    const source = parseCloudinaryUploadUrl(
      getImageReference(image),
      "image",
      cloudName
    );
    result.images.push({
      index,
      status: source ? "public-candidate" : "unmapped",
      ...(source && { source }),
    });
  }
  if (complaint.images != null && !Array.isArray(complaint.images)) {
    result.images.push({ index: 0, status: "unmapped" });
  }

  const pdfAsset = complaint.pdfAttachment;
  if (isPrivateAsset(pdfAsset, "raw") || (
    complaint.pdfPublicId && complaint.pdfAccessMode === "authenticated"
  )) {
    result.pdf = { status: "private" };
  } else if (
    complaint.pdfAttachment ||
    complaint.pdfDocument ||
    complaint.pdfPublicId
  ) {
    const pdfReference =
      complaint.pdfDocument ||
      complaint.pdfAttachment?.sourceUrl ||
      complaint.pdfAttachment?.url ||
      complaint.pdfAttachment?.secureUrl ||
      complaint.pdfAttachment?.secure_url;
    const source = parseCloudinaryUploadUrl(pdfReference, "raw", cloudName);
    result.pdf = {
      status: source ? "public-candidate" : "unmapped",
      ...(source && { source }),
    };
  }

  const archivedAttachments = Array.isArray(complaint.legacyAttachments)
    ? complaint.legacyAttachments
    : [];
  for (const [index, attachment] of archivedAttachments.entries()) {
    if (attachment?.kind === "image") {
      const source = parseCloudinaryUploadUrl(
        getImageReference(attachment.reference),
        "image",
        cloudName
      );
      result.archived.push({
        index,
        kind: "image",
        status: isPrivateAsset(attachment.reference, "image")
          ? "private"
          : source
            ? "public-candidate"
            : "unmapped",
        ...(source && { source }),
      });
    } else if (attachment?.kind === "pdf") {
      const reference = attachment.reference || {};
      const pdfAsset =
        reference.pdfAttachment ||
        (reference.deliveryType === "authenticated" ? reference : null);
      const source = parseCloudinaryUploadUrl(
        typeof reference === "string"
          ? reference
          : reference.pdfDocument || reference.documentUrl,
        "raw",
        cloudName
      );
      result.archived.push({
        index,
        kind: "pdf",
        status:
          isPrivateAsset(pdfAsset, "raw") ||
          Boolean(
            reference.pdfPublicId &&
              reference.pdfAccessMode === "authenticated"
          )
            ? "private"
            : source
              ? "public-candidate"
              : "unmapped",
        ...(source && { source }),
      });
    } else {
      result.archived.push({
        index,
        kind: "unknown",
        status: "unmapped",
      });
    }
  }
  if (
    complaint.legacyAttachments != null &&
    !Array.isArray(complaint.legacyAttachments)
  ) {
    result.archived.push({
      index: 0,
      kind: "unknown",
      status: "unmapped",
    });
  }
  return result;
}

module.exports = {
  inventoryComplaint,
  isPrivateAsset,
  parseCloudinaryUploadUrl,
};
