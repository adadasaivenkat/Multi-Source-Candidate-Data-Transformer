const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const { runPipeline } = require("./src/pipeline");

const app = express();
const PORT = process.env.PORT || 3000;

const uploadDir = path.join(__dirname, "uploads");
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => cb(null, Date.now() + "-" + Math.round(Math.random() * 1e6) + "-" + file.originalname),
});
const upload = multer({ storage, limits: { fileSize: 10 * 1024 * 1024 } });

app.use(express.static(path.join(__dirname, "public")));

app.post(
  "/api/transform",
  upload.fields([
    { name: "csv", maxCount: 10 },
    { name: "resume", maxCount: 10 },
    { name: "config", maxCount: 1 },
  ]),
  async (req, res) => {
    const uploadedFiles = [];
    try {
      const files = req.files || {};
      const csvFiles = files["csv"] || [];
      const resumeFiles = files["resume"] || [];
      const configFile = files["config"] ? files["config"][0] : null;
      uploadedFiles.push(...csvFiles, ...resumeFiles, ...(configFile ? [configFile] : []));

      if (csvFiles.length === 0 && resumeFiles.length === 0) {
        return res.status(400).json({ error: "At least one source (CSV or Resume) must be uploaded." });
      }

      const result = await runPipeline({
        csvPath: csvFiles.map((file) => file.path),
        resumePath: resumeFiles.map((file) => file.path),
        config: configFile ? configFile.path : null,
      });

      res.json({
        candidates: result.candidates,
        canonical: result.canonical,
        validation: {
          canonical: result.validation.canonical.map((v, i) => ({
            candidate: result.canonical[i].candidate_id,
            valid: v.valid,
            errors: v.errors,
            warnings: v.warnings,
          })),
          projected: result.validation.projected.map((v, i) => ({
            candidate: result.candidates[i].candidate_id,
            valid: v.valid,
            errors: v.errors,
            warnings: v.warnings,
          })),
        },
        config_used: result.config,
      });
    } catch (err) {
      console.error("Transform error:", err);
      res.status(500).json({ error: err.message });
    } finally {
      for (const file of uploadedFiles) {
        try { fs.unlinkSync(file.path); } catch (_) {}
      }
    }
  }
);

app.listen(PORT, () => console.log(`Candidate Data Transformer running at http://localhost:${PORT}`));
