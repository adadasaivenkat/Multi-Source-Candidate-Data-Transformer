const path = require("path");
const fs = require("fs");
const { parseCSV } = require("./parsers/csvParser");
const { parseResume } = require("./parsers/resumeParser");
const { mergeProfiles } = require("./merger/mergeProfiles");
const { applyConfidence } = require("./confidence/confidence");
const { projectProfile } = require("./projection/projection");
const { validateCanonicalProfile, validateProjectedOutput } = require("./validator/validator");
const { normalizePhones } = require("./normalizers/phoneNormalizer");

function asArray(value) {
  if (!value) return [];
  return Array.isArray(value) ? value.filter(Boolean) : [value];
}

function normalizeName(name) {
  if (!name) return "";
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function emailSet(profile) {
  return new Set((profile.emails || []).map((e) => e.trim().toLowerCase()).filter(Boolean));
}

function phoneSet(profile) {
  return new Set(normalizePhones(profile.phones || []));
}

function intersects(left, right) {
  for (const item of left) {
    if (right.has(item)) return true;
  }
  return false;
}

function getIdentityMatch(resumeProfile, csvProfile) {
  const resumeEmails = emailSet(resumeProfile);
  const csvEmails = emailSet(csvProfile);
  if (intersects(resumeEmails, csvEmails)) {
    return { matched: true, method: "email", score: 1 };
  }
  const emailConflict = resumeEmails.size > 0 && csvEmails.size > 0;

  const resumePhones = phoneSet(resumeProfile);
  const csvPhones = phoneSet(csvProfile);
  if (intersects(resumePhones, csvPhones)) {
    return { matched: true, method: "phone", score: 0.9 };
  }
  const phoneConflict = resumePhones.size > 0 && csvPhones.size > 0;

  if (emailConflict) {
    return { matched: false, method: "email_conflict", score: 0 };
  }
  if (phoneConflict) {
    return { matched: false, method: "phone_conflict", score: 0 };
  }

  const name1 = normalizeName(resumeProfile.full_name);
  const name2 = normalizeName(csvProfile.full_name);
  if (name1 && name2 && name1 === name2) return { matched: true, method: "normalized_full_name", score: 0.65 };

  return { matched: false, method: "no_match", score: 0 };
}

function createLogger(logger) {
  if (!logger) return { info: () => {}, warn: () => {} };
  if (typeof logger === "function") return { info: logger, warn: logger };
  return {
    info: typeof logger.info === "function" ? logger.info.bind(logger) : () => {},
    warn: typeof logger.warn === "function" ? logger.warn.bind(logger) : () => {},
  };
}

function loadConfig(config, log) {
  if (config && typeof config === "object") return config;

  const defaultPath = path.join(__dirname, "config", "default.json");
  const configPath = typeof config === "string" ? config : defaultPath;

  try {
    return JSON.parse(fs.readFileSync(configPath, "utf-8"));
  } catch (err) {
    log.warn(`[pipeline] Config load error: ${err.message}; using default config`);
    return JSON.parse(fs.readFileSync(defaultPath, "utf-8"));
  }
}

async function parseCsvSources(csvPaths, log) {
  const profiles = [];
  for (const filePath of csvPaths) {
    try {
      const rows = await parseCSV(filePath);
      profiles.push(...rows);
      log.info(`[pipeline] Parsed ${rows.length} row(s) from CSV ${path.basename(filePath)}`);
    } catch (err) {
      log.warn(`[pipeline] CSV parse error for ${filePath}: ${err.message}`);
    }
  }
  return profiles;
}

async function parseResumeSources(resumePaths, log) {
  const profiles = [];
  for (const filePath of resumePaths) {
    try {
      const profile = await parseResume(filePath);
      profiles.push(profile);
      log.info(`[pipeline] Parsed resume ${path.basename(filePath)}`);
    } catch (err) {
      log.warn(`[pipeline] Resume parse error for ${filePath}: ${err.message}`);
    }
  }
  return profiles;
}

async function runPipeline({ csvPath, resumePath, config, logger = null }) {
  const log = createLogger(logger);
  const csvProfiles = await parseCsvSources(asArray(csvPath), log);
  const resumeProfiles = await parseResumeSources(asArray(resumePath), log);
  
  const configObj = loadConfig(config, log);

  function getStringSimilarity(s1, s2) {
    if (!s1 || !s2) return 1.0;
    if (s1 === s2) return 1.0;
    if (s1.includes(s2) || s2.includes(s1)) return 0.8;
    const gb = (s) => {
      let r = new Set();
      if (s.length < 2) return new Set([s]);
      for (let i = 0; i < s.length - 1; i++) r.add(s.substring(i, i+2));
      return r;
    };
    const b1 = gb(s1), b2 = gb(s2);
    let inter = 0;
    for (const b of b1) if (b2.has(b)) inter++;
    const un = b1.size + b2.size - inter;
    return un === 0 ? 0 : inter / un;
  }

  const clusterGroups = [];

  const mergeIntoCanonicals = (profile) => {
    let matchedIndex = -1;
    let matchMethod = null;
    let maxScore = -1;
    
    let isConflict = false;
    let conflictSource = null;

    const matchingSettings = configObj.matching || {
       emailWeight: 0.5,
       phoneWeight: 0.3,
       nameWeight: 0.2,
       mergeThreshold: 0.65,
       nameConflictThreshold: 0.3
    };

    log.info(`\nSearching matches for: ${profile.source_id || profile.full_name || "Unknown"} (${profile.source})`);

    for (let i = 0; i < clusterGroups.length; i++) {
       const anchorProfile = clusterGroups[i][0];
       
       const e1 = emailSet(profile);
       const e2 = emailSet(anchorProfile);
       const emailM = intersects(e1, e2) ? 1.0 : 0.0;
       
       const p1 = phoneSet(profile);
       const p2 = phoneSet(anchorProfile);
       const phoneM = intersects(p1, p2) ? 1.0 : 0.0;
       
       const name1 = normalizeName(profile.full_name);
       const name2 = normalizeName(anchorProfile.full_name);
       const nameM = getStringSimilarity(name1, name2);
       
       let score = 0;
       if (emailM) score += matchingSettings.emailWeight;
       if (phoneM) score += matchingSettings.phoneWeight;
       if (name1 && name2) {
           score += nameM * matchingSettings.nameWeight;
       } else {
           score += matchingSettings.nameWeight;
       }

       if ((emailM || phoneM) && name1 && name2 && nameM < matchingSettings.nameConflictThreshold) {
           isConflict = true;
           conflictSource = anchorProfile;
           continue; 
       }
       
       if (score >= matchingSettings.mergeThreshold && score > maxScore) {
           maxScore = score;
           matchedIndex = i;
           matchMethod = `Score >= ${matchingSettings.mergeThreshold}`;
       }
    }

    if (matchedIndex >= 0) {
       log.info(`✓ ${matchMethod}`);
       clusterGroups[matchedIndex].push({ ...profile, _matchMethod: matchMethod });
       log.info(`Final Result: Appended to Cluster #${matchedIndex + 1}`);
    } else {
       if (isConflict) {
           log.info(`Identity Conflict Detected: Same email/phone but different names.`);
           profile._identityConflict = true;
           profile._conflictWarning = `Identity Conflict Detected\n\nFile 1\nName: ${conflictSource.full_name || "N/A"}\nEmail: ${(conflictSource.emails && conflictSource.emails[0]) || "N/A"}\n\nFile 2\nName: ${profile.full_name || "N/A"}\nEmail: ${(profile.emails && profile.emails[0]) || "N/A"}\n\nReason: Same email/phone but different names.\n\nAction Taken: Candidates were NOT merged.`;
       } else {
           log.info(`No matching record found.`);
       }
       clusterGroups.push([profile]);
       log.info(`Final Result: Created NEW Cluster #${clusterGroups.length}`);
    }
  };

  log.info("\n================ MATCHING PROCESS ================");
  for (const csvProfile of csvProfiles) {
    mergeIntoCanonicals(csvProfile);
  }
  for (const resumeProfile of resumeProfiles) {
    mergeIntoCanonicals(resumeProfile);
  }
  log.info("==================================================\n");

  const canonicalCandidates = clusterGroups.map(cluster => {
     const merged = mergeProfiles(cluster);
     let identityConflict = false;
     let warningText = null;
     cluster.forEach(p => {
        if (p._matchMethod) {
           merged.provenance.push({
             field: "identity_match",
             source: "pipeline",
             method: p._matchMethod.toLowerCase().replace(" ", "_"),
             source_id: p.source_id || p.source,
             confidence: 1.0
           });
        }
        if (p._identityConflict) {
            identityConflict = true;
            warningText = p._conflictWarning;
        }
     });
     if (identityConflict) {
         merged.identity_conflict = true;
         merged.conflict_warning = warningText;
     }
     applyConfidence(merged);
     return merged;
  });

  const canonicalValidations = canonicalCandidates.map((candidate) => validateCanonicalProfile(candidate));
  const projectedCandidates = canonicalCandidates.map((candidate) => {
    try {
      return projectProfile(candidate, configObj);
    } catch (err) {
      return { candidate_id: candidate.candidate_id, error: err.message };
    }
  });

  const projectedValidations = projectedCandidates.map((projected, idx) => {
    if (projected.error) return { valid: false, errors: [{ message: projected.error }], warnings: [] };
    const v = validateProjectedOutput(projected, configObj);
    if (canonicalCandidates[idx].identity_conflict) {
       if (!v.warnings) v.warnings = [];
       v.warnings.push({ message: canonicalCandidates[idx].conflict_warning });
    }
    return v;
  });

  log.info(`[pipeline] Total canonical candidates: ${canonicalCandidates.length}`);

  return {
    candidates: projectedCandidates,
    canonical: canonicalCandidates,
    validation: { canonical: canonicalValidations, projected: projectedValidations },
    config: configObj,
  };
}

module.exports = { runPipeline, getIdentityMatch, normalizeName };
