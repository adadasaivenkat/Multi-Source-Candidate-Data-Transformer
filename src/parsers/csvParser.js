const csv = require("csv-parser");
const fs = require("fs");
const path = require("path");

function normalizeHeader(header) {
  return String(header || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
}

function parseCSV(filePath) {
  return new Promise((resolve, reject) => {
    const results = [];
    const sourceId = path.basename(filePath);

    fs.createReadStream(filePath)
      .pipe(csv({ mapHeaders: ({ header }) => normalizeHeader(header) }))
      .on("data", (row) => {
        const hasValue = Object.values(row).some((v) => v && v.trim());
        if (!hasValue) return;

        results.push({
          source: "csv",
          source_id: sourceId,
          id: row.id || null,
          full_name: row.fullname || row.name || row.candidatename || null,
          emails: [row.primaryemail || row.email || row.workemail || row.personalemail].filter(Boolean).map(e => e.trim()),
          phones: [row.mobile || row.phone || row.phonenumber || row.contactnumber].filter(Boolean).map(p => p.trim()),
          current_company: row.organization || row.currentcompany || row.company || null,
          title: row.designation || row.title || null,
          skills: row.skills
            ? row.skills.split(",").map((s) => s.trim()).filter(Boolean)
            : [],
          location_raw: row.location || null,
        });
      })
      .on("end", () => resolve(results))
      .on("error", (err) => reject(err));
  });
}

module.exports = { parseCSV };
