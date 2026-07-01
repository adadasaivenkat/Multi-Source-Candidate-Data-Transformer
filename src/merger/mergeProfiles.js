const { v4: uuidv4 } = require("uuid");
const { normalizePhones } = require("../normalizers/phoneNormalizer");
const { normalizeSkills } = require("../normalizers/skillNormalizer");
const { normalizeDate } = require("../normalizers/dateNormalizer");
const { normalizeLocation } = require("../normalizers/locationNormalizer");

// Convert "YYYY-MM" or "YYYY" to an absolute month count for duration math.
function parseDateToMonths(dateStr) {
  if (!dateStr || typeof dateStr !== "string") return null;
  const ymMatch = dateStr.match(/^(\d{4})-(\d{2})$/);
  if (ymMatch) return parseInt(ymMatch[1], 10) * 12 + parseInt(ymMatch[2], 10);
  const yMatch = dateStr.match(/^(\d{4})$/);
  if (yMatch) return parseInt(yMatch[1], 10) * 12 + 1;
  return null;
}

function currentDateMonths() {
  const now = new Date();
  return now.getFullYear() * 12 + (now.getMonth() + 1);
}

function addProvenance(provenance, field, sourceProfile, method, extra = {}) {
  const source = typeof sourceProfile === "string" ? sourceProfile : (sourceProfile.source || "unknown");
  const entry = { field, source, method, ...extra };
  if (typeof sourceProfile === "object" && sourceProfile.source_id) {
    entry.source_id = sourceProfile.source_id;
  }
  provenance.push(entry);
}

function mergeProfiles(profiles) {
  if (!profiles || profiles.length === 0) return createEmptyProfile();

  const provenance = [];
  const skillSources = {};

  // Name
  let fullName = null;
  let nameSource = null;
  for (const p of profiles) {
    if (p.full_name && (!fullName || p.full_name.length > fullName.length)) {
      fullName = p.full_name.trim();
      nameSource = p.source;
    }
  }
  if (fullName) {
    const profile = profiles.find((p) => p.source === nameSource && p.full_name && p.full_name.trim() === fullName);
    addProvenance(provenance, "full_name", profile || nameSource, nameSource === "csv" ? "column_mapping" : "heuristic_first_line");
  }

  // Emails
  const emailSet = new Set();
  for (const p of profiles) {
    for (const e of (p.emails || [])) {
      const lower = e.toLowerCase().trim();
      if (lower && !emailSet.has(lower)) {
        emailSet.add(lower);
        addProvenance(provenance, "emails", p, p.source === "csv" ? "column_mapping" : "regex");
      }
    }
  }
  const emails = [...emailSet];

  // Phones
  const allRawPhones = [];
  for (const p of profiles) {
    for (const ph of (p.phones || [])) allRawPhones.push(ph);
  }
  const phones = normalizePhones(allRawPhones);
  if (phones.length > 0) {
    const phoneSources = new Set();
    for (const p of profiles) {
      if (p.phones && p.phones.length > 0) phoneSources.add(p);
    }
    for (const profile of phoneSources) {
      addProvenance(provenance, "phones", profile, profile.source === "csv" ? "column_mapping" : "regex");
    }
  }

  // Skills
  const allRawSkills = [];
  for (const p of profiles) {
    for (const s of (p.skills || [])) {
      allRawSkills.push(s);
      if (!skillSources[s.toLowerCase()]) skillSources[s.toLowerCase()] = new Set();
      skillSources[s.toLowerCase()].add(p.source);
    }
  }
  const normalizedSkillNames = normalizeSkills(allRawSkills);

  const skills = normalizedSkillNames.map((name) => {
    const key = name.toLowerCase();
    const sources = new Set();
    for (const [rawKey, srcSet] of Object.entries(skillSources)) {
      const normalizedRaw = normalizeSkills([rawKey])[0];
      if (normalizedRaw && normalizedRaw.toLowerCase() === key) {
        for (const s of srcSet) sources.add(s);
      }
    }
    const srcArr = [...sources];
    for (const src of srcArr) {
      const profile = profiles.find((p) => p.source === src && (p.skills || []).some((raw) => normalizeSkills([raw])[0] === name));
      addProvenance(provenance, `skills.${name}`, profile || src, src === "csv" ? "column_mapping" : "dictionary_match");
    }
    return { name, confidence: Math.min(1, 0.5 + srcArr.length * 0.25), sources: srcArr };
  });

  // Location - prefer structured source
  let location = { city: null, region: null, country: null };
  const csvProfile = profiles.find((p) => p.source === "csv");
  const resumeProfile = profiles.find((p) => p.source === "resume");

  if (csvProfile && csvProfile.location_raw) {
    location = normalizeLocation(csvProfile.location_raw);
    addProvenance(provenance, "location", csvProfile, "column_mapping");
  } else if (resumeProfile && resumeProfile.location_raw) {
    location = normalizeLocation(resumeProfile.location_raw);
    addProvenance(provenance, "location", resumeProfile, "keyword_extraction");
  }

  // Headline / title - prefer longest
  let headline = null;
  for (const p of profiles) {
    const t = p.title || p.headline || null;
    if (t && (!headline || t.length > headline.length)) headline = t.trim();
  }
  if (headline) {
    const src = profiles.find((p) => (p.title || p.headline || "").trim() === headline);
    addProvenance(provenance, "headline", src || "unknown", src && src.source === "resume" ? "heuristic_summary" : "column_mapping");
  }

  // Experience - deduplicate by company and title
  const experienceMap = new Map();
  for (const p of profiles) {
    if (Array.isArray(p.experience)) {
      for (const exp of p.experience) {
        const key = `${(exp.company || "").toLowerCase()}_${(exp.title || "").toLowerCase()}`;
        if (!experienceMap.has(key)) {
          experienceMap.set(key, {
            company: exp.company || (p.source === "csv" ? p.current_company : null),
            title: exp.title || null,
            program: exp.program || null,
            start: normalizeDate(exp.start),
            end: normalizeDate(exp.end),
            summary: exp.summary || null,
          });
          addProvenance(provenance, "experience", p, p.source === "csv" ? "column_mapping" : "heuristic_extraction");
        }
      }
    }
    // Synthesize experience from CSV company/title if no explicit array
    if (p.source === "csv" && p.current_company && !p.experience) {
      const key = `${p.current_company.toLowerCase()}_${(p.title || "").toLowerCase()}`;
      if (!experienceMap.has(key)) {
        experienceMap.set(key, {
          company: p.current_company, title: p.title || null, program: null,
          start: null, end: null, summary: null,
        });
        addProvenance(provenance, "experience", p, "column_mapping");
      }
    }
  }
  const experience = [...experienceMap.values()];
  experience.sort((a, b) => {
    let aVal = a.end === "Present" ? Infinity : parseDateToMonths(a.end) || 0;
    let bVal = b.end === "Present" ? Infinity : parseDateToMonths(b.end) || 0;
    if (aVal !== bVal) return bVal - aVal;
    let aStart = parseDateToMonths(a.start) || 0;
    let bStart = parseDateToMonths(b.start) || 0;
    return bStart - aStart;
  });

  // Education - generic fuzzy deduplication
  function getRepresentations(name) {
    if (!name) return { raw: "", noSpace: "", sigWords: [], acr: "", acrAll: "" };
    let norm = name.toLowerCase()
      .replace(/\bengg\b/g, "engineering")
      .replace(/\btech\b/g, "technology")
      .replace(/\binst\b/g, "institute")
      .replace(/\buniv\b/g, "university")
      .replace(/[^a-z0-9\s]/g, " ")
      .replace(/\s+/g, " ").trim();
    const words = norm.split(" ");
    const stop = new Set(["of", "and", "the", "for", "at", "in"]);
    const sigWords = words.filter(w => !stop.has(w) && w.length > 0);
    return {
      raw: norm,
      noSpace: norm.replace(/\s/g, ""),
      sigWords,
      acr: sigWords.map(w => w[0]).join(""),
      acrAll: words.filter(w => w.length > 0).map(w => w[0]).join("")
    };
  }

  function areInstitutionsEquivalent(name1, name2) {
    if (!name1 || !name2) return false;
    const rep1 = getRepresentations(name1);
    const rep2 = getRepresentations(name2);
    if (rep1.raw === rep2.raw) return true;
    if (rep1.raw.length > 8 && rep2.raw.length > 8 && (rep1.raw.includes(rep2.raw) || rep2.raw.includes(rep1.raw))) return true;
    if (rep1.noSpace.length >= 3 && (rep2.acr.startsWith(rep1.noSpace) || rep2.acrAll.startsWith(rep1.noSpace))) return true;
    if (rep2.noSpace.length >= 3 && (rep1.acr.startsWith(rep2.noSpace) || rep1.acrAll.startsWith(rep2.noSpace))) return true;
    
    const checkShared = (r1, r2) => {
      let shared = 0;
      for (const w of r1.sigWords) {
        if (r2.sigWords.includes(w)) shared++;
        else if (w.length >= 3 && (r2.acr.includes(w) || r2.acrAll.includes(w))) shared++;
      }
      return r1.sigWords.length >= 2 && (shared / r1.sigWords.length >= 0.75);
    };
    
    if (checkShared(rep1, rep2)) return true;
    if (checkShared(rep2, rep1)) return true;
    return false;
  }

  const educationGroups = [];
  for (const p of profiles) {
    for (const edu of (p.education || [])) {
      const instName = edu.institution;
      if (!instName) continue;
      
      let matchedGroup = null;
      for (const group of educationGroups) {
         if (areInstitutionsEquivalent(instName, group.canonicalName)) {
            matchedGroup = group;
            break;
         }
      }
      
      if (matchedGroup) {
         if (instName.length > matchedGroup.canonicalName.length) matchedGroup.canonicalName = instName;
         matchedGroup.items.push({ p, edu });
      } else {
         educationGroups.push({ canonicalName: instName, items: [{ p, edu }] });
      }
    }
  }

  const education = educationGroups.map(group => {
     let degree = null, field = null, end_year = null;
     for (const item of group.items) {
        if (!degree) degree = item.edu.degree;
        if (!field) field = item.edu.field;
        if (!end_year) end_year = item.edu.end_year;
        addProvenance(provenance, "education", item.p, item.p.source === "csv" ? "column_mapping" : "fuzzy_heuristic");
     }
     return { institution: group.canonicalName, degree, field, end_year };
  });

  // Links
  const links = { linkedin: null, github: null, portfolio: null, other: [] };
  for (const p of profiles) {
    if (!p.links) continue;
    if (p.links.linkedin && !links.linkedin) {
      links.linkedin = p.links.linkedin;
      addProvenance(provenance, "links.linkedin", p, "regex");
    }
    if (p.links.github && !links.github) {
      links.github = p.links.github;
      addProvenance(provenance, "links.github", p, "regex");
    }
    if (p.links.portfolio && !links.portfolio) links.portfolio = p.links.portfolio;
    if (Array.isArray(p.links.other)) links.other.push(...p.links.other);
  }
  links.other = [...new Set(links.other)];

  // Projects - collect from resume sources, not mapped to experience.
  const projectsMap = new Map();
  for (const p of profiles) {
    if (Array.isArray(p.projects)) {
      for (const proj of p.projects) {
        const key = (proj.name || "").toLowerCase().trim();
        if (!key) continue;
        if (!projectsMap.has(key)) {
          projectsMap.set(key, {
            name: proj.name || null,
            technologies: proj.technologies || [],
            start: normalizeDate(proj.start) || proj.start || null,
            end: normalizeDate(proj.end) || proj.end || null,
            description: proj.description || null,
          });
          addProvenance(provenance, "projects", p, "heuristic_extraction");
        } else {
          const existing = projectsMap.get(key);
          if (!existing.start && proj.start) existing.start = proj.start;
          if (!existing.end && proj.end) existing.end = proj.end;
        }
      }
    }
  }
  const projectsList = [...projectsMap.values()];

  // Years of experience - computed from work experience date ranges only.
  // If no parseable dates exist, stays null rather than guessing.
  let yearsExperience = null;
  if (experience.length > 0) {
    let totalMonths = 0;
    let hasAnyDates = false;
    for (const exp of experience) {
      const startDate = parseDateToMonths(exp.start);
      const endDate = exp.end === "Present" ? currentDateMonths() : parseDateToMonths(exp.end);
      if (startDate !== null && endDate !== null && endDate >= startDate) {
        totalMonths += endDate - startDate;
        hasAnyDates = true;
      }
    }
    if (hasAnyDates && totalMonths > 0) {
      yearsExperience = Math.round((totalMonths / 12) * 10) / 10;
      addProvenance(provenance, "years_experience", "derived", "date_range_calculation");
    }
  }

  return {
    candidate_id: uuidv4(),
    full_name: fullName, emails, phones, location, headline,
    years_experience: yearsExperience,
    skills, experience, education, projects: projectsList, links, provenance,
    overall_confidence: 0, // filled by confidence module
  };
}

function createEmptyProfile() {
  return {
    candidate_id: uuidv4(),
    full_name: null, emails: [], phones: [],
    location: { city: null, region: null, country: null },
    headline: null, years_experience: null,
    skills: [], experience: [], education: [], projects: [],
    links: { linkedin: null, github: null, portfolio: null, other: [] },
    provenance: [], overall_confidence: 0,
  };
}

module.exports = { mergeProfiles };
