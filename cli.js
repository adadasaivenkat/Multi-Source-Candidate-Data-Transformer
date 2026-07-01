#!/usr/bin/env node

const path = require("path");
const fs = require("fs");
const { runPipeline } = require("./src/pipeline");

function printUsage() {
  console.log(`
Usage:
  node cli.js [options]

Options:
  --csv <path>       Path to recruiter CSV file (repeatable)
  --resume <path>    Path to resume PDF file (repeatable)
  --config <path>    Path to config JSON (default: src/config/default.json)
  --output <path>    Write output JSON to file (default: stdout)
  --verbose          Print pipeline progress logs
  --help             Show this help

Examples:
  node cli.js --csv samples/candidates.csv
  node cli.js --csv samples/candidates.csv --resume Sai_Venkat_Adada_SDE.pdf
  node cli.js --csv ats.csv --csv referrals.csv --resume one.pdf --resume two.pdf
  node cli.js --csv samples/candidates.csv --config src/config/custom.json --output output/result.json
  `);
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes("--help") || args.includes("-h")) { printUsage(); process.exit(0); }

  const getArg = (flag) => {
    const idx = args.indexOf(flag);
    return idx >= 0 && idx + 1 < args.length ? args[idx + 1] : null;
  };

  const getArgs = (flag) => {
    const values = [];
    for (let i = 0; i < args.length; i++) {
      if (args[i] === flag && i + 1 < args.length) values.push(args[i + 1]);
    }
    return values.flatMap(v => v.split(',').map(s => s.trim()).filter(Boolean));
  };

  const csvPaths = getArgs("--csv");
  const resumePaths = getArgs("--resume");
  const configPath = getArg("--config");
  const outputPath = getArg("--output");
  const verbose = args.includes("--verbose");

  if (csvPaths.length === 0 && resumePaths.length === 0) {
    console.error("Error: at least one source (--csv or --resume) required.");
    printUsage();
    process.exit(1);
  }

  const resolve = (p) => p ? path.resolve(p) : null;
  const resolvedCsvs = csvPaths.map(resolve);
  const resolvedResumes = resumePaths.map(resolve);
  const resolvedConfig = resolve(configPath);

  const filesToCheck = [
    ...resolvedCsvs.map((p) => ["CSV", p]),
    ...resolvedResumes.map((p) => ["Resume", p]),
    ["Config", resolvedConfig],
  ];

  for (const [label, p] of filesToCheck) {
    if (p && !fs.existsSync(p)) {
      console.error(`Error: ${label} file not found: ${p}`);
      process.exit(1);
    }
  }

  console.log("--- Candidate Data Transformer ---");
  console.log(`CSV:    ${resolvedCsvs.length > 0 ? resolvedCsvs.join(", ") : "(none)"}`);
  console.log(`Resume: ${resolvedResumes.length > 0 ? resolvedResumes.join(", ") : "(none)"}`);
  console.log(`Config: ${resolvedConfig || "(default)"}`);
  console.log("----------------------------------\n");

  try {
    const result = await runPipeline({
      csvPath: resolvedCsvs,
      resumePath: resolvedResumes,
      config: resolvedConfig,
      logger: verbose ? console : null,
    });

    const output = {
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
    };

    const json = JSON.stringify(output, null, 2);

    if (outputPath) {
      const resolvedOutput = path.resolve(outputPath);
      fs.mkdirSync(path.dirname(resolvedOutput), { recursive: true });
      fs.writeFileSync(resolvedOutput, json, "utf-8");
      console.log(`\nOutput written to: ${resolvedOutput}`);
    } else {
      console.log("\n--- Output ---");
      console.log(json);
    }

    console.log(`\n--- Summary ---`);
    console.log(`Total candidates: ${result.candidates.length}`);
    const allValid = result.validation.projected.every((v) => v.valid);
    console.log(`All validations passed: ${allValid ? "yes" : "no"}`);
  } catch (err) {
    console.error(`Pipeline error: ${err.message}`);
    process.exit(1);
  }
}

main();
