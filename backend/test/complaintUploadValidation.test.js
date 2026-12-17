const test = require("node:test");
const assert = require("node:assert/strict");
const { validateComplaintUploads } = require("../src/utils/complaintUploadValidation");

test("enforces image count and the combined retained image limit", () => {
  assert.match(
    validateComplaintUploads(
      { images: Array.from({ length: 4 }, () => ({ size: 10 })) },
      0,
      true
    ),
    /at most 3 images/
  );
  assert.match(
    validateComplaintUploads({ images: [{ size: 10 }] }, 3, true),
    /at most 3 images/
  );
  assert.equal(
    validateComplaintUploads({ images: [{ size: 10 }] }, 2, true),
    null
  );
});

test("enforces the compressed image and PDF byte ceilings", () => {
  assert.match(
    validateComplaintUploads({ images: [{ size: 300 * 1024 + 1 }] }),
    /300 KB/
  );
  assert.match(
    validateComplaintUploads({ pdfDocument: [{ size: 2 * 1024 * 1024 + 1 }] }),
    /2 MB/
  );
  assert.equal(
    validateComplaintUploads({
      images: [{ size: 300 * 1024 }],
      pdfDocument: [{ size: 2 * 1024 * 1024 }],
    }),
    null
  );
});
