import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import {
  compressImageFile,
  getImageCountError,
  getImageValidationError,
  getPdfValidationError,
  MAX_COMPRESSED_IMAGE_BYTES,
  MAX_PDF_BYTES,
} from "../src/utils/imageCompression.js";

const originalCreateImageBitmap = globalThis.createImageBitmap;
const originalDocument = globalThis.document;

afterEach(() => {
  globalThis.createImageBitmap = originalCreateImageBitmap;
  globalThis.document = originalDocument;
});

test("validates image types, source size, and the complaint image count", () => {
  assert.match(
    getImageValidationError(new File(["x"], "animation.gif", { type: "image/gif" })),
    /JPG, PNG, or WebP/
  );
  assert.match(
    getImageValidationError(
      new File([new Uint8Array(10 * 1024 * 1024 + 1)], "large.png", {
        type: "image/png",
      })
    ),
    /10 MB/
  );
  assert.equal(getImageCountError(2, 1), null);
  assert.match(getImageCountError(3, 1), /at most 3 images/);
});

test("validates PDF type and the 2 MB PDF limit", () => {
  assert.match(
    getPdfValidationError(new File(["x"], "notes.txt", { type: "text/plain" })),
    /PDF document/
  );
  assert.match(
    getPdfValidationError(
      new File([new Uint8Array(MAX_PDF_BYTES + 1)], "large.pdf", {
        type: "application/pdf",
      })
    ),
    /2 MB/
  );
  assert.equal(
    getPdfValidationError(new File(["pdf"], "notes.pdf", { type: "application/pdf" })),
    null
  );
});

test("compresses supported images to the configured output ceiling", async () => {
  globalThis.createImageBitmap = async () => ({
    width: 1200,
    height: 900,
    close() {},
  });
  globalThis.document = {
    createElement() {
      return {
        getContext: () => ({ clearRect() {}, drawImage() {} }),
        toBlob(callback) {
          callback(new Blob([new Uint8Array(200 * 1024)], { type: "image/webp" }));
        },
      };
    },
  };

  const result = await compressImageFile(
    new File(["source"], "damage.jpg", { type: "image/jpeg" })
  );

  assert.equal(result.type, "image/webp");
  assert.equal(result.name, "damage.webp");
  assert.ok(result.size <= MAX_COMPRESSED_IMAGE_BYTES);
});

test("reports decode and encode failures rather than returning the original image", async () => {
  globalThis.document = {
    createElement() {
      return {
        getContext: () => ({ clearRect() {}, drawImage() {} }),
        toBlob(callback) {
          callback(null);
        },
      };
    },
  };
  globalThis.createImageBitmap = async () => {
    throw new Error("decode failed");
  };
  await assert.rejects(
    compressImageFile(new File(["source"], "damage.jpg", { type: "image/jpeg" })),
    /could not be decoded/
  );

  globalThis.createImageBitmap = async () => ({
    width: 1,
    height: 1,
    close() {},
  });
  globalThis.document = {
    createElement() {
      return {
        getContext: () => ({ clearRect() {}, drawImage() {} }),
        toBlob(callback) {
          callback(null);
        },
      };
    },
  };
  await assert.rejects(
    compressImageFile(new File(["source"], "damage.jpg", { type: "image/jpeg" })),
    /could not compress/
  );
});
