const ALLOWED_TAGS = new Set([
  "p",
  "br",
  "div",
  "span",
  "h1",
  "h2",
  "h3",
  "h4",
  "b",
  "strong",
  "i",
  "em",
  "u",
  "s",
  "strike",
  "ul",
  "ol",
  "li",
  "blockquote",
  "hr",
  "font"
]);

const ALLOWED_STYLE_PROPS = new Set([
  "font-family",
  "font-size",
  "font-weight",
  "font-style",
  "text-decoration",
  "text-align",
  "color",
  "background-color",
  "line-height",
  "letter-spacing",
  "page-break-after"
]);

function filterSafeCss(styleText: string): string {
  if (!styleText) return "";
  const parts = styleText.split(";").map((s) => s.trim()).filter(Boolean);
  const safeParts: string[] = [];

  for (const part of parts) {
    const colonIdx = part.indexOf(":");
    if (colonIdx <= 0) continue;
    const prop = part.slice(0, colonIdx).trim().toLowerCase();
    const val = part.slice(colonIdx + 1).trim();
    if (!ALLOWED_STYLE_PROPS.has(prop)) continue;
    if (/url\s*\(|expression\s*\(|javascript:/i.test(val)) continue;
    safeParts.push(`${prop}: ${val}`);
  }
  return safeParts.join("; ");
}

/**
 * Sanitiza HTML gerado pelo editor de documentos removendo scripts, iframes e manipuladores on*,
 * preservando apenas tags e estilos tipográficos seguros.
 */
export function sanitizeDocumentHtml(html?: string | null): string {
  if (!html) return "<p><br></p>";

  // Preserva o marcador de quebra de página
  const PAGE_BREAK_PLACEHOLDER = "___PC_PAGE_BREAK___";
  const withPlaceholder = String(html).split("<!-- PAGE_BREAK -->").join(PAGE_BREAK_PLACEHOLDER);

  if (typeof document === "undefined") {
    return withPlaceholder
      .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
      .replace(/on\w+\s*=\s*(['"]).*?\1/gi, "")
      .replace(/javascript:/gi, "")
      .split(PAGE_BREAK_PLACEHOLDER)
      .join("<!-- PAGE_BREAK -->");
  }

  const container = document.createElement("div");
  container.innerHTML = withPlaceholder;

  const cleanNode = (node: Node) => {
    const children = Array.from(node.childNodes);
    for (const child of children) {
      if (child.nodeType === Node.COMMENT_NODE) {
        child.parentNode?.removeChild(child);
        continue;
      }
      if (child.nodeType === Node.ELEMENT_NODE) {
        const el = child as HTMLElement;
        const tag = el.tagName.toLowerCase();

        if (tag === "script" || tag === "style" || tag === "iframe" || tag === "object" || tag === "embed") {
          el.parentNode?.removeChild(el);
          continue;
        }

        if (!ALLOWED_TAGS.has(tag)) {
          // Desembrulha mantendo filhos de texto/formatação seguros
          cleanNode(el);
          const frag = document.createDocumentFragment();
          while (el.firstChild) {
            frag.appendChild(el.firstChild);
          }
          el.parentNode?.replaceChild(frag, el);
          continue;
        }

        // Remove todos os atributos exceto class, style e atributos seguros de <font>/data-page-break
        const attrs = Array.from(el.attributes);
        for (const attr of attrs) {
          const name = attr.name.toLowerCase();
          if (name === "style") {
            const safeStyle = filterSafeCss(attr.value);
            if (safeStyle) el.setAttribute("style", safeStyle);
            else el.removeAttribute("style");
          } else if (name === "class") {
            const safeClasses = attr.value
              .split(/\s+/)
              .filter((c) => /^[a-zA-Z0-9_-]+$/.test(c))
              .join(" ");
            if (safeClasses) el.setAttribute("class", safeClasses);
            else el.removeAttribute("class");
          } else if (tag === "font" && (name === "face" || name === "size" || name === "color")) {
            // Permitido para legado de execCommand
          } else if (name === "data-page-break") {
            // Permitido
          } else {
            el.removeAttribute(attr.name);
          }
        }

        cleanNode(el);
      }
    }
  };

  cleanNode(container);
  return container.innerHTML.split(PAGE_BREAK_PLACEHOLDER).join("<!-- PAGE_BREAK -->");
}

/**
 * Extrai texto legível limpo (sem tags HTML) para busca e prévia em listas.
 */
export function stripHtmlToPlainText(html?: string | null): string {
  if (!html) return "";
  const raw = String(html).split("<!-- PAGE_BREAK -->").join(" ");
  if (typeof document !== "undefined") {
    const div = document.createElement("div");
    div.innerHTML = raw;
    return (div.textContent || div.innerText || "").replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
  }
  return raw
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}
