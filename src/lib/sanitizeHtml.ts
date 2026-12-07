import DOMPurify from "dompurify";
import { isSafeHrefUrl } from "./trusted-origins";

const ALLOWED_TAGS = [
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
];

const ALLOWED_ATTR = ["class", "href", "target", "rel", "title"];

let hooksRegistered = false;

function ensureDomPurifyHooks(): void {
  if (hooksRegistered || typeof window === "undefined") return;
  hooksRegistered = true;

  DOMPurify.addHook("afterSanitizeAttributes", (node) => {
    if ("hasAttribute" in node && node.hasAttribute("href")) {
      const href = node.getAttribute("href");
      if (!isSafeHrefUrl(href)) {
        node.removeAttribute("href");
      }
    }
    if ("tagName" in node && node.tagName === "A" && node.getAttribute("target") === "_blank") {
      node.setAttribute("rel", "noopener noreferrer");
    }
  });
}

function escapeHtmlForSsr(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Sanitizes rich HTML fragments with DOMPurify (mXSS-hardened) in the browser
 * and strict HTML escaping during SSR so no unsanitized markup can ever be emitted.
 */
export function sanitizeHtml(dirty?: string | null): string {
  if (!dirty) return "";
  const input = String(dirty);

  if (typeof window !== "undefined") {
    ensureDomPurifyHooks();
    return DOMPurify.sanitize(input, {
      ALLOWED_TAGS,
      ALLOWED_ATTR,
      ALLOW_DATA_ATTR: false,
      FORBID_TAGS: ["script", "style", "iframe", "object", "embed", "svg", "math", "form", "template", "noscript"],
      FORBID_ATTR: ["style"],
    });
  }

  return escapeHtmlForSsr(input);
}
