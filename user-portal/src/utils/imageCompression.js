export const MAX_COMPLAINT_IMAGES = 3;
export const MAX_IMAGE_SOURCE_BYTES = 10 * 1024 * 1024;
export const MAX_COMPRESSED_IMAGE_BYTES = 300 * 1024;
export const MAX_PDF_BYTES = 2 * 1024 * 1024;

const SUPPORTED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

export function getImageValidationError(file) {
  if (!file || !SUPPORTED_IMAGE_TYPES.has(file.type)) {
    return "Choose a JPG, PNG, or WebP image. Animated and unsupported formats are not accepted.";
  }
  if (file.size > MAX_IMAGE_SOURCE_BYTES) {
    return "Each source image must be 10 MB or smaller.";
  }
  return null;
}

export function getPdfValidationError(file) {
  if (!file || file.type !== "application/pdf") {
    return "Choose a PDF document.";
  }
  if (file.size > MAX_PDF_BYTES) {
    return "PDF files must be 2 MB or smaller.";
  }
  return null;
}

export function getImageCountError(currentCount, addedCount) {
  if (currentCount + addedCount > MAX_COMPLAINT_IMAGES) {
    return `A complaint can have at most ${MAX_COMPLAINT_IMAGES} images.`;
  }
  return null;
}

function canvasToBlob(canvas, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Your browser could not compress this image."));
    }, "image/webp", quality);
  });
}

export async function compressImageFile(
  file,
  { targetBytes = MAX_COMPRESSED_IMAGE_BYTES } = {}
) {
  const validationError = getImageValidationError(file);
  if (validationError) throw new Error(validationError);

  if (typeof createImageBitmap !== "function" || typeof document === "undefined") {
    throw new Error("Image compression is not supported by this browser.");
  }

  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("This image could not be decoded. Try a different image.");
  }

  try {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Your browser could not prepare this image.");

    let scale = Math.min(1, 2560 / Math.max(bitmap.width, bitmap.height));
    let quality = 0.84;
    let blob;

    for (let attempt = 0; attempt < 14; attempt += 1) {
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      blob = await canvasToBlob(canvas, quality);

      if (blob.size <= targetBytes) {
        const baseName = file.name.replace(/\.[^.]+$/, "") || "complaint-image";
        const extension = blob.type === "image/webp" ? "webp" : "png";
        return new File([blob], `${baseName}.${extension}`, {
          type: blob.type || "image/png",
          lastModified: file.lastModified,
        });
      }

      if (quality > 0.48) {
        quality = Math.max(0.48, quality - 0.12);
      } else {
        scale *= 0.82;
        quality = 0.76;
      }
    }

    throw new Error("This image could not be reduced below 300 KB. Choose a smaller image.");
  } finally {
    bitmap.close?.();
  }
}
