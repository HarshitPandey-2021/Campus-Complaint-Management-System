const MAX_IMAGES = 3;
const MAX_IMAGE_BYTES = 300 * 1024;
const MAX_PDF_BYTES = 2 * 1024 * 1024;

function validateComplaintUploads(
  files = {},
  retainedImageCount = 0,
  enforceCombinedImageCount = false
) {
  const images = files.images || [];
  const pdfs = files.pdfDocument || [];

  if (images.length > MAX_IMAGES) {
    return "A complaint can have at most 3 images";
  }
  if (pdfs.length > 1) {
    return "A complaint can have at most 1 PDF";
  }
  if (
    enforceCombinedImageCount &&
    retainedImageCount + images.length > MAX_IMAGES
  ) {
    return "A complaint can have at most 3 images";
  }
  if (images.some((image) => image.size > MAX_IMAGE_BYTES)) {
    return "Each uploaded image must be 300 KB or smaller";
  }
  if (pdfs.some((pdf) => pdf.size > MAX_PDF_BYTES)) {
    return "PDF files must be 2 MB or smaller";
  }

  return null;
}

module.exports = { validateComplaintUploads };
