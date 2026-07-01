const { parsePhoneNumberFromString } = require("libphonenumber-js");

const DEFAULT_COUNTRY = "IN";

function normalizePhone(raw) {
  if (!raw || typeof raw !== "string") return null;
  const cleaned = raw.trim();
  if (!cleaned) return null;

  try {
    const phone = parsePhoneNumberFromString(cleaned, DEFAULT_COUNTRY);
    if (phone && phone.isValid()) return phone.format("E.164");
  } catch (_) {}

  return null;
}

function normalizePhones(phones) {
  if (!Array.isArray(phones)) return [];
  const normalized = phones.map(normalizePhone).filter(Boolean);
  return [...new Set(normalized)];
}

module.exports = { normalizePhone, normalizePhones };
