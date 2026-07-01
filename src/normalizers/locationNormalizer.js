// Country alias -> ISO 3166-1 alpha-2
const COUNTRY_MAP = {
  "india": "IN", "in": "IN", "ind": "IN",
  "united states": "US", "usa": "US", "us": "US",
  "united kingdom": "GB", "uk": "GB", "gb": "GB",
  "canada": "CA", "ca": "CA",
  "australia": "AU", "au": "AU",
  "germany": "DE", "de": "DE",
  "france": "FR", "fr": "FR",
  "singapore": "SG", "sg": "SG",
  "japan": "JP", "jp": "JP",
  "china": "CN", "cn": "CN",
};

const KNOWN_CITIES = {
  "hyderabad": { city: "Hyderabad", region: "Telangana", country: "IN" },
  "mumbai": { city: "Mumbai", region: "Maharashtra", country: "IN" },
  "bengaluru": { city: "Bengaluru", region: "Karnataka", country: "IN" },
  "bangalore": { city: "Bengaluru", region: "Karnataka", country: "IN" },
  "delhi": { city: "Delhi", region: "Delhi", country: "IN" },
  "new delhi": { city: "New Delhi", region: "Delhi", country: "IN" },
  "chennai": { city: "Chennai", region: "Tamil Nadu", country: "IN" },
  "pune": { city: "Pune", region: "Maharashtra", country: "IN" },
  "kolkata": { city: "Kolkata", region: "West Bengal", country: "IN" },
  "ahmedabad": { city: "Ahmedabad", region: "Gujarat", country: "IN" },
  "jaipur": { city: "Jaipur", region: "Rajasthan", country: "IN" },
  "vizianagaram": { city: "Vizianagaram", region: "Andhra Pradesh", country: "IN" },
  "visakhapatnam": { city: "Visakhapatnam", region: "Andhra Pradesh", country: "IN" },
  "san francisco": { city: "San Francisco", region: "California", country: "US" },
  "new york": { city: "New York", region: "New York", country: "US" },
  "seattle": { city: "Seattle", region: "Washington", country: "US" },
  "london": { city: "London", region: "England", country: "GB" },
};

function normalizeLocation(raw) {
  const empty = { city: null, region: null, country: null };
  if (!raw || typeof raw !== "string") return empty;
  const trimmed = raw.trim();
  if (!trimmed) return empty;

  const lower = trimmed.toLowerCase();

  // Try known cities first
  for (const [key, loc] of Object.entries(KNOWN_CITIES)) {
    if (lower.includes(key)) {
      const parts = trimmed.split(/[,\s]+/);
      let country = loc.country;
      for (const part of parts) {
        const mapped = COUNTRY_MAP[part.toLowerCase()];
        if (mapped) { country = mapped; break; }
      }
      return { city: loc.city, region: loc.region, country };
    }
  }

  // Fallback: split by comma, try to identify country
  const parts = trimmed.split(/[,]+/).map((p) => p.trim()).filter(Boolean);
  let city = parts[0] || null;
  let country = null;

  for (const part of parts) {
    const mapped = COUNTRY_MAP[part.toLowerCase()];
    if (mapped) country = mapped;
  }

  if (!country && parts.length > 0) {
    const lastTokens = parts[parts.length - 1].split(/\s+/);
    for (const t of lastTokens) {
      const mapped = COUNTRY_MAP[t.toLowerCase()];
      if (mapped) { country = mapped; break; }
    }
  }

  return { city, region: null, country };
}

module.exports = { normalizeLocation };
