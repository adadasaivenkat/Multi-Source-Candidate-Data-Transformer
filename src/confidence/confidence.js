// Field weights for overall confidence (sum = 1.0)
const FIELD_WEIGHTS = {
  full_name: 0.15, emails: 0.10, phones: 0.10, location: 0.10,
  headline: 0.05, years_experience: 0.05,
  skills: 0.15, experience: 0.15, education: 0.10, links: 0.05,
};

// Source reliability (structured > unstructured)
const SOURCE_RELIABILITY = {
  csv: 0.9, resume: 0.7, linkedin: 0.85, github: 0.8,
  derived: 0.5, unknown: 0.3,
};

function getSourcesForField(provenance, fieldName) {
  if (!Array.isArray(provenance)) return [];
  const sources = new Set();
  for (const p of provenance) {
    if (p.field === fieldName || p.field.startsWith(fieldName + ".")) {
      sources.add(p.source);
    }
  }
  return [...sources];
}

// Bonus multiplier based on number and reliability of corroborating sources.
function sourceBonus(sources) {
  if (sources.length === 0) return 0;
  if (sources.length === 1) return SOURCE_RELIABILITY[sources[0]] || SOURCE_RELIABILITY.unknown;
  const max = Math.max(...sources.map((s) => SOURCE_RELIABILITY[s] || SOURCE_RELIABILITY.unknown));
  return Math.min(1, max + 0.1 * (sources.length - 1));
}

function computeConfidence(profile) {
  let score = 0;

  if (profile.full_name)
    score += FIELD_WEIGHTS.full_name * sourceBonus(getSourcesForField(profile.provenance, "full_name"));
  if (profile.emails && profile.emails.length > 0)
    score += FIELD_WEIGHTS.emails * sourceBonus(getSourcesForField(profile.provenance, "emails"));
  if (profile.phones && profile.phones.length > 0)
    score += FIELD_WEIGHTS.phones * sourceBonus(getSourcesForField(profile.provenance, "phones"));
  if (profile.location && (profile.location.city || profile.location.country))
    score += FIELD_WEIGHTS.location * sourceBonus(getSourcesForField(profile.provenance, "location"));
  if (profile.headline)
    score += FIELD_WEIGHTS.headline;
  if (profile.years_experience != null)
    score += FIELD_WEIGHTS.years_experience * 0.7;
  if (profile.skills && profile.skills.length > 0) {
    const avg = profile.skills.reduce((sum, s) => sum + s.confidence, 0) / profile.skills.length;
    score += FIELD_WEIGHTS.skills * avg;
  }
  if (profile.experience && profile.experience.length > 0)
    score += FIELD_WEIGHTS.experience * sourceBonus(getSourcesForField(profile.provenance, "experience"));
  if (profile.education && profile.education.length > 0)
    score += FIELD_WEIGHTS.education * sourceBonus(getSourcesForField(profile.provenance, "education"));
  if (profile.links && (profile.links.linkedin || profile.links.github || profile.links.portfolio))
    score += FIELD_WEIGHTS.links;

  return Math.round(Math.min(1, score) * 100) / 100;
}

function applyConfidence(profile) {
  profile.overall_confidence = computeConfidence(profile);
  return profile;
}

module.exports = { computeConfidence, applyConfidence };
