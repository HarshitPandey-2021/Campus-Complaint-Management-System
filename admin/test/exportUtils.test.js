import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { exportToExcel } from "../src/utils/exportUtils.js";

const originalXlsx = globalThis.XLSX;

afterEach(() => {
  if (originalXlsx === undefined) delete globalThis.XLSX;
  else globalThis.XLSX = originalXlsx;
});

test("exports complaint rows through the SheetJS workbook API", async () => {
  const writes = [];
  globalThis.XLSX = {
    utils: {
      aoa_to_sheet(rows) {
        return { rows };
      },
      sheet_add_aoa(sheet, rows, options) {
        sheet.rows.push({ rows, options });
      },
      book_new() {
        return { sheets: [] };
      },
      book_append_sheet(workbook, worksheet, name) {
        workbook.sheets.push({ worksheet, name });
      },
    },
    writeFile(workbook, filename) {
      writes.push({ workbook, filename });
    },
  };

  await exportToExcel(
    [
      {
        _id: "complaint-1",
        title: "Broken classroom fan",
        category: "Fan",
        status: "Pending",
        priority: "High",
        submittedBy: "Student",
        submittedAt: "2026-01-02T00:00:00.000Z",
      },
    ],
    "complaints.xlsx"
  );

  assert.equal(writes.length, 1);
  assert.equal(writes[0].filename, "complaints.xlsx");
  assert.equal(writes[0].workbook.sheets[0].name, "Complaints");
  assert.equal(
    writes[0].workbook.sheets[0].worksheet.rows.at(-1).rows[0][1],
    "Broken classroom fan"
  );
});
