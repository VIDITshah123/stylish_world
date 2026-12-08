const IST_OFFSET_MS = 330 * 60 * 1000; // UTC+05:30 (fixed, no DST in India)

export function toIstDate(isoUtc: string | Date): Date {
  const d = typeof isoUtc === "string" ? new Date(isoUtc) : isoUtc;
  return new Date(d.getTime() + IST_OFFSET_MS);
}

/**
 * Returns IST calendar date string 'YYYY-MM-DD' for a UTC timestamp.
 */
export function getIstDateString(isoUtc: string | Date = new Date()): string {
  const ist = toIstDate(isoUtc);
  const y = ist.getUTCFullYear();
  const m = String(ist.getUTCMonth() + 1).padStart(2, "0");
  const d = String(ist.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Converts an IST calendar day 'YYYY-MM-DD' to UTC ISO-8601 bounds [startUtc, endUtc).
 */
export function istDayToUtcRange(istDateStr: string): {
  fromUtc: string;
  toUtc: string;
} {
  const [yStr, mStr, dStr] = istDateStr.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  const startUtcMs = Date.UTC(y, m - 1, d, 0, 0, 0, 0) - IST_OFFSET_MS;
  const endUtcMs = startUtcMs + 24 * 60 * 60 * 1000;
  return {
    fromUtc: new Date(startUtcMs).toISOString(),
    toUtc: new Date(endUtcMs).toISOString(),
  };
}

/**
 * Indian Financial Year label (April–March) in IST, e.g. "2026-27".
 */
export function getIndianFinancialYear(
  isoUtc: string | Date = new Date(),
): string {
  const ist = toIstDate(isoUtc);
  const year = ist.getUTCFullYear();
  const month = ist.getUTCMonth() + 1; // 1..12
  const fyStart = month >= 4 ? year : year - 1;
  const fyEndShort = String((fyStart + 1) % 100).padStart(2, "0");
  return `${fyStart}-${fyEndShort}`;
}

export function formatIstDateTime(isoUtc: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(isoUtc));
}

export function formatIstDate(isoUtc: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(isoUtc));
}
