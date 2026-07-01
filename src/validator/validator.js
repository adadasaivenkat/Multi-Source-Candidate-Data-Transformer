const Ajv = require("ajv");
const ajv = new Ajv({ allErrors: true, strict: false });

const CANONICAL_SCHEMA = {
  type: "object",
  properties: {
    candidate_id: { type: "string" },
    full_name: { type: ["string", "null"] },
    emails: { type: "array", items: { type: "string" } },
    phones: { type: "array", items: { type: "string" } },
    location: {
      type: "object",
      properties: {
        city: { type: ["string", "null"] },
        region: { type: ["string", "null"] },
        country: { type: ["string", "null"] },
      },
    },
    headline: { type: ["string", "null"] },
    years_experience: { type: ["number", "null"] },
    skills: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          confidence: { type: "number" },
          sources: { type: "array", items: { type: "string" } },
        },
        required: ["name"],
      },
    },
    experience: {
      type: "array",
      items: {
        type: "object",
        properties: {
          company: { type: ["string", "null"] },
          title: { type: ["string", "null"] },
          program: { type: ["string", "null"] },
          start: { type: ["string", "null"] },
          end: { type: ["string", "null"] },
          summary: { type: ["string", "null"] },
        },
      },
    },
    education: {
      type: "array",
      items: {
        type: "object",
        properties: {
          institution: { type: ["string", "null"] },
          degree: { type: ["string", "null"] },
          field: { type: ["string", "null"] },
          end_year: { type: ["number", "null"] },
        },
      },
    },
    projects: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: ["string", "null"] },
          technologies: { type: "array", items: { type: "string" } },
          start: { type: ["string", "null"] },
          end: { type: ["string", "null"] },
          description: { type: ["string", "null"] },
        },
      },
    },
    links: {
      type: "object",
      properties: {
        linkedin: { type: ["string", "null"] },
        github: { type: ["string", "null"] },
        portfolio: { type: ["string", "null"] },
        other: { type: "array", items: { type: "string" } },
      },
    },
    provenance: {
      type: "array",
      items: {
        type: "object",
        properties: {
          field: { type: "string" },
          source: { type: "string" },
          method: { type: "string" },
        },
        required: ["field", "source", "method"],
      },
    },
    overall_confidence: { type: "number" },
  },
  required: ["candidate_id"],
};

const validateCanonical = ajv.compile(CANONICAL_SCHEMA);

// Build a JSON Schema from a projection config so the projected output
// can be validated against what was actually requested.
function buildSchemaFromConfig(config) {
  const properties = { candidate_id: { type: "string" } };
  const required = ["candidate_id"];

  if (Array.isArray(config.fields)) {
    for (const f of config.fields) {
      const typeMap = {
        "string": { type: ["string", "null"] },
        "number": { type: ["number", "null"] },
        "string[]": { type: ["array", "null"], items: { type: "string" } },
        "object": { type: ["object", "null"] },
        "array": { type: ["array", "null"] },
      };
      properties[f.path] = typeMap[f.type] || {};
      if (f.required) required.push(f.path);
    }
  }

  if (config.include_confidence !== false) properties.overall_confidence = { type: "number" };
  if (config.include_provenance !== false) properties.provenance = { type: "array" };

  return { type: "object", properties, required, additionalProperties: true };
}

function validateCanonicalProfile(profile) {
  const schemaValid = validateCanonical(profile);
  const errors = [...(validateCanonical.errors || [])];
  const warnings = [];

  for (const email of profile.emails || []) {
    if (!isValidEmail(email)) errors.push({ message: `Invalid email format: ${email}` });
  }

  for (const phone of profile.phones || []) {
    if (!isValidE164Phone(phone)) errors.push({ message: `Invalid E.164 phone format: ${phone}` });
  }

  if (!profile.full_name) warnings.push({ message: "Missing candidate name" });
  if ((!profile.emails || profile.emails.length === 0) && (!profile.phones || profile.phones.length === 0)) {
    warnings.push({ message: "Missing both email and phone identifiers" });
  }
  if (!profile.provenance || profile.provenance.length === 0) {
    warnings.push({ message: "No field provenance captured" });
  }
  if (typeof profile.overall_confidence === "number" && profile.overall_confidence < 0.4) {
    warnings.push({ message: "Low overall confidence score" });
  }

  return {
    valid: schemaValid && errors.length === 0,
    errors: errors.length > 0 ? errors : null,
    warnings,
  };
}

function validateProjectedOutput(output, config) {
  const schema = buildSchemaFromConfig(config);
  const validate = ajv.compile(schema);
  const valid = validate(output);
  return { valid, errors: validate.errors || null, warnings: [] };
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isValidE164Phone(phone) {
  return /^\+\d{7,15}$/.test(phone);
}

module.exports = {
  validateCanonicalProfile,
  validateProjectedOutput,
  isValidEmail,
  isValidE164Phone,
};
