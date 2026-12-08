const ALLOWED_TAGS = new Set([
  "p",
  "br",
  "strong",
  "em",
  "ul",
  "ol",
  "li",
  "h3",
  "h4",
  "a",
]);

const STRIP_CONTENT_TAGS =
  /<\s*(script|style|iframe|object|embed|noscript|template|svg|math)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi;

const HTML_COMMENTS = /<!--[\s\S]*?-->/g;

const ATTR_PATTERN =
  /([a-zA-Z0-9:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

function decodeBasicEntities(input: string): string {
  return input
    .replace(/&#(\d+);?/g, (_, dec: string) =>
      String.fromCodePoint(Number.parseInt(dec, 10) || 0),
    )
    .replace(/&#x([0-9a-f]+);?/gi, (_, hex: string) =>
      String.fromCodePoint(Number.parseInt(hex, 16) || 0),
    )
    .replace(/&colon;/gi, ":")
    .replace(/&newline;/gi, "\n")
    .replace(/&tab;/gi, "\t");
}

function escapeAttr(val: string): string {
  return val
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function sanitizeHref(raw: string): string | null {
  const decoded = decodeBasicEntities(raw)
    .replace(/[\u0000-\u0020\u007f]/g, "")
    .trim();
  if (!decoded) return null;
  if (decoded.startsWith("/") && !decoded.startsWith("//")) {
    return escapeAttr(raw.trim());
  }
  const lower = decoded.toLowerCase();
  if (
    lower.startsWith("http://") ||
    lower.startsWith("https://") ||
    lower.startsWith("mailto:")
  ) {
    return escapeAttr(raw.trim());
  }
  return null;
}

function sanitizeAnchorAttrs(rawAttrs: string): string {
  const kept: string[] = [];
  let hasTargetBlank = false;
  let relValue: string | null = null;
  let match: RegExpExecArray | null;
  ATTR_PATTERN.lastIndex = 0;

  while ((match = ATTR_PATTERN.exec(rawAttrs)) !== null) {
    const name = (match[1] ?? "").toLowerCase();
    const val = match[2] ?? match[3] ?? match[4] ?? "";
    if (name === "href") {
      const safe = sanitizeHref(val);
      if (safe) kept.push(`href="${safe}"`);
    } else if (name === "target") {
      const normalized = val.trim().toLowerCase();
      if (normalized === "_blank" || normalized === "_self") {
        if (normalized === "_blank") hasTargetBlank = true;
        kept.push(`target="${normalized}"`);
      }
    } else if (name === "rel") {
      const tokens = val
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .filter((t) => ["noopener", "noreferrer", "nofollow"].includes(t));
      if (tokens.length > 0) {
        relValue = tokens.join(" ");
      }
    }
  }

  if (hasTargetBlank) {
    const merged = new Set((relValue ?? "").split(/\s+/).filter(Boolean));
    merged.add("noopener");
    merged.add("noreferrer");
    relValue = Array.from(merged).join(" ");
  }
  if (relValue) {
    kept.push(`rel="${escapeAttr(relValue)}"`);
  }
  return kept.length > 0 ? ` ${kept.join(" ")}` : "";
}

/**
 * Dependency-free HTML allowlist sanitizer for CMS and product rich text.
 */
export function sanitizeRichText(
  dirty: string | null | undefined,
): string | null {
  if (!dirty) return null;
  const stripped = dirty
    .replace(HTML_COMMENTS, "")
    .replace(STRIP_CONTENT_TAGS, "");
  return stripped.replace(
    /<\/?([a-zA-Z0-9-]+)([^>]*)>/g,
    (full, tag: string, attrs: string) => {
      const lowerTag = tag.toLowerCase();
      if (!ALLOWED_TAGS.has(lowerTag)) {
        return "";
      }
      if (full.startsWith("</")) {
        return lowerTag === "br" ? "" : `</${lowerTag}>`;
      }
      if (lowerTag === "br") {
        return "<br />";
      }
      if (lowerTag === "a") {
        return `<a${sanitizeAnchorAttrs(attrs)}>`;
      }
      return `<${lowerTag}>`;
    },
  );
}
