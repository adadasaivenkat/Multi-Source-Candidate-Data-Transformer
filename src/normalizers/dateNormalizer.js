const MONTH_MAP = {
  jan: "01", january: "01",
  feb: "02", february: "02",
  mar: "03", march: "03",
  apr: "04", april: "04",
  may: "05",
  jun: "06", june: "06",
  jul: "07", july: "07",
  aug: "08", august: "08",
  sep: "09", sept: "09", september: "09",
  oct: "10", october: "10",
  nov: "11", november: "11",
  dec: "12", december: "12",
};

// Normalize a date string to YYYY-MM, YYYY, or "Present".
// Returns null for unparseable input.
function normalizeDate(raw) {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();

  if (/^present$/i.test(trimmed) || /^current$/i.test(trimmed)) return "Present";
  if (/^\d{4}-\d{2}$/.test(trimmed)) return trimmed;
  if (/^\d{4}$/.test(trimmed)) return trimmed;

  // MM/YYYY
  const slashMatch = trimmed.match(/^(\d{1,2})\/(\d{4})$/);
  if (slashMatch) {
    return `${slashMatch[2]}-${slashMatch[1].padStart(2, "0")}`;
  }

  // "Month YYYY" or "Month, YYYY"
  const monthYearMatch = trimmed.match(/^([A-Za-z]+)[,\s]+(\d{4})$/);
  if (monthYearMatch) {
    const mm = MONTH_MAP[monthYearMatch[1].toLowerCase()];
    if (mm) return `${monthYearMatch[2]}-${mm}`;
  }

  return null;
}

module.exports = { normalizeDate };
