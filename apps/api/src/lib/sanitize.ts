import sanitizeHtml from "sanitize-html";

export function sanitizeRichText(
  dirty: string | null | undefined,
): string | null {
  if (!dirty) return null;
  return sanitizeHtml(dirty, {
    allowedTags: ["p", "br", "strong", "em", "ul", "ol", "li", "h3", "h4", "a"],
    allowedAttributes: {
      a: ["href", "rel", "target"],
    },
    allowedSchemes: ["http", "https", "mailto"],
  });
}
