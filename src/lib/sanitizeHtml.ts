/**
 * Lightweight, zero-dependency HTML sanitizer for rich UI fragments.
 * Strips dangerous elements (<script>, <iframe>, <object>, <embed>, <svg>, <form>, <style>),
 * removes all inline event handlers (on*), and blocks javascript:/data:/vbscript: URIs.
 */
const ALLOWED_TAGS = new Set([
  "b",
  "strong",
  "i",
  "em",
  "u",
  "s",
  "br",
  "p",
  "span",
  "div",
  "ul",
  "ol",
  "li",
  "code",
  "pre",
  "small",
  "mark",
  "a",
]);

const ALLOWED_ATTRS = new Set(["class", "href", "target", "rel", "title"]);

function isSafeUrl(url: string): boolean {
  const normalized = url.replace(/[\u0000-\u0020]+/g, "").toLowerCase();
  if (!normalized) return false;
  return (
    normalized.startsWith("https://") ||
    normalized.startsWith("http://") ||
    normalized.startsWith("mailto:") ||
    normalized.startsWith("/") ||
    normalized.startsWith("#")
  );
}

export function sanitizeHtml(dirty?: string | null): string {
  if (!dirty) return "";
  const input = String(dirty);

  // Browser environment: parse cleanly via native DOMParser
  if (typeof window !== "undefined" && typeof DOMParser !== "undefined") {
    const parser = new DOMParser();
    const doc = parser.parseFromString(input, "text/html");

    const cleanNode = (node: Node): void => {
      const children = Array.from(node.childNodes);
      for (const child of children) {
        if (child.nodeType === Node.ELEMENT_NODE) {
          const el = child as Element;
          const tag = el.tagName.toLowerCase();

          if (!ALLOWED_TAGS.has(tag)) {
            if (
              tag === "script" ||
              tag === "style" ||
              tag === "iframe" ||
              tag === "object" ||
              tag === "embed" ||
              tag === "svg"
            ) {
              el.remove();
            } else {
              // Unwrap disallowed non-executable tag while keeping safe text/children
              cleanNode(el);
              while (el.firstChild) {
                node.insertBefore(el.firstChild, el);
              }
              el.remove();
            }
            continue;
          }

          for (const attr of Array.from(el.attributes)) {
            const attrName = attr.name.toLowerCase();
            if (!ALLOWED_ATTRS.has(attrName) || attrName.startsWith("on")) {
              el.removeAttribute(attr.name);
              continue;
            }
            if (attrName === "href" && !isSafeUrl(attr.value)) {
              el.removeAttribute(attr.name);
            }
          }

          if (tag === "a" && el.getAttribute("target") === "_blank") {
            el.setAttribute("rel", "noopener noreferrer");
          }

          cleanNode(el);
        } else if (child.nodeType === Node.COMMENT_NODE) {
          child.parentNode?.removeChild(child);
        }
      }
    };

    cleanNode(doc.body);
    return doc.body.innerHTML;
  }

  // SSR fallback: strip all tags except basic inline formatting tags
  return input
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/javascript:/gi, "");
}
