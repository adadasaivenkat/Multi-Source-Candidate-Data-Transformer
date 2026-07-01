// Resolve a dotted path (with optional array indexing) against a source object.
// Supported: "full_name", "emails[0]", "skills[].name", "location.city"
function resolvePath(obj, path) {
  if (!path || !obj) return undefined;

  // Array-map: "skills[].name" -> map
  const mapMatch = path.match(/^(\w+)\[\]\.(\w+)$/);
  if (mapMatch) {
    const arr = obj[mapMatch[1]];
    if (!Array.isArray(arr)) return undefined;
    return arr.map((item) => item[mapMatch[2]]).filter((v) => v !== undefined);
  }

  // Indexed: "emails[0]"
  const indexMatch = path.match(/^(\w+)\[(\d+)\]$/);
  if (indexMatch) {
    const arr = obj[indexMatch[1]];
    if (!Array.isArray(arr)) return undefined;
    return arr[parseInt(indexMatch[2], 10)];
  }

  // Dotted: "location.city"
  let current = obj;
  for (const part of path.split(".")) {
    if (current == null) return undefined;
    current = current[part];
  }
  return current;
}

// Project a canonical profile into a customer-specific shape using config.
// The canonical profile is never modified; projection creates a new object.
function projectProfile(canonicalProfile, config) {
  if (!config || !Array.isArray(config.fields)) return { ...canonicalProfile };

  const onMissing = config.on_missing || "null";
  const output = { candidate_id: canonicalProfile.candidate_id };

  for (const fieldDef of config.fields) {
    const outputKey = fieldDef.path;
    const sourcePath = fieldDef.from || fieldDef.path;
    let value = resolvePath(canonicalProfile, sourcePath);

    if (value === undefined || value === null) {
      if (onMissing === "omit") continue;
      if (onMissing === "error") throw new Error(`Missing required field: ${sourcePath} (mapped to ${outputKey})`);
      value = null;
    }

    output[outputKey] = value;
  }

  if (config.include_confidence !== false) output.overall_confidence = canonicalProfile.overall_confidence;
  if (config.include_provenance !== false) output.provenance = canonicalProfile.provenance;

  return output;
}

module.exports = { projectProfile, resolvePath };
