import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  FileText,
  Folder,
  FolderPlus,
  FilePlus,
  Search,
  Printer,
  Trash2,
  ChevronRight,
  FolderOpen,
  ArrowLeft,
  X,
  Move,
  Copy,
  ExternalLink,
  CheckSquare,
  Square,
  ShieldCheck,
  PenTool,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Loader2,
  Check,
  Bold,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  Type,
  Plus,
  Minus,
  Pencil,
  Eye,
  EyeOff,
  ChevronUp,
  ChevronDown,
  Download,
  Edit3
} from "lucide-react";
import { supabaseGeral, isSupabaseConfigured } from "../lib/supabase";
import { LOGO_PROGRAMA_CERTO_BASE64 } from "../lib/logoBase64";
import { openDocumentPdfInBrowser, printDocumentInBrowser, downloadDocumentPdf } from "../lib/generateDocumentPdf";
import { GoogleDocsDocumentEditor } from "./GoogleDocsDocumentEditor";
import { sanitizeDocumentHtml, stripHtmlToPlainText } from "../lib/sanitizeDocHtml";

export interface DocFolder {
  id: string;
  matricula_usuario?: string;
  nome: string;
  nome_pasta?: string;
  criado_em: string;
}

export interface DocumentItem {
  id: string;
  matricula_usuario?: string;
  pasta_id: string | null; // null = sem pasta / fora de pasta (TEXT na nova tabela)
  nome_documento: string;
  titulo: string; // Alias sincronizado com nome_documento
  conteudo_html: string;
  conteudo: string; // Alias sincronizado com conteudo_html
  tamanho_titulo?: string | number;
  estilo_titulo?: "negrito" | "normal";
  alinhamento_titulo?: "center" | "left" | "right";
  tamanho_conteudo?: string | number;
  alinhamento_conteudo?: "justify" | "left" | "center" | "right";
  estilo_conteudo?: string;
  incluir_assinatura_programa_certo: boolean;
  incluir_assinatura_cordenacao: boolean;
  incluir_campo_assinatura_aluno: boolean;
  incluir_assinatura_aluno?: boolean;
  paginas_assinatura_programa_certo?: string; // "ultima" ou "1, 4, 6"
  paginas_assinatura_cordenacao?: string; // "ultima" ou "2"
  paginas_assinatura_aluno?: string; // "ultima"
  status: "rascunho" | "emitido" | "arquivado";
  criado_em: string;
  atualizado_em: string;
}

// Normalizador de ID de Pasta para garantir compatibilidade total entre string "f_123", número 123 e BigInt
export function normalizeFolderId(id: any): string {
  if (id === null || id === undefined) return "";
  const str = String(id).trim();
  return str.replace(/^f_/, "");
}

export function isSameFolder(a: any, b: any): boolean {
  const normA = normalizeFolderId(a);
  const normB = normalizeFolderId(b);
  if (!normA && !normB) return true;
  if (!normA || !normB) return false;
  return normA === normB;
}

export function isDocumentOutsideFolder(pastaId: any): boolean {
  if (pastaId === null || pastaId === undefined) return true;
  const str = String(pastaId).trim();
  return str === "" || str === "null" || str === "undefined" || str === "none";
}

export function cleanDbPastaId(val: any): string | null {
  if (val === null || val === undefined) return null;
  const s = String(val).trim();
  if (s === "" || s === "null" || s === "undefined" || s === "none") return null;
  return s;
}

export function toDbPastaIdNumber(val: any): number | null {
  const s = cleanDbPastaId(val);
  if (!s) return null;
  const n = Number(s.replace(/^f_/, ""));
  return !isNaN(n) && n > 0 ? n : null;
}

export interface FormattedA4Page {
  pageNumber: number;
  totalPages: number;
  isFirstPage: boolean;
  isLastPage: boolean;
  textSegments: string[];
  hasSignaturesOnThisPage: boolean;
}

function hasSignatureRuleOnPage(
  rule: string | undefined,
  pageNumber: number,
  totalPages: number
): boolean {
  if (!rule || rule.trim().toLowerCase() === "ultima" || rule.trim().toLowerCase() === "última") {
    return pageNumber === totalPages;
  }
  const nums = rule
    .split(/[,\s]+/)
    .map((n) => parseInt(n.trim(), 10))
    .filter((n) => !isNaN(n));
  if (nums.length === 0) return pageNumber === totalPages;
  return nums.includes(pageNumber);
}

function splitSingleHtmlSectionByHeight(
  htmlSection: string,
  contentSize: number,
  titleSize: number,
  maxUsableHeightPx: number
): string[] {
  const cleaned = sanitizeDocumentHtml(htmlSection);
  if (typeof document === "undefined") {
    return [cleaned];
  }

  const host = document.createElement("div");
  host.style.position = "fixed";
  host.style.left = "-99999px";
  host.style.top = "0";
  host.style.width = "698px"; // 794px - 96px (p-12)
  host.style.visibility = "hidden";
  host.style.pointerEvents = "none";
  host.style.fontFamily = "Arial, Helvetica, sans-serif";
  host.style.fontSize = `${contentSize}px`;
  host.style.lineHeight = "1.6";
  host.style.whiteSpace = "pre-wrap";
  host.style.wordBreak = "break-word";

  const styleEl = document.createElement("style");
  styleEl.textContent = `
    .pc-measure-box p, .pc-measure-box div { margin: 4px 0; min-height: 1.4em; font-size: ${contentSize}px; line-height: 1.6; }
    .pc-measure-box h1, .pc-measure-box h2, .pc-measure-box h3, .pc-measure-box h4 { margin: 12px 0; font-weight: 900; font-size: ${titleSize}px; line-height: 1.3; }
    .pc-measure-box ul { list-style-type: disc; padding-left: 1.5rem; margin: 6px 0; }
    .pc-measure-box ol { list-style-type: decimal; padding-left: 1.5rem; margin: 6px 0; }
    .pc-measure-box li { margin: 2px 0; }
  `;
  host.appendChild(styleEl);

  const measureBox = document.createElement("div");
  measureBox.className = "pc-measure-box";
  host.appendChild(measureBox);
  document.body.appendChild(host);

  const getPathNode = (root: Node, path: number[]): Node | null => {
    let curr: Node | null = root;
    for (const i of path) {
      if (!curr || !curr.childNodes || i < 0 || i >= curr.childNodes.length) return null;
      curr = curr.childNodes[i];
    }
    return curr;
  };

  const splitNodeAtWord = (block: HTMLElement): HTMLElement | null => {
    const pts: { path: number[]; offset: number }[] = [];
    const walk = (node: Node, path: number[]) => {
      if (node.nodeType === Node.TEXT_NODE) {
        const t = node.textContent || "";
        const re = /\S+\s*/g;
        let m: RegExpExecArray | null;
        while ((m = re.exec(t)) !== null) {
          pts.push({ path, offset: m.index + m[0].length });
        }
        return;
      }
      if (node.nodeType === Node.ELEMENT_NODE) {
        const ch = Array.from(node.childNodes);
        for (let i = 0; i < ch.length; i++) {
          if (ch[i].nodeType === Node.ELEMENT_NODE && (ch[i] as HTMLElement).tagName === "BR") {
            pts.push({ path, offset: i });
          } else {
            walk(ch[i], [...path, i]);
          }
        }
      }
    };
    walk(block, []);
    if (pts.length <= 1) return null;

    const parent = block.parentNode!;
    let currentRef: HTMLElement = block;
    let lo = 0;
    let hi = pts.length - 1;
    let best = -1;

    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const pt = pts[mid];
      const probe = block.cloneNode(true) as HTMLElement;
      const target = getPathNode(probe, pt.path);
      if (target) {
        const r = document.createRange();
        r.setStart(target, pt.offset);
        r.setEnd(probe, probe.childNodes.length);
        r.deleteContents();
      }
      parent.replaceChild(probe, currentRef);
      currentRef = probe;
      if (measureBox.scrollHeight <= maxUsableHeightPx) {
        best = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    parent.replaceChild(block, currentRef);

    if (best < 0) {
      if (measureBox.children.length === 1) best = 0;
      else return null;
    }
    if (best >= pts.length - 1) return null;

    const chosen = pts[best];
    const target = getPathNode(block, chosen.path);
    if (!target) return null;
    const tr = document.createRange();
    tr.setStart(target, chosen.offset);
    tr.setEnd(block, block.childNodes.length);
    const tailFrag = tr.extractContents();
    const tail = block.cloneNode(false) as HTMLElement;
    tail.appendChild(tailFrag);
    while (tail.firstChild && tail.firstChild.nodeType === Node.ELEMENT_NODE && (tail.firstChild as HTMLElement).tagName === "BR") {
      tail.removeChild(tail.firstChild);
    }
    if (tail.childNodes.length === 0) tail.appendChild(document.createElement("br"));
    return tail;
  };

  try {
    measureBox.innerHTML = cleaned;
    if (measureBox.scrollHeight <= maxUsableHeightPx) {
      return [cleaned];
    }

    const resultPages: string[] = [];
    let guard = 0;
    while (measureBox.childNodes.length > 0 && guard < 120) {
      guard++;
      if (measureBox.scrollHeight <= maxUsableHeightPx) {
        resultPages.push(sanitizeDocumentHtml(measureBox.innerHTML));
        break;
      }

      const overflow: Node[] = [];
      let innerGuard = 0;
      while (measureBox.scrollHeight > maxUsableHeightPx && measureBox.lastChild && innerGuard < 400) {
        innerGuard++;
        const last = measureBox.lastChild;
        const hasMultiple = measureBox.childNodes.length > 1;
        if (hasMultiple) {
          measureBox.removeChild(last);
          if (measureBox.scrollHeight <= maxUsableHeightPx && last.nodeType === Node.ELEMENT_NODE) {
            measureBox.appendChild(last);
            const lastEl = last as HTMLElement;
            const tag = lastEl.tagName.toUpperCase();
            if ((tag === "UL" || tag === "OL") && lastEl.children.length > 1) {
              const tailList = lastEl.cloneNode(false) as HTMLElement;
              while (measureBox.scrollHeight > maxUsableHeightPx && lastEl.children.length > 1) {
                const li = lastEl.lastElementChild!;
                lastEl.removeChild(li);
                tailList.insertBefore(li, tailList.firstChild);
              }
              if (measureBox.scrollHeight > maxUsableHeightPx && lastEl.children.length === 1) {
                measureBox.removeChild(lastEl);
                while (tailList.firstChild) lastEl.appendChild(tailList.firstChild);
                overflow.unshift(lastEl);
              } else if (tailList.children.length > 0) {
                overflow.unshift(tailList);
              }
              break;
            }
            const tail = splitNodeAtWord(lastEl);
            if (tail) {
              overflow.unshift(tail);
            } else {
              measureBox.removeChild(lastEl);
              overflow.unshift(lastEl);
            }
            break;
          } else {
            overflow.unshift(last);
          }
        } else {
          if (last.nodeType === Node.ELEMENT_NODE) {
            const tail = splitNodeAtWord(last as HTMLElement);
            if (tail) {
              overflow.unshift(tail);
            }
          }
          break;
        }
      }

      resultPages.push(sanitizeDocumentHtml(measureBox.innerHTML));
      measureBox.innerHTML = "";
      for (const n of overflow) {
        measureBox.appendChild(n);
      }
    }

    return resultPages.length > 0 ? resultPages : [cleaned];
  } finally {
    if (host.parentNode) {
      host.parentNode.removeChild(host);
    }
  }
}

// Algoritmo preciso de paginação A4 baseado em altura física (794px x 1123px)
export function paginateDocumentContent({
  titulo,
  titleSize,
  conteudo,
  contentSize,
  hasSignatures,
  incluirAssinaturaProgramaCerto,
  incluirAssinaturaCordenacao,
  incluirCampoAssinaturaAluno,
  paginasAssinaturaProgramaCerto,
  paginasAssinaturaCordenacao,
  paginasAssinaturaAluno,
}: {
  titulo: string;
  titleSize: number;
  conteudo: string;
  contentSize: number;
  hasSignatures: boolean;
  incluirAssinaturaProgramaCerto?: boolean;
  incluirAssinaturaCordenacao?: boolean;
  incluirCampoAssinaturaAluno?: boolean;
  paginasAssinaturaProgramaCerto?: string;
  paginasAssinaturaCordenacao?: string;
  paginasAssinaturaAluno?: string;
}): FormattedA4Page[] {
  // Orçamento vertical em pixels (A4 = 1123px a 96 DPI):
  const A4_USABLE_HEIGHT = 880;
  const SIGN_BOX_HEIGHT = 155;
  const titleCharsPerLine = Math.max(15, Math.floor(670 / (titleSize * 0.58)));
  const titleLinesEst = Math.max(1, Math.ceil(((titulo || "").trim().length || 1) / titleCharsPerLine));
  const titleHeightEst = (titleLinesEst * titleSize * 1.3) + 48; // margem generosa entre título e conteúdo
  const page1MaxHeight = Math.max(220, A4_USABLE_HEIGHT - titleHeightEst);
  const subsequentMaxHeight = A4_USABLE_HEIGHT;

  const lineHeight = contentSize * 1.6;
  const charsPerLine = Math.max(25, Math.floor(670 / (contentSize * 0.52)));

  const textToProcess = conteudo ?? "";

  // Se o conteúdo for HTML rico (ou possuir PAGE_BREAK), respeita quebras manuais E fatia seções grandes no limite A4
  if (textToProcess.includes("<!-- PAGE_BREAK -->") || /<(p|h[1-6]|div|ul|ol|li|span|br)[^>]*>/i.test(textToProcess)) {
    const rawSections = textToProcess.includes("<!-- PAGE_BREAK -->")
      ? textToProcess.split("<!-- PAGE_BREAK -->")
      : textToProcess.includes("\f")
      ? textToProcess.split("\f")
      : [textToProcess];

    let slicedHtmlPages: string[] = [];
    for (const sec of rawSections) {
      const subPages = splitSingleHtmlSectionByHeight(sec, contentSize, titleSize, A4_USABLE_HEIGHT);
      slicedHtmlPages.push(...subPages);
    }

    if (slicedHtmlPages.length === 0) {
      slicedHtmlPages = ["<p><br></p>"];
    }

    // Verifica se alguma página com assinaturas precisa de orçamento reduzido (ex: última página)
    const anyRuleBasedSignatures = Boolean(
      incluirAssinaturaProgramaCerto || incluirAssinaturaCordenacao || incluirCampoAssinaturaAluno || hasSignatures
    );
    if (anyRuleBasedSignatures) {
      const finalChecked: string[] = [];
      const provisionalTotal = slicedHtmlPages.length;
      for (let idx = 0; idx < slicedHtmlPages.length; idx++) {
        const pageNum = idx + 1;
        const pageHasSigs =
          (Boolean(incluirAssinaturaProgramaCerto) && hasSignatureRuleOnPage(paginasAssinaturaProgramaCerto, pageNum, provisionalTotal)) ||
          (Boolean(incluirAssinaturaCordenacao) && hasSignatureRuleOnPage(paginasAssinaturaCordenacao, pageNum, provisionalTotal)) ||
          (Boolean(incluirCampoAssinaturaAluno) && hasSignatureRuleOnPage(paginasAssinaturaAluno, pageNum, provisionalTotal)) ||
          (!incluirAssinaturaProgramaCerto && !incluirAssinaturaCordenacao && !incluirCampoAssinaturaAluno && hasSignatures && pageNum === provisionalTotal);

        if (pageHasSigs) {
          const splitWithSigBudget = splitSingleHtmlSectionByHeight(
            slicedHtmlPages[idx],
            contentSize,
            titleSize,
            A4_USABLE_HEIGHT - SIGN_BOX_HEIGHT
          );
          finalChecked.push(...splitWithSigBudget);
        } else {
          finalChecked.push(slicedHtmlPages[idx]);
        }
      }
      slicedHtmlPages = finalChecked;
    }

    const total = Math.max(1, slicedHtmlPages.length);
    return slicedHtmlPages.map((htmlPage, idx) => ({
      pageNumber: idx + 1,
      totalPages: total,
      isFirstPage: idx === 0,
      isLastPage: idx === total - 1,
      textSegments: [sanitizeDocumentHtml(htmlPage)],
      hasSignaturesOnThisPage: hasSignatures && idx === total - 1,
    }));
  }

  const rawParagraphs = textToProcess.split("\n");

  const pages: { segments: string[] }[] = [{ segments: [] }];
  let currentPageIndex = 0;
  let currentUsedHeight = 0;
  const getMaxHeight = (idx: number) => (idx === 0 ? page1MaxHeight : subsequentMaxHeight);

  for (let i = 0; i < rawParagraphs.length; i++) {
    const para = rawParagraphs[i];
    let unitHeight: number;
    if (para === "") {
      unitHeight = lineHeight; // altura de uma linha em branco exata (Enter)
    } else {
      const pLines = Math.max(1, Math.ceil(para.length / charsPerLine));
      unitHeight = pLines * lineHeight;
    }

    const maxH = getMaxHeight(currentPageIndex);

    if (currentUsedHeight + unitHeight > maxH && pages[currentPageIndex].segments.length > 0) {
      currentPageIndex++;
      pages.push({ segments: [para] });
      currentUsedHeight = unitHeight;
    } else {
      pages[currentPageIndex].segments.push(para);
      currentUsedHeight += unitHeight;
    }
  }

  // Verifica se a caixa de assinaturas cabe na folha atual
  let signPageIdx = currentPageIndex;
  if (hasSignatures) {
    const maxH = getMaxHeight(currentPageIndex);
    if (currentUsedHeight + SIGN_BOX_HEIGHT > maxH) {
      currentPageIndex++;
      pages.push({ segments: [] });
      signPageIdx = currentPageIndex;
    }
  }

  const total = pages.length;
  return pages.map((p, idx) => ({
    pageNumber: idx + 1,
    totalPages: total,
    isFirstPage: idx === 0,
    isLastPage: idx === total - 1,
    textSegments: p.segments,
    hasSignaturesOnThisPage: hasSignatures && (idx === signPageIdx),
  }));
}

export function parseFontSize(val: any, defaultVal: number): number {
  if (typeof val === "number" && !isNaN(val) && val > 0) return val;
  if (!val) return defaultVal;
  const num = parseInt(String(val), 10);
  if (!isNaN(num) && num > 0) return num;
  if (val === "pequeno") return Math.max(8, defaultVal - 4);
  if (val === "grande") return defaultVal + 6;
  return defaultVal;
}

function escapeHtml(text: string): string {
  return (text || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function escapeRegExp(string: string): string {
  return string.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function formatContentWithBoldHtml(content: string, estiloConteudo?: string): string {
  if (!content) return "";
  const trimmed = (estiloConteudo || "").trim().toLowerCase();
  if (trimmed === "tudo" || trimmed === "todo") {
    return `<strong>${escapeHtml(content)}</strong>`;
  }
  let safeHtml = escapeHtml(content);
  if (!trimmed) return safeHtml;

  const words = trimmed
    .split(",")
    .map((w) => w.trim())
    .filter(Boolean);

  if (words.length === 0) return safeHtml;

  for (const word of words) {
    const escaped = escapeRegExp(escapeHtml(word));
    const regex = new RegExp(`(${escaped})`, "gi");
    safeHtml = safeHtml.replace(regex, "<strong>$1</strong>");
  }
  return safeHtml;
}

export function RenderFormattedContent({
  content,
  estiloConteudo,
  className,
}: {
  content: string;
  estiloConteudo?: string;
  className?: string;
}) {
  // Se o conteúdo for código HTML, sanitiza e renderiza formatado
  if (content && content.includes("<") && content.includes(">")) {
    const safeHtml = sanitizeDocumentHtml(content);
    return (
      <div
        className={`prose max-w-none text-inherit [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:pl-6 [&_h1]:font-black [&_h2]:font-black [&_h2]:uppercase [&_h2]:text-center [&_h2]:my-3 [&_p]:my-1 ${className || ""}`}
        dangerouslySetInnerHTML={{ __html: safeHtml }}
      />
    );
  }

  const isAllBold = (estiloConteudo || "").trim().toLowerCase() === "tudo" || (estiloConteudo || "").trim().toLowerCase() === "todo";
  if (isAllBold) {
    return <span className={`font-black ${className || ""}`}>{content}</span>;
  }
  const trimmed = (estiloConteudo || "").trim().toLowerCase();
  const words = trimmed
    ? trimmed
        .split(",")
        .map((w) => w.trim())
        .filter(Boolean)
    : [];

  if (words.length === 0) {
    return <span className={className}>{content}</span>;
  }

  const regexPattern = words.map(escapeRegExp).join("|");
  const regex = new RegExp(`(${regexPattern})`, "gi");
  const parts = content.split(regex);

  return (
    <span className={className}>
      {parts.map((part, index) => {
        const isMatch = words.some((w) => w.toLowerCase() === part.toLowerCase());
        if (isMatch) {
          return (
            <strong key={index} className="font-black text-zinc-950">
              {part}
            </strong>
          );
        }
        return <React.Fragment key={index}>{part}</React.Fragment>;
      })}
    </span>
  );
}

/**
 * Componente que renderiza a visualização do documento em formato de impressão.
 * Escala responsivamente para que a folha fique 100% visível em qualquer tamanho de tela
 * (computador ou celular) sem cortar pela metade, mantendo cabeçalho, conteúdo e assinaturas
 * lado a lado idêntico à impressão do PDF.
 */
export function SulfiteDocumentSheet({
  titulo,
  tamanhoTitulo,
  estiloTitulo,
  alinhamentoTitulo,
  conteudo,
  tamanhoConteudo,
  alinhamentoConteudo,
  estiloConteudo,
  incluirAssinaturaProgramaCerto,
  incluirAssinaturaCordenacao,
  incluirCampoAssinaturaAluno,
  paginasAssinaturaProgramaCerto,
  paginasAssinaturaCordenacao,
  paginasAssinaturaAluno,
  dataCriacao,
}: {
  titulo: string;
  tamanhoTitulo: string | number;
  estiloTitulo?: "negrito" | "normal";
  alinhamentoTitulo?: "center" | "left" | "right";
  conteudo: string;
  tamanhoConteudo: string | number;
  alinhamentoConteudo?: "justify" | "left" | "center" | "right";
  estiloConteudo?: string;
  incluirAssinaturaProgramaCerto?: boolean;
  incluirAssinaturaCordenacao?: boolean;
  incluirCampoAssinaturaAluno?: boolean;
  paginasAssinaturaProgramaCerto?: string;
  paginasAssinaturaCordenacao?: string;
  paginasAssinaturaAluno?: string;
  dataCriacao?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState<number>(1);

  const titleSize = parseFontSize(tamanhoTitulo, 18);
  const contentSize = parseFontSize(tamanhoConteudo, 16);

  const dataAtual = dataCriacao
    ? new Date(dataCriacao).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" })
    : new Date().toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
  const horaAtual = new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

  const hasAnySignature = Boolean(
    incluirAssinaturaProgramaCerto ||
    incluirAssinaturaCordenacao ||
    incluirCampoAssinaturaAluno
  );

  const getAlignClass = (align?: string) => {
    if (align === "left") return "text-left";
    if (align === "center") return "text-center";
    if (align === "right") return "text-right";
    return "text-justify";
  };

  const pages = useMemo(() => {
    return paginateDocumentContent({
      titulo,
      titleSize,
      conteudo,
      contentSize,
      hasSignatures: hasAnySignature,
      incluirAssinaturaProgramaCerto,
      incluirAssinaturaCordenacao,
      incluirCampoAssinaturaAluno,
      paginasAssinaturaProgramaCerto,
      paginasAssinaturaCordenacao,
      paginasAssinaturaAluno,
    });
  }, [
    titulo,
    titleSize,
    conteudo,
    contentSize,
    hasAnySignature,
    incluirAssinaturaProgramaCerto,
    incluirAssinaturaCordenacao,
    incluirCampoAssinaturaAluno,
    paginasAssinaturaProgramaCerto,
    paginasAssinaturaCordenacao,
    paginasAssinaturaAluno,
  ]);

  useEffect(() => {
    const updateScale = () => {
      if (containerRef.current) {
        const availableW = containerRef.current.clientWidth;
        const targetScale = Math.min(1, Math.max(0.18, (availableW - 32) / 794));
        setScale(targetScale);
      }
    };

    updateScale();
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined" && containerRef.current) {
      ro = new ResizeObserver(updateScale);
      ro.observe(containerRef.current);
    }
    window.addEventListener("resize", updateScale);
    return () => {
      if (ro) ro.disconnect();
      window.removeEventListener("resize", updateScale);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="w-full py-6 px-1 sm:px-4 bg-zinc-200/90 rounded-2xl flex flex-col items-center shadow-inner overflow-hidden select-text space-y-6"
    >
      {/* Barra de Status da Folha A4 */}
      <div className="w-full max-w-[794px] flex items-center justify-between px-3 text-xs font-bold text-zinc-600 bg-white/80 py-2 rounded-xl border border-zinc-300 shadow-2xs">
        <span className="flex items-center gap-1.5 text-[#0b439c] font-black uppercase tracking-wider text-[11px]">
          <FileText className="w-3.5 h-3.5" />
          Folha Sulfite A4 (Fatiada para Impressão)
        </span>
        <span className="bg-zinc-800 text-white px-2.5 py-0.5 rounded-full text-[10px] font-black">
          {pages.length} {pages.length === 1 ? "Página" : "Páginas"}
        </span>
      </div>

      {/* Pilha de Folhas A4 Reais (Fatiadas exatamente como na impressão) */}
      <div className="w-full flex flex-col items-center space-y-8">
        {pages.map((page, pIdx) => {
          const scaledW = Math.round(794 * scale);
          const scaledH = Math.round(1123 * scale);

          return (
            <React.Fragment key={page.pageNumber}>
              {/* Linha de corte de impressão se houver mais de uma página */}
              {pIdx > 0 && (
                <div className="w-full max-w-[794px] flex items-center justify-center gap-3 py-1 select-none">
                  <div className="h-px bg-zinc-400 flex-1 border-t border-dashed border-zinc-400" />
                  <span className="text-[10px] font-black uppercase tracking-widest text-zinc-500 bg-zinc-100 px-3 py-1 rounded-full border border-zinc-300 shadow-2xs">
                    Corte de Impressão • Início da Página {page.pageNumber}
                  </span>
                  <div className="h-px bg-zinc-400 flex-1 border-t border-dashed border-zinc-400" />
                </div>
              )}

              {/* Wrapper dimensionado na proporção escalada */}
              <div
                style={{
                  width: `${scaledW}px`,
                  height: `${scaledH}px`,
                  position: "relative",
                }}
                className="shrink-0 transition-all duration-150 shadow-2xl rounded-xs border border-zinc-300 bg-white"
              >
                {/* Folha A4 individual pura (794px x 1123px) */}
                <div
                  className="bg-white text-zinc-900 p-12 flex flex-col justify-between"
                  style={{
                    width: "794px",
                    height: "1123px",
                    maxHeight: "1123px",
                    overflow: "hidden",
                    transform: `scale(${scale})`,
                    transformOrigin: "top left",
                    position: "absolute",
                    top: 0,
                    left: 0,
                  }}
                >
                  {/* PARTE SUPERIOR DA FOLHA */}
                  <div className="flex-1 flex flex-col min-h-0">
                    {/* 1. CABEÇALHO OFICIAL COM LOGO PROGRAMA CERTO */}
                    <div className="flex items-center justify-between border-b border-zinc-200 pb-3 mb-6 shrink-0">
                      <div className="flex items-center gap-3">
                        <img
                          src={LOGO_PROGRAMA_CERTO_BASE64}
                          alt="Logo Gestão Cursos Programa Certo"
                          className="w-10 h-10 rounded-xl object-contain shadow-2xs border border-zinc-200/80 shrink-0"
                        />
                        <div className="flex flex-col justify-center">
                          <h1 className="text-lg font-black text-zinc-900 leading-none">
                            Gestão <span className="text-[#0b439c]">Cursos</span>
                          </h1>
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-500 mt-0.5">
                            Programa Certo
                          </span>
                        </div>
                      </div>

                      {/* Badge da Folha */}
                      <div className="px-3 py-1 bg-blue-50 border border-blue-200/80 rounded-lg text-[10px] font-black text-[#0b439c] uppercase tracking-wider">
                        {page.isFirstPage ? "DOCUMENTO OFICIAL" : `CONTINUAÇÃO • PÁG. ${page.pageNumber}`}
                      </div>
                    </div>

                    {/* 2. TÍTULO LEGADO (somente se não houver HTML com títulos no conteúdo) */}
                    {page.isFirstPage && !/<(p|h[1-6]|div|ul|ol|li|span|br)[^>]*>/i.test(conteudo || "") && (
                      <div className="mb-8 shrink-0">
                        <h2
                          style={{
                            fontSize: `${titleSize}px`,
                            lineHeight: 1.3,
                            fontFamily: "Arial, Helvetica, sans-serif",
                          }}
                          className={`uppercase tracking-wide text-zinc-900 ${
                            estiloTitulo === "normal" ? "font-semibold" : "font-black"
                          } ${getAlignClass(alinhamentoTitulo)}`}
                        >
                          {titulo.trim() || "(TÍTULO DO DOCUMENTO)"}
                        </h2>
                      </div>
                    )}

                    {/* 3. CONTEÚDO CORRESPONDENTE A ESTA FOLHA (Formatação e quebras exatas como digitadas) */}
                    <div
                      style={{
                        fontSize: `${contentSize}px`,
                        lineHeight: 1.6,
                        fontFamily: "Arial, Helvetica, sans-serif",
                        whiteSpace: "pre-wrap",
                        wordBreak: "break-word",
                      }}
                      className={`text-zinc-800 whitespace-pre-wrap flex-1 overflow-hidden ${getAlignClass(alinhamentoConteudo)}`}
                    >
                      <RenderFormattedContent
                        content={page.textSegments.join("\n")}
                        estiloConteudo={estiloConteudo}
                      />
                    </div>
                  </div>

                  {/* PARTE INFERIOR DA FOLHA */}
                  <div className="mt-auto pt-4 shrink-0">
                    {/* 4. HOMOLOGAÇÃO E ASSINATURAS (CONFORME PÁGINAS CONFIGURADAS) */}
                    {(() => {
                      const isSignOnPage = (rule: string | undefined) => {
                        if (!rule || rule.trim().toLowerCase() === "ultima" || rule.trim().toLowerCase() === "última") {
                          return page.isLastPage;
                        }
                        const nums = rule.split(/[,\s]+/).map((n) => parseInt(n.trim(), 10)).filter((n) => !isNaN(n));
                        if (nums.length === 0) return page.isLastPage;
                        return nums.includes(page.pageNumber);
                      };

                      const hasPc = !!incluirAssinaturaProgramaCerto && isSignOnPage(paginasAssinaturaProgramaCerto);
                      const hasCoord = !!incluirAssinaturaCordenacao && isSignOnPage(paginasAssinaturaCordenacao);
                      const hasAluno = !!incluirCampoAssinaturaAluno && isSignOnPage(paginasAssinaturaAluno);

                      if (!hasPc && !hasCoord && !hasAluno) return null;

                      return (
                        <div className="border border-zinc-300 rounded-xl p-4 bg-white mb-5 shadow-2xs">
                          <div className="text-[9px] font-black uppercase tracking-wider text-zinc-400 mb-5">
                            HOMOLOGAÇÃO E ASSINATURAS INSTITUCIONAIS
                          </div>

                          <div className="flex items-end justify-between gap-6 w-full">
                            {/* Assinatura Programa Certo */}
                            {hasPc && (
                              <div className="flex-1 min-w-0 text-center flex flex-col items-center">
                                <div className="flex items-center justify-center gap-1.5 mb-2">
                                  <img
                                    src={LOGO_PROGRAMA_CERTO_BASE64}
                                    alt="Logo Gestão Cursos Programa Certo"
                                    className="w-5 h-5 rounded object-contain shrink-0"
                                  />
                                  <span className="text-xs font-black text-zinc-900 truncate">
                                    Programa <span className="text-[#0b439c]">Certo</span>
                                  </span>
                                </div>
                                <div className="w-full border-t border-zinc-800 mb-1.5" />
                                <div className="text-xs font-extrabold text-zinc-900 truncate w-full">Gestor Responsável</div>
                                <div className="text-[10px] text-zinc-500 truncate w-full">Administração Programa Certo</div>
                              </div>
                            )}

                            {/* Assinatura Coordenação */}
                            {hasCoord && (
                              <div className="flex-1 min-w-0 text-center flex flex-col items-center">
                                <div className="h-7" />
                                <div className="w-full border-t border-zinc-800 mb-1.5" />
                                <div className="text-xs font-extrabold text-zinc-900 truncate w-full">Data: ____ / ____ / ________</div>
                                <div className="text-[10px] text-zinc-500 truncate w-full">Visto da Coordenação</div>
                              </div>
                            )}

                            {/* Assinatura Aluno */}
                            {hasAluno && (
                              <div className="flex-1 min-w-0 text-center flex flex-col items-center">
                                <div className="h-7" />
                                <div className="w-full border-t border-zinc-800 mb-1.5" />
                                <div className="text-xs font-extrabold text-zinc-900 truncate w-full">Assinatura do Aluno</div>
                                <div className="text-[10px] text-zinc-500 truncate w-full">Estudante / Responsável Legal</div>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })()}

                    {/* 5. RODAPÉ OFICIAL DA FOLHA COM NUMERAÇÃO DE PÁGINA */}
                    <div className="border-t border-zinc-200 pt-2.5 flex items-center justify-between text-[10px] text-zinc-400 font-medium">
                      <div>
                        <strong className="text-zinc-600 font-bold">Programa Certo</strong> — Plataforma Educacional
                      </div>
                      <div className="font-bold text-zinc-600">
                        {pages.length > 1 ? `Página ${page.pageNumber} de ${pages.length}` : "Documento Oficial"}
                      </div>
                      <div>
                        Emitido em: {dataAtual} às {horaAtual}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
}

function DocumentTitleEditor({
  docTitulo,
  setDocTitulo,
  docTamanhoTitulo,
  setDocTamanhoTitulo,
  docEstiloTitulo,
  setDocEstiloTitulo,
  docAlinhamentoTitulo,
  setDocAlinhamentoTitulo,
}: {
  docTitulo: string;
  setDocTitulo: (val: string) => void;
  docTamanhoTitulo: number | string;
  setDocTamanhoTitulo: React.Dispatch<React.SetStateAction<number>>;
  docEstiloTitulo: "negrito" | "normal";
  setDocEstiloTitulo: React.Dispatch<React.SetStateAction<"negrito" | "normal">>;
  docAlinhamentoTitulo: "center" | "left" | "right";
  setDocAlinhamentoTitulo: (val: "center" | "left" | "right") => void;
}) {
  const currentSize = parseFontSize(docTamanhoTitulo, 18);

  return (
    <div className="space-y-2">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <label className="block font-bold text-sm text-zinc-800">
          Título do Documento:
        </label>

        {/* Barra de Ferramentas do Título: 1. Tamanho [-] [num] [+], 2. [B], 3. Alinhamento no final */}
        <div className="flex items-center gap-1.5 flex-wrap bg-zinc-100/90 p-1.5 rounded-xl border border-zinc-200 text-xs">
          {/* 1. Tamanho da Fonte com botões [-] e [+] */}
          <div className="inline-flex items-center bg-white rounded-lg border border-zinc-200 shadow-2xs p-0.5">
            <button
              type="button"
              onClick={() => setDocTamanhoTitulo(Math.max(10, currentSize - 1))}
              title="Diminuir tamanho da letra do título"
              className="w-7 h-7 flex items-center justify-center rounded text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900 font-black cursor-pointer transition-colors"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="px-2 font-mono font-black text-xs text-zinc-900 min-w-8 text-center select-none">
              {currentSize}
            </span>
            <button
              type="button"
              onClick={() => setDocTamanhoTitulo(Math.min(40, currentSize + 1))}
              title="Aumentar tamanho da letra do título"
              className="w-7 h-7 flex items-center justify-center rounded text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900 font-black cursor-pointer transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* 2. Negrito (B) "bzinho ali do lado" */}
          <button
            type="button"
            onClick={() => setDocEstiloTitulo(docEstiloTitulo === "negrito" ? "normal" : "negrito")}
            title="Alternar Negrito (B) do Título"
            className={`w-7 h-7 flex items-center justify-center rounded-lg border transition-all cursor-pointer font-black text-xs ${
              docEstiloTitulo === "negrito"
                ? "bg-zinc-900 text-white border-zinc-900 shadow-xs"
                : "bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-100"
            }`}
          >
            <Bold className="w-3.5 h-3.5 stroke-[3]" />
          </button>

          {/* 3. Alinhamento no final */}
          <div className="inline-flex items-center rounded-lg bg-white p-0.5 border border-zinc-200 shadow-2xs">
            <button
              type="button"
              onClick={() => setDocAlinhamentoTitulo("left")}
              title="Alinhar à esquerda"
              className={`p-1.5 rounded-md transition-all cursor-pointer ${
                docAlinhamentoTitulo === "left" ? "bg-[#0b439c] text-white" : "text-zinc-600 hover:bg-zinc-50"
              }`}
            >
              <AlignLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setDocAlinhamentoTitulo("center")}
              title="Centralizado no meio"
              className={`p-1.5 rounded-md transition-all cursor-pointer ${
                docAlinhamentoTitulo === "center" ? "bg-[#0b439c] text-white" : "text-zinc-600 hover:bg-zinc-50"
              }`}
            >
              <AlignCenter className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setDocAlinhamentoTitulo("right")}
              title="Alinhar à direita"
              className={`p-1.5 rounded-md transition-all cursor-pointer ${
                docAlinhamentoTitulo === "right" ? "bg-[#0b439c] text-white" : "text-zinc-600 hover:bg-zinc-50"
              }`}
            >
              <AlignRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      <input
        type="text"
        value={docTitulo}
        onChange={(e) => setDocTitulo(e.target.value)}
        placeholder="Ex: DECLARAÇÃO DE CONCLUSÃO DE CURSO"
        style={{
          textAlign: docAlinhamentoTitulo,
        }}
        className={`w-full px-4 py-2.5 rounded-xl border border-zinc-300 text-zinc-900 focus:outline-none focus:border-[#0b439c] transition-all bg-white uppercase text-base ${
          docEstiloTitulo === "negrito" ? "font-black" : "font-semibold"
        }`}
        required
      />
    </div>
  );
}

function DocumentContentEditor({
  docConteudo,
  setDocConteudo,
  docTamanhoConteudo,
  setDocTamanhoConteudo,
  docAlinhamentoConteudo,
  setDocAlinhamentoConteudo,
  docEstiloConteudo,
  docTitulo,
  docTamanhoTitulo,
  docEstiloTitulo,
  docAlinhamentoTitulo,
  incluirAssinaturaProgramaCerto,
  incluirAssinaturaCordenacao,
  incluirCampoAssinaturaAluno,
  textareaRef,
  onToggleBold,
}: {
  docConteudo: string;
  setDocConteudo: (val: string) => void;
  docTamanhoConteudo: number | string;
  setDocTamanhoConteudo: React.Dispatch<React.SetStateAction<number>>;
  docAlinhamentoConteudo: "justify" | "left" | "center" | "right";
  setDocAlinhamentoConteudo: (val: "justify" | "left" | "center" | "right") => void;
  docEstiloConteudo: string;
  docTitulo: string;
  docTamanhoTitulo: number | string;
  docEstiloTitulo: "negrito" | "normal";
  docAlinhamentoTitulo: "center" | "left" | "right";
  incluirAssinaturaProgramaCerto?: boolean;
  incluirAssinaturaCordenacao?: boolean;
  incluirCampoAssinaturaAluno?: boolean;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  onToggleBold: () => void;
}) {
  const currentContentSize = parseFontSize(docTamanhoConteudo, 16);
  const isAllBold = docEstiloConteudo.trim().toLowerCase() === "tudo";
  const hasBoldWords = !isAllBold && docEstiloConteudo.trim().length > 0;
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <label className="block font-bold text-sm text-zinc-800">
            Conteúdo do Documento:
          </label>

          {/* Barra de Ferramentas do Conteúdo: 1. Tamanho [-] [num] [+], 2. [B], 3. Alinhamento no final */}
          <div className="flex items-center gap-1.5 flex-wrap bg-zinc-100/90 p-1.5 rounded-xl border border-zinc-200 text-xs">
            {/* 1. Tamanho da Fonte com botões [-] e [+] */}
            <div className="inline-flex items-center bg-white rounded-lg border border-zinc-200 shadow-2xs p-0.5">
              <button
                type="button"
                onClick={() => setDocTamanhoConteudo(Math.max(8, currentContentSize - 1))}
                title="Diminuir tamanho da letra do conteúdo"
                className="w-7 h-7 flex items-center justify-center rounded text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900 font-black cursor-pointer transition-colors"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="px-2 font-mono font-black text-xs text-zinc-900 min-w-8 text-center select-none">
                {currentContentSize}
              </span>
              <button
                type="button"
                onClick={() => setDocTamanhoConteudo(Math.min(32, currentContentSize + 1))}
                title="Aumentar tamanho da letra do conteúdo"
                className="w-7 h-7 flex items-center justify-center rounded text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900 font-black cursor-pointer transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* 2. Negrito (B) "bzinho ali do lado" */}
            <button
              type="button"
              onClick={onToggleBold}
              title="Negrito (B): Se nada estiver selecionado, deixa tudo em negrito. Se selecionar uma palavra ou trecho, aplica na seleção."
              className={`w-7 h-7 flex items-center justify-center rounded-lg border transition-all cursor-pointer font-black text-xs ${
                isAllBold
                  ? "bg-zinc-900 text-white border-zinc-900 shadow-xs"
                  : hasBoldWords
                  ? "bg-[#0b439c] text-white border-[#0b439c] shadow-xs"
                  : "bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-100"
              }`}
            >
              <Bold className="w-3.5 h-3.5 stroke-[3]" />
            </button>

            {/* 3. Alinhamento no final */}
            <div className="inline-flex items-center rounded-lg bg-white p-0.5 border border-zinc-200 shadow-2xs">
              <button
                type="button"
                onClick={() => setDocAlinhamentoConteudo("justify")}
                title="Justificado (alinhado dos dois lados)"
                className={`p-1.5 rounded-md transition-all cursor-pointer ${
                  docAlinhamentoConteudo === "justify" ? "bg-[#0b439c] text-white" : "text-zinc-600 hover:bg-zinc-50"
                }`}
              >
                <AlignJustify className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setDocAlinhamentoConteudo("left")}
                title="Alinhar à esquerda"
                className={`p-1.5 rounded-md transition-all cursor-pointer ${
                  docAlinhamentoConteudo === "left" ? "bg-[#0b439c] text-white" : "text-zinc-600 hover:bg-zinc-50"
                }`}
              >
                <AlignLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setDocAlinhamentoConteudo("center")}
                title="Centralizado no meio"
                className={`p-1.5 rounded-md transition-all cursor-pointer ${
                  docAlinhamentoConteudo === "center" ? "bg-[#0b439c] text-white" : "text-zinc-600 hover:bg-zinc-50"
                }`}
              >
                <AlignCenter className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setDocAlinhamentoConteudo("right")}
                title="Alinhar à direita"
                className={`p-1.5 rounded-md transition-all cursor-pointer ${
                  docAlinhamentoConteudo === "right" ? "bg-[#0b439c] text-white" : "text-zinc-600 hover:bg-zinc-50"
                }`}
              >
                <AlignRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        <textarea
          ref={textareaRef}
          rows={10}
          value={docConteudo}
          onChange={(e) => setDocConteudo(e.target.value)}
          style={{ fontFamily: "Arial, Helvetica, sans-serif" }}
          className={`w-full p-4 rounded-xl border border-zinc-300 text-zinc-900 focus:outline-none focus:border-[#0b439c] text-sm sm:text-base leading-relaxed resize-y bg-zinc-50/40 focus:bg-white ${
            isAllBold ? "font-black" : "font-normal"
          }`}
          placeholder="Digite o texto do documento..."
          required
        />
      </div>

      {/* Pré-visualização do Documento (Abre e fecha com botão de ver / ocultar para não precisar rolar até o fim) */}
      <div className="space-y-3 pt-3 border-t border-zinc-200/80">
        <div className="flex items-center justify-between px-1 flex-wrap gap-2">
          <span className="text-xs font-black uppercase tracking-wider text-zinc-700 flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5 text-[#0b439c]" />
            Pré-visualização do Documento
          </span>

          {/* Botão de Ver / Abrir e Fechar */}
          <button
            type="button"
            onClick={() => setIsPreviewOpen((prev) => !prev)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer shadow-2xs border ${
              isPreviewOpen
                ? "bg-zinc-100 text-zinc-700 hover:bg-zinc-200 border-zinc-300"
                : "bg-blue-50 text-[#0b439c] hover:bg-blue-100 border-blue-200/80"
            }`}
            title={isPreviewOpen ? "Fechar pré-visualização da folha A4" : "Abrir pré-visualização da folha A4"}
          >
            {isPreviewOpen ? (
              <>
                <EyeOff className="w-3.5 h-3.5 text-zinc-600" />
                <span>Fechar</span>
                <ChevronUp className="w-3.5 h-3.5 text-zinc-400" />
              </>
            ) : (
              <>
                <Eye className="w-3.5 h-3.5 text-[#0b439c]" />
                <span>Ver / Abrir</span>
                <ChevronDown className="w-3.5 h-3.5 text-[#0b439c]" />
              </>
            )}
          </button>
        </div>

        <AnimatePresence mode="wait">
          {isPreviewOpen ? (
            <motion.div
              key="preview-open"
              initial={{ opacity: 0, y: 8, scale: 0.99 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.99 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            >
              <SulfiteDocumentSheet
                titulo={docTitulo}
                tamanhoTitulo={docTamanhoTitulo}
                estiloTitulo={docEstiloTitulo}
                alinhamentoTitulo={docAlinhamentoTitulo}
                conteudo={docConteudo}
                tamanhoConteudo={docTamanhoConteudo}
                alinhamentoConteudo={docAlinhamentoConteudo}
                estiloConteudo={docEstiloConteudo}
                incluirAssinaturaProgramaCerto={incluirAssinaturaProgramaCerto}
                incluirAssinaturaCordenacao={incluirAssinaturaCordenacao}
                incluirCampoAssinaturaAluno={incluirCampoAssinaturaAluno}
              />
            </motion.div>
          ) : (
            <motion.div
              key="preview-closed"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={() => setIsPreviewOpen(true)}
              className="p-3.5 bg-zinc-50 hover:bg-blue-50/50 border border-dashed border-zinc-300 hover:border-blue-300 rounded-2xl flex items-center justify-between text-xs text-zinc-500 hover:text-zinc-700 transition-all cursor-pointer select-none"
            >
              <span className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-zinc-400" />
                <span>A folha A4 está recolhida. Clique em <strong>Ver / Abrir</strong> para visualizar a folha formatada.</span>
              </span>
              <span className="font-bold text-[#0b439c] text-xs shrink-0 flex items-center gap-1">
                Abrir Folha <ChevronRight className="w-3.5 h-3.5" />
              </span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

const STORAGE_KEY_DOCS = "pc_gestao_documentos_v1";
const STORAGE_KEY_FOLDERS = "pc_gestao_doc_folders_v1";

interface DocumentosManagerProps {
  allUsers?: any[];
  currentAdminName?: string;
  currentUserId?: string;
  currentUserMatricula?: string;
  routeEditingDocId?: string | null;
  onEditorModeChange?: (isEditing: boolean, docId?: string | null) => void;
}

export function DocumentosManager({
  allUsers = [],
  currentAdminName = "Administrador",
  currentUserId,
  currentUserMatricula,
  routeEditingDocId,
  onEditorModeChange,
}: DocumentosManagerProps) {
  const effectiveMatricula = currentUserMatricula || currentUserId || "";

  // Pastas e Documentos
  const [folders, setFolders] = useState<DocFolder[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_FOLDERS);
      if (saved) return JSON.parse(saved);
    } catch {}
    return [];
  });

  const [documents, setDocuments] = useState<DocumentItem[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_DOCS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.map((d: any) => {
            const nome = d.nome_documento || d.titulo || "Novo Documento";
            const html = sanitizeDocumentHtml(d.conteudo_html ?? d.conteudo ?? "<p><br></p>");
            return {
              ...d,
              id: String(d.id),
              pasta_id: cleanDbPastaId(d.pasta_id),
              nome_documento: nome,
              titulo: nome,
              conteudo_html: html,
              conteudo: html,
            };
          });
        }
      }
    } catch {}
    return [];
  });

  // Estados de carregamento e sincronização com Supabase
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState<string | null>(null);

  // Função para rolar até o topo da tela
  const scrollToTop = () => {
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, left: 0, behavior: "smooth" });
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
      const mainScroll = document.getElementById("main-scroll-container");
      if (mainScroll) {
        mainScroll.scrollTo({ top: 0, left: 0, behavior: "smooth" });
        mainScroll.scrollTop = 0;
      }
      const mainEl = document.querySelector("main");
      if (mainEl) {
        mainEl.scrollTo({ top: 0, left: 0, behavior: "smooth" });
        mainEl.scrollTop = 0;
      }
      const rootEl = document.getElementById("root");
      if (rootEl) {
        rootEl.scrollTop = 0;
      }
    }
  };

  // Carregar dados reais do Supabase (schema geral: pastas e documentos)
  const fetchSupabaseData = useCallback(async () => {
    if (!supabaseGeral || !isSupabaseConfigured) return;

    try {
      setIsLoading(true);

      // 1. Buscar Pastas da tabela geral.pastas
      const { data: dbFolders, error: foldersErr } = await supabaseGeral
        .from("pastas")
        .select("*")
        .order("criado_em", { ascending: false });

      if (foldersErr) {
        console.warn("Aviso ao carregar pastas do Supabase:", foldersErr.message || foldersErr);
      } else if (dbFolders && Array.isArray(dbFolders)) {
        const mappedFolders: DocFolder[] = dbFolders.map((f: any) => ({
          id: String(f.id),
          matricula_usuario: f.matricula_usuario ? String(f.matricula_usuario) : undefined,
          nome: f.nome || f.nome_pasta || "Nova Pasta",
          nome_pasta: f.nome_pasta || f.nome || "Nova Pasta",
          criado_em: f.criado_em || new Date().toISOString(),
        }));
        setFolders(mappedFolders);
        try {
          localStorage.setItem(STORAGE_KEY_FOLDERS, JSON.stringify(mappedFolders));
        } catch {}
      }

      // 2. Buscar Documentos da tabela geral.documentos
      const { data: dbDocs, error: docsErr } = await supabaseGeral
        .from("documentos")
        .select("*")
        .order("criado_em", { ascending: false });

      if (docsErr) {
        console.warn("Aviso ao carregar documentos do Supabase:", docsErr.message || docsErr);
      } else if (dbDocs && Array.isArray(dbDocs)) {
        const mappedDocs: DocumentItem[] = dbDocs.map((d: any) => {
          const nome = d.nome_documento || d.titulo || "Novo Documento";
          const html = sanitizeDocumentHtml(d.conteudo_html ?? d.conteudo ?? "<p><br></p>");
          return {
            id: String(d.id),
            matricula_usuario: d.matricula_usuario ? String(d.matricula_usuario) : undefined,
            pasta_id: cleanDbPastaId(d.pasta_id),
            nome_documento: nome,
            titulo: nome,
            conteudo_html: html,
            conteudo: html,
            tamanho_titulo: d.tamanho_titulo || 20,
            estilo_titulo: d.estilo_titulo === "normal" ? "normal" : "negrito",
            alinhamento_titulo: d.alinhamento_titulo || "center",
            tamanho_conteudo: d.tamanho_conteudo || 15,
            alinhamento_conteudo: d.alinhamento_conteudo || "justify",
            estilo_conteudo: d.estilo_conteudo || "",
            incluir_assinatura_programa_certo: d.incluir_assinatura_programa_certo !== undefined ? !!d.incluir_assinatura_programa_certo : true,
            incluir_assinatura_cordenacao: d.incluir_assinatura_cordenacao !== undefined ? !!d.incluir_assinatura_cordenacao : true,
            incluir_campo_assinatura_aluno: d.incluir_campo_assinatura_aluno !== undefined
              ? !!d.incluir_campo_assinatura_aluno
              : !!d.incluir_assinatura_aluno,
            incluir_assinatura_aluno: d.incluir_assinatura_aluno !== undefined
              ? !!d.incluir_assinatura_aluno
              : !!d.incluir_campo_assinatura_aluno,
            paginas_assinatura_programa_certo: d.paginas_assinatura_programa_certo || "ultima",
            paginas_assinatura_cordenacao: d.paginas_assinatura_cordenacao || "ultima",
            paginas_assinatura_aluno: d.paginas_assinatura_aluno || "ultima",
            status: d.status || "emitido",
            criado_em: d.criado_em || new Date().toISOString(),
            atualizado_em: d.atualizado_em || new Date().toISOString(),
          };
        });
        setDocuments(mappedDocs);
        try {
          localStorage.setItem(STORAGE_KEY_DOCS, JSON.stringify(mappedDocs));
        } catch {}
      }
    } catch (err) {
      console.warn("Exceção ao buscar documentos no Supabase:", err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Executar busca ao montar o componente
  useEffect(() => {
    fetchSupabaseData();
  }, [fetchSupabaseData]);

  // Modo de exibição: "list" | "create_doc" | "create_folder" | "view_doc" | "google_docs_editor"
  const [viewMode, setViewMode] = useState<"list" | "create_doc" | "create_folder" | "view_doc" | "google_docs_editor">(() => {
    if (typeof window !== "undefined") {
      const pathname = window.location.pathname.replace(/^\/+|\/+$/g, "").trim().toLowerCase();
      const parts = pathname.split("/").filter(Boolean);
      if (parts[0] === "documentos" && (parts[1]?.startsWith("editar-documento-") || parts[1]?.startsWith("editar-o-documento-") || (parts[1] === "editar" && parts[2] === "editar-documento"))) {
        return "google_docs_editor";
      }
    }
    return "list";
  });
  
  // Pasta em que o usuário está navegando (null = fora das pastas / visão principal)
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  // Formulário: Novo / Editar Documento
  const [docTitulo, setDocTitulo] = useState("");
  const [docTamanhoTitulo, setDocTamanhoTitulo] = useState<number>(18);
  const [docEstiloTitulo, setDocEstiloTitulo] = useState<"negrito" | "normal">("negrito");
  const [docAlinhamentoTitulo, setDocAlinhamentoTitulo] = useState<"center" | "left" | "right">("center");

  const [docPastaId, setDocPastaId] = useState<string | null>(null);
  const [folderInputText, setFolderInputText] = useState("");
  const [isFolderDropdownOpen, setIsFolderDropdownOpen] = useState(false);

  const [docConteudo, setDocConteudo] = useState("");
  const [docTamanhoConteudo, setDocTamanhoConteudo] = useState<number>(16);
  const [docAlinhamentoConteudo, setDocAlinhamentoConteudo] = useState<"justify" | "left" | "center" | "right">("justify");
  const [docEstiloConteudo, setDocEstiloConteudo] = useState<string>("");

  // Aba ativa na tela view_doc: "sheet" (Folha Sulfite oficial) ou "edit" (Formulário de Edição)
  const [viewDocTab, setViewDocTab] = useState<"sheet" | "edit">("sheet");

  const textareaCreateRef = useRef<HTMLTextAreaElement>(null);
  const textareaViewRef = useRef<HTMLTextAreaElement>(null);

  // Manipulação de Negrito (B):
  // Se nada estiver selecionado, "coisa tudo" (alterna entre todo o texto em negrito e normal).
  // Se tiver selecionado uma palavra ou texto, aplica ou remove a seleção.
  const handleToggleBoldContent = (ref: React.RefObject<HTMLTextAreaElement | null>) => {
    const textarea = ref.current;
    let selectedText = "";
    if (textarea) {
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      if (typeof start === "number" && typeof end === "number" && end > start) {
        selectedText = textarea.value.substring(start, end).trim();
      }
    }

    // 1. Se não tiver nada selecionado: coisa tudo!
    if (!selectedText) {
      if (docEstiloConteudo.trim().toLowerCase() === "tudo") {
        setDocEstiloConteudo("");
        setSyncFeedback("Negrito total desativado.");
      } else {
        setDocEstiloConteudo("tudo");
        setSyncFeedback("Todo o texto configurado em negrito.");
      }
      setTimeout(() => setSyncFeedback(null), 2500);
      return;
    }

    // 2. Se selecionou um trecho ou palavra
    if (docEstiloConteudo.trim().toLowerCase() === "tudo") {
      setDocEstiloConteudo(selectedText);
      setSyncFeedback(`Negrito aplicado em "${selectedText}".`);
      setTimeout(() => setSyncFeedback(null), 2500);
      return;
    }

    const currentWords = docEstiloConteudo
      ? docEstiloConteudo.split(",").map((w) => w.trim()).filter(Boolean)
      : [];

    const existingIndex = currentWords.findIndex(
      (w) => w.toLowerCase() === selectedText.toLowerCase()
    );

    let nextWords: string[];
    if (existingIndex >= 0) {
      nextWords = currentWords.filter((_, idx) => idx !== existingIndex);
      setSyncFeedback(`Negrito removido de "${selectedText}".`);
    } else {
      nextWords = [...currentWords, selectedText];
      setSyncFeedback(`Negrito aplicado em "${selectedText}".`);
    }
    setDocEstiloConteudo(nextWords.join(", "));
    setTimeout(() => setSyncFeedback(null), 2500);
  };

  const [incluirAssinaturaProgramaCerto, setIncluirAssinaturaProgramaCerto] = useState(true);
  const [incluirAssinaturaCordenacao, setIncluirAssinaturaCordenacao] = useState(true);
  const [incluirCampoAssinaturaAluno, setIncluirCampoAssinaturaAluno] = useState(false);
  const [editingDocId, setEditingDocId] = useState<string | null>(() => {
    if (routeEditingDocId) return routeEditingDocId;
    if (typeof window !== "undefined") {
      const pathname = window.location.pathname.replace(/^\/+|\/+$/g, "").trim().toLowerCase();
      const parts = pathname.split("/").filter(Boolean);
      if (parts[0] === "documentos" && parts[1]?.startsWith("editar-documento-")) {
        return parts[1].replace(/^editar-documento-/, "") || null;
      }
      if (parts[0] === "documentos" && parts[1]?.startsWith("editar-o-documento-")) {
        return parts[1].replace(/^editar-o-documento-/, "") || null;
      }
      if (parts.length >= 4 && parts[0] === "documentos" && parts[1] === "editar" && parts[2] === "editar-documento") {
        return parts[3] || null;
      }
      if (parts.length >= 3 && parts[0] === "documentos" && parts[1] === "editar") {
        return parts[2] || null;
      }
    }
    return null;
  });

  // Sincroniza se o routeEditingDocId mudar externamente
  useEffect(() => {
    if (routeEditingDocId) {
      setEditingDocId(routeEditingDocId);
      setViewMode("google_docs_editor");
      onEditorModeChange?.(true, routeEditingDocId);
    }
  }, [routeEditingDocId, onEditorModeChange]);

  useEffect(() => {
    if (viewMode === "google_docs_editor") {
      onEditorModeChange?.(true, editingDocId);
    } else {
      onEditorModeChange?.(false, null);
    }
  }, [viewMode, editingDocId, onEditorModeChange]);

  // Carregar documento diretamente do Supabase se acessado via link direto
  useEffect(() => {
    if (!editingDocId || !supabaseGeral || !isSupabaseConfigured) return;
    const exists = documents.some((d) => String(d.id) === String(editingDocId));
    if (exists) return;

    let isMounted = true;
    (async () => {
      try {
        setIsLoading(true);
        const isNum = !isNaN(Number(editingDocId)) && Number(editingDocId) > 0;
        let query = supabaseGeral.from("documentos").select("*");
        if (isNum) {
          query = query.eq("id", Number(editingDocId));
        } else {
          query = query.eq("id", editingDocId);
        }
        const { data, error } = await query.maybeSingle();
        if (isMounted && !error && data) {
          const nome = data.nome_documento || data.titulo || "Novo Documento";
          const html = sanitizeDocumentHtml(data.conteudo_html ?? data.conteudo ?? "<p><br></p>");
          const mappedDoc: DocumentItem = {
            id: String(data.id),
            matricula_usuario: data.matricula_usuario ? String(data.matricula_usuario) : undefined,
            pasta_id: cleanDbPastaId(data.pasta_id),
            nome_documento: nome,
            titulo: nome,
            conteudo_html: html,
            conteudo: html,
            tamanho_titulo: data.tamanho_titulo || 20,
            estilo_titulo: data.estilo_titulo === "normal" ? "normal" : "negrito",
            alinhamento_titulo: data.alinhamento_titulo || "center",
            tamanho_conteudo: data.tamanho_conteudo || 15,
            alinhamento_conteudo: data.alinhamento_conteudo || "justify",
            estilo_conteudo: data.estilo_conteudo || "",
            incluir_assinatura_programa_certo: data.incluir_assinatura_programa_certo !== undefined ? !!data.incluir_assinatura_programa_certo : true,
            incluir_assinatura_cordenacao: data.incluir_assinatura_cordenacao !== undefined ? !!data.incluir_assinatura_cordenacao : true,
            incluir_campo_assinatura_aluno: data.incluir_campo_assinatura_aluno !== undefined
              ? !!data.incluir_campo_assinatura_aluno
              : !!data.incluir_assinatura_aluno,
            incluir_assinatura_aluno: data.incluir_assinatura_aluno !== undefined
              ? !!data.incluir_assinatura_aluno
              : !!data.incluir_campo_assinatura_aluno,
            paginas_assinatura_programa_certo: data.paginas_assinatura_programa_certo || "ultima",
            paginas_assinatura_cordenacao: data.paginas_assinatura_cordenacao || "ultima",
            paginas_assinatura_aluno: data.paginas_assinatura_aluno || "ultima",
            status: data.status || "emitido",
            criado_em: data.criado_em || new Date().toISOString(),
            atualizado_em: data.atualizado_em || new Date().toISOString(),
          };
          setDocuments((prev) => [mappedDoc, ...prev.filter((d) => String(d.id) !== String(mappedDoc.id))]);
        }
      } catch (err) {
        console.error("Erro ao carregar documento específico:", err);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    })();

    return () => {
      isMounted = false;
    };
  }, [editingDocId, documents]);

  // Formulário: Nova Pasta
  const [newFolderName, setNewFolderName] = useState("");

  // Seleções de checkbox
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);

  // Modais de ação rápida sobre os selecionados
  const [showMoveModal, setShowMoveModal] = useState(false);
  const [targetMoveFolder, setTargetMoveFolder] = useState<string | null>(null);

  // Modal para renomear documento diretamente
  const [renameModalDoc, setRenameModalDoc] = useState<DocumentItem | null>(null);
  const [renameNewTitle, setRenameNewTitle] = useState("");
  const [isRenaming, setIsRenaming] = useState(false);

  // Modal de confirmação de exclusão
  const [deleteConfirmation, setDeleteConfirmation] = useState<{
    isOpen: boolean;
    type: "document" | "multiple" | "folder";
    targetId?: string;
    title?: string;
  }>({ isOpen: false, type: "document" });

  // Pasta selecionada atualmente
  const currentFolder = useMemo(() => {
    return folders.find((f) => isSameFolder(f.id, currentFolderId)) || null;
  }, [folders, currentFolderId]);

  // Documentos a exibir:
  // Se está dentro de uma pasta (currentFolderId !== null): mostra apenas os documentos daquela pasta
  // Se está fora de pasta (currentFolderId === null): mostra SOMENTE os documentos que estão FORA de pasta (pasta_id === null)
  const displayedDocs = useMemo(() => {
    return documents.filter((doc) => {
      if (currentFolderId === null) {
        if (!searchQuery.trim() && !isDocumentOutsideFolder(doc.pasta_id)) return false;
      } else {
        if (!isSameFolder(doc.pasta_id, currentFolderId)) return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchId = String(doc.id || "").toLowerCase().includes(q);
        const matchMat = String(doc.matricula_usuario || "").toLowerCase().includes(q);
        const matchTitle = (doc.nome_documento || doc.titulo || "").toLowerCase().includes(q);
        const matchContent = stripHtmlToPlainText(doc.conteudo_html || doc.conteudo || "").toLowerCase().includes(q);
        if (!matchId && !matchMat && !matchTitle && !matchContent) return false;
      }
      return true;
    });
  }, [documents, currentFolderId, searchQuery]);

  // Pastas filtradas pela busca geral
  const filteredFolders = useMemo(() => {
    if (currentFolderId !== null) return [];
    if (!searchQuery.trim()) return folders;
    const q = searchQuery.toLowerCase().trim();
    return folders.filter((f) => (f.nome || "").toLowerCase().includes(q));
  }, [folders, currentFolderId, searchQuery]);

  // Pastas sugeridas no input de pasta digitável
  const matchedFoldersForInput = useMemo(() => {
    const q = folderInputText.trim().toLowerCase();
    if (!q) return folders;
    return folders.filter((f) => f.nome.toLowerCase().includes(q));
  }, [folders, folderInputText]);

  // Verifica se o texto digitado coincide exatamente com alguma pasta existente
  const hasExactFolderMatch = useMemo(() => {
    const q = folderInputText.trim().toLowerCase();
    if (!q) return false;
    return folders.some((f) => f.nome.toLowerCase() === q);
  }, [folders, folderInputText]);

  const getFolderCount = (fId: string) => {
    return documents.filter((d) => isSameFolder(d.pasta_id, fId)).length;
  };

  // Abrir tela de criação de documento diretamente no editor HTML e registrar na nova tabela geral.documentos
  const handleOpenCreateDoc = async () => {
    setIsLoading(true);
    const now = new Date().toISOString();
    const safePastaId = cleanDbPastaId(currentFolderId);

    const initialPayload: any = {
      matricula_usuario: effectiveMatricula || null,
      pasta_id: safePastaId,
      nome_documento: "Novo Documento",
      conteudo_html: "<p><br></p>",
      incluir_assinatura_programa_certo: true,
      incluir_assinatura_cordenacao: true,
      incluir_assinatura_aluno: false,
      paginas_assinatura_programa_certo: "ultima",
      paginas_assinatura_cordenacao: "ultima",
      paginas_assinatura_aluno: "ultima",
      status: "emitido",
      criado_em: now,
      atualizado_em: now,
    };

    let realDocId = `doc_${Date.now()}`;

    if (supabaseGeral && isSupabaseConfigured) {
      try {
        const { data: inserted, error: insertErr } = await supabaseGeral
          .from("documentos")
          .insert(initialPayload)
          .select()
          .single();

        if (!insertErr && inserted?.id) {
          realDocId = String(inserted.id);
        } else if (insertErr) {
          console.error("Erro ao criar documento no Supabase:", insertErr);
        }
      } catch (e) {
        console.error("Exceção ao inserir documento no Supabase:", e);
      }
    }

    const newDoc: DocumentItem = {
      id: realDocId,
      matricula_usuario: effectiveMatricula || undefined,
      pasta_id: safePastaId,
      nome_documento: "Novo Documento",
      titulo: "Novo Documento",
      conteudo_html: "<p><br></p>",
      conteudo: "<p><br></p>",
      tamanho_titulo: 20,
      estilo_titulo: "negrito",
      alinhamento_titulo: "center",
      tamanho_conteudo: 15,
      alinhamento_conteudo: "justify",
      estilo_conteudo: "",
      incluir_assinatura_programa_certo: true,
      incluir_assinatura_cordenacao: true,
      incluir_campo_assinatura_aluno: false,
      incluir_assinatura_aluno: false,
      paginas_assinatura_programa_certo: "ultima",
      paginas_assinatura_cordenacao: "ultima",
      paginas_assinatura_aluno: "ultima",
      status: "emitido",
      criado_em: now,
      atualizado_em: now,
    };

    setDocuments((prev) => {
      const next = [newDoc, ...prev.filter((d) => String(d.id) !== String(realDocId))];
      try {
        localStorage.setItem(STORAGE_KEY_DOCS, JSON.stringify(next));
      } catch {}
      return next;
    });

    setEditingDocId(realDocId);
    setViewMode("google_docs_editor");
    onEditorModeChange?.(true, realDocId);

    const editUrl = `/documentos/editar/editar-documento/${realDocId}`;
    try {
      if (typeof window !== "undefined") {
        window.history.pushState(null, "", editUrl);
      }
    } catch {}
    scrollToTop();
    setIsLoading(false);
  };

  // Abrir tela de criação de pasta
  const handleOpenCreateFolder = () => {
    setNewFolderName("");
    setViewMode("create_folder");
    scrollToTop();
  };

  // Criar pasta direto a partir do texto digitado no campo de pasta
  const handleCreateFolderFromInput = async () => {
    const nomeLimpo = folderInputText.trim();
    if (!nomeLimpo) return;

    setIsSaving(true);
    const now = new Date().toISOString();
    let newFolderId = String(Date.now());

    try {
      if (supabaseGeral && isSupabaseConfigured) {
        const folderPayload: any = {
          id: newFolderId,
          nome: nomeLimpo,
          matricula_usuario: effectiveMatricula || null,
          criado_em: now,
        };

        const { data: inserted, error: folderErr } = await supabaseGeral
          .from("pastas")
          .insert(folderPayload)
          .select()
          .single();

        if (!folderErr && inserted?.id) {
          newFolderId = String(inserted.id);
        } else if (folderErr) {
          console.error("Erro ao criar pasta no Supabase:", folderErr);
        }
      }

      const newFolder: DocFolder = {
        id: newFolderId,
        matricula_usuario: effectiveMatricula || undefined,
        nome: nomeLimpo,
        criado_em: now,
      };

      const updated = [newFolder, ...folders];
      setFolders(updated);
      try {
        localStorage.setItem(STORAGE_KEY_FOLDERS, JSON.stringify(updated));
      } catch {}

      setDocPastaId(newFolderId);
      setFolderInputText(nomeLimpo);
      setIsFolderDropdownOpen(false);
      setSyncFeedback(`Pasta "${nomeLimpo}" criada com sucesso!`);
      setTimeout(() => setSyncFeedback(null), 3000);
    } catch (err) {
      console.error("Erro ao criar pasta rápida:", err);
    } finally {
      setIsSaving(false);
    }
  };

  // Criar pasta diretamente a partir do seletor de pasta dentro do editor Google Docs
  const handleCreateFolderInline = async (folderName: string): Promise<DocFolder | null> => {
    const nomeLimpo = folderName.trim();
    if (!nomeLimpo) return null;

    const now = new Date().toISOString();
    let newFolderId = String(Date.now());

    try {
      if (supabaseGeral && isSupabaseConfigured) {
        const folderPayload: any = {
          id: newFolderId,
          nome: nomeLimpo,
          matricula_usuario: effectiveMatricula || null,
          criado_em: now,
        };

        const { data: inserted, error: folderErr } = await supabaseGeral
          .from("pastas")
          .insert(folderPayload)
          .select()
          .single();

        if (!folderErr && inserted?.id) {
          newFolderId = String(inserted.id);
        } else if (folderErr) {
          console.error("Erro ao criar pasta no Supabase:", folderErr);
        }
      }

      const newFolder: DocFolder = {
        id: newFolderId,
        matricula_usuario: effectiveMatricula || undefined,
        nome: nomeLimpo,
        nome_pasta: nomeLimpo,
        criado_em: now,
      };

      setFolders((prev) => {
        const updated = [newFolder, ...prev];
        try {
          localStorage.setItem(STORAGE_KEY_FOLDERS, JSON.stringify(updated));
        } catch {}
        return updated;
      });

      return newFolder;
    } catch (err) {
      console.error("Erro ao criar pasta inline:", err);
      return null;
    }
  };

  // Salvar Documento no Supabase + Local (nova tabela geral.documentos)
  const handleSaveDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docTitulo.trim()) return;

    setIsSaving(true);
    const now = new Date().toISOString();

    const safePastaId = cleanDbPastaId(docPastaId);
    const cleanName = docTitulo.trim();
    const cleanHtml = sanitizeDocumentHtml(docConteudo.trim());
    let finalDocId = editingDocId;

    try {
      if (editingDocId) {
        if (supabaseGeral && isSupabaseConfigured) {
          const updatePayload: any = {
            nome_documento: cleanName,
            pasta_id: safePastaId,
            conteudo_html: cleanHtml,
            incluir_assinatura_programa_certo: incluirAssinaturaProgramaCerto,
            incluir_assinatura_cordenacao: incluirAssinaturaCordenacao,
            incluir_assinatura_aluno: incluirCampoAssinaturaAluno,
            atualizado_em: now,
          };

          const isNumericId = !isNaN(Number(editingDocId)) && Number(editingDocId) > 0;
          let updateOk = false;

          if (isNumericId) {
            const { data: updatedRows, error: updateErr } = await supabaseGeral
              .from("documentos")
              .update(updatePayload)
              .eq("id", Number(editingDocId))
              .select();

            if (!updateErr && updatedRows && updatedRows.length > 0) {
              updateOk = true;
            }
          }

          if (!updateOk) {
            if (effectiveMatricula) updatePayload.matricula_usuario = effectiveMatricula;
            updatePayload.status = "emitido";
            const { data: inserted, error: insertErr } = await supabaseGeral
              .from("documentos")
              .insert(updatePayload)
              .select()
              .single();

            if (inserted?.id) {
              finalDocId = String(inserted.id);
            } else if (insertErr) {
              console.error("Erro ao sincronizar documento com o banco:", insertErr);
            }
          }
        }

        const updated = documents.map((d) =>
          d.id === editingDocId
            ? {
                ...d,
                id: finalDocId || d.id,
                nome_documento: cleanName,
                titulo: cleanName,
                tamanho_titulo: docTamanhoTitulo,
                estilo_titulo: docEstiloTitulo,
                alinhamento_titulo: docAlinhamentoTitulo,
                pasta_id: safePastaId,
                conteudo_html: cleanHtml,
                conteudo: cleanHtml,
                tamanho_conteudo: docTamanhoConteudo,
                alinhamento_conteudo: docAlinhamentoConteudo,
                estilo_conteudo: docEstiloConteudo.trim(),
                incluir_assinatura_programa_certo: incluirAssinaturaProgramaCerto,
                incluir_assinatura_cordenacao: incluirAssinaturaCordenacao,
                incluir_campo_assinatura_aluno: incluirCampoAssinaturaAluno,
                incluir_assinatura_aluno: incluirCampoAssinaturaAluno,
                atualizado_em: now,
              }
            : d
        );
        setDocuments(updated);
        try {
          localStorage.setItem(STORAGE_KEY_DOCS, JSON.stringify(updated));
        } catch {}
      } else {
        let newDocId = `doc_${Date.now()}`;

        if (supabaseGeral && isSupabaseConfigured) {
          const payloadDoc: any = {
            matricula_usuario: effectiveMatricula || null,
            pasta_id: safePastaId,
            nome_documento: cleanName,
            conteudo_html: cleanHtml,
            incluir_assinatura_programa_certo: incluirAssinaturaProgramaCerto,
            incluir_assinatura_cordenacao: incluirAssinaturaCordenacao,
            incluir_assinatura_aluno: incluirCampoAssinaturaAluno,
            paginas_assinatura_programa_certo: "ultima",
            paginas_assinatura_cordenacao: "ultima",
            paginas_assinatura_aluno: "ultima",
            status: "emitido",
            criado_em: now,
            atualizado_em: now,
          };

          const { data: inserted, error: insertErr } = await supabaseGeral
            .from("documentos")
            .insert(payloadDoc)
            .select()
            .single();

          if (inserted?.id) {
            newDocId = String(inserted.id);
          } else if (insertErr) {
            console.error("Erro ao inserir documento no Supabase:", insertErr);
          }
        }

        const newDoc: DocumentItem = {
          id: newDocId,
          matricula_usuario: effectiveMatricula || undefined,
          pasta_id: safePastaId,
          nome_documento: cleanName,
          titulo: cleanName,
          conteudo_html: cleanHtml,
          conteudo: cleanHtml,
          tamanho_titulo: docTamanhoTitulo,
          estilo_titulo: docEstiloTitulo,
          alinhamento_titulo: docAlinhamentoTitulo,
          tamanho_conteudo: docTamanhoConteudo,
          alinhamento_conteudo: docAlinhamentoConteudo,
          estilo_conteudo: docEstiloConteudo.trim(),
          incluir_assinatura_programa_certo: incluirAssinaturaProgramaCerto,
          incluir_assinatura_cordenacao: incluirAssinaturaCordenacao,
          incluir_campo_assinatura_aluno: incluirCampoAssinaturaAluno,
          incluir_assinatura_aluno: incluirCampoAssinaturaAluno,
          status: "emitido",
          criado_em: now,
          atualizado_em: now,
        };

        const updated = [newDoc, ...documents];
        setDocuments(updated);
        try {
          localStorage.setItem(STORAGE_KEY_DOCS, JSON.stringify(updated));
        } catch {}
      }

      setViewMode("list");
      scrollToTop();
      setSyncFeedback("Documento salvo e armazenado no Supabase!");
      setTimeout(() => setSyncFeedback(null), 3000);
    } catch (err) {
      console.error("Erro ao salvar documento:", err);
    } finally {
      setIsSaving(false);
    }
  };

  // Salvar Pasta no Supabase + Local
  const handleSaveFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;

    setIsSaving(true);
    const now = new Date().toISOString();
    let newFolderId = String(Date.now());

    try {
      if (supabaseGeral && isSupabaseConfigured) {
        const folderPayload: any = {
          id: newFolderId,
          nome: newFolderName.trim(),
          matricula_usuario: effectiveMatricula || null,
          criado_em: now,
        };

        const { data: inserted, error: folderErr } = await supabaseGeral
          .from("pastas")
          .insert(folderPayload)
          .select()
          .single();

        if (!folderErr && inserted?.id) {
          newFolderId = String(inserted.id);
        } else if (folderErr) {
          console.error("Erro ao salvar pasta no Supabase:", folderErr);
        }
      }

      const newFolder: DocFolder = {
        id: newFolderId,
        matricula_usuario: effectiveMatricula || undefined,
        nome: newFolderName.trim(),
        criado_em: now,
      };

      const updated = [newFolder, ...folders];
      setFolders(updated);
      try {
        localStorage.setItem(STORAGE_KEY_FOLDERS, JSON.stringify(updated));
      } catch {}

      setNewFolderName("");
      setViewMode("list");
      scrollToTop();
      setSyncFeedback("Pasta criada no Supabase!");
      setTimeout(() => setSyncFeedback(null), 3000);
    } catch (err) {
      console.error("Erro ao salvar pasta:", err);
    } finally {
      setIsSaving(false);
    }
  };

  // Abrir documento para visualizar na tela
  const handleOpenDocView = (doc: DocumentItem) => {
    const docName = doc.nome_documento || doc.titulo || "Novo Documento";
    const docHtml = doc.conteudo_html ?? doc.conteudo ?? "<p><br></p>";

    setEditingDocId(doc.id);
    setDocTitulo(docName);
    setDocPastaId(doc.pasta_id);

    const docFolder = folders.find((f) => isSameFolder(f.id, doc.pasta_id));
    setFolderInputText(docFolder ? docFolder.nome : "");
    setIsFolderDropdownOpen(false);

    setDocConteudo(docHtml);
    setDocTamanhoTitulo(parseFontSize(doc.tamanho_titulo, 20));
    setDocEstiloTitulo(doc.estilo_titulo === "normal" ? "normal" : "negrito");
    setDocAlinhamentoTitulo(doc.alinhamento_titulo || "center");
    setDocTamanhoConteudo(parseFontSize(doc.tamanho_conteudo, 15));
    setDocAlinhamentoConteudo(doc.alinhamento_conteudo || "justify");
    setDocEstiloConteudo(doc.estilo_conteudo || "");
    setIncluirAssinaturaProgramaCerto(!!doc.incluir_assinatura_programa_certo);
    setIncluirAssinaturaCordenacao(!!doc.incluir_assinatura_cordenacao);
    setIncluirCampoAssinaturaAluno(!!(doc.incluir_campo_assinatura_aluno || doc.incluir_assinatura_aluno));
    setViewDocTab("sheet");
    setViewMode("view_doc");
    scrollToTop();
  };

  // Salvar documento vindo do GoogleDocsDocumentEditor na nova tabela geral.documentos
  const handleSaveGoogleDocsDoc = async (updatedDoc: DocumentItem, silent: boolean = false) => {
    if (!silent) setIsSaving(true);
    const now = new Date().toISOString();
    const safePastaId = cleanDbPastaId(updatedDoc.pasta_id);
    const cleanName = (updatedDoc.nome_documento || updatedDoc.titulo || "Novo Documento").trim() || "Novo Documento";
    const cleanHtml = sanitizeDocumentHtml(updatedDoc.conteudo_html ?? updatedDoc.conteudo ?? "<p><br></p>");
    const alunoSign =
      updatedDoc.incluir_assinatura_aluno !== undefined
        ? updatedDoc.incluir_assinatura_aluno
        : updatedDoc.incluir_campo_assinatura_aluno;
    let finalDocId = updatedDoc.id;

    try {
      if (supabaseGeral && isSupabaseConfigured) {
        const payload: any = {
          pasta_id: safePastaId,
          nome_documento: cleanName,
          conteudo_html: cleanHtml,
          incluir_assinatura_programa_certo: updatedDoc.incluir_assinatura_programa_certo,
          incluir_assinatura_cordenacao: updatedDoc.incluir_assinatura_cordenacao,
          incluir_assinatura_aluno: alunoSign,
          paginas_assinatura_programa_certo: updatedDoc.paginas_assinatura_programa_certo || "ultima",
          paginas_assinatura_cordenacao: updatedDoc.paginas_assinatura_cordenacao || "ultima",
          paginas_assinatura_aluno: updatedDoc.paginas_assinatura_aluno || "ultima",
          atualizado_em: now,
        };

        const isNumericId = !isNaN(Number(updatedDoc.id)) && Number(updatedDoc.id) > 0;
        let updateOk = false;

        if (isNumericId) {
          const { data: updatedRows, error: updateErr } = await supabaseGeral
            .from("documentos")
            .update(payload)
            .eq("id", Number(updatedDoc.id))
            .select();

          if (!updateErr && updatedRows && updatedRows.length > 0) {
            updateOk = true;
          } else if (updateErr) {
            console.warn("Aviso ao atualizar documento numérico no banco:", updateErr);
          }
        }

        if (!updateOk) {
          payload.matricula_usuario = updatedDoc.matricula_usuario || effectiveMatricula || null;
          payload.status = updatedDoc.status || "emitido";
          const { data: inserted, error: insertErr } = await supabaseGeral
            .from("documentos")
            .insert(payload)
            .select()
            .single();

          if (inserted?.id) {
            finalDocId = String(inserted.id);
            setEditingDocId(finalDocId);
            onEditorModeChange?.(true, finalDocId);
            try {
              if (typeof window !== "undefined") {
                window.history.pushState(null, "", `/documentos/editar/editar-documento/${finalDocId}`);
              }
            } catch {}
          } else if (insertErr) {
            console.error("Erro ao salvar documento no banco de dados:", insertErr);
          }
        }
      }

      const savedRecord: DocumentItem = {
        ...updatedDoc,
        id: finalDocId,
        matricula_usuario: updatedDoc.matricula_usuario || effectiveMatricula || undefined,
        pasta_id: safePastaId,
        nome_documento: cleanName,
        titulo: cleanName,
        conteudo_html: cleanHtml,
        conteudo: cleanHtml,
        incluir_campo_assinatura_aluno: alunoSign,
        incluir_assinatura_aluno: alunoSign,
        atualizado_em: now,
      };

      setDocuments((prev) => {
        const exists = prev.some(
          (d) => String(d.id) === String(updatedDoc.id) || String(d.id) === String(finalDocId)
        );
        const nextDocs = exists
          ? prev.map((d) =>
              String(d.id) === String(updatedDoc.id) || String(d.id) === String(finalDocId)
                ? savedRecord
                : d
            )
          : [savedRecord, ...prev];
        try {
          localStorage.setItem(STORAGE_KEY_DOCS, JSON.stringify(nextDocs));
        } catch {}
        return nextDocs;
      });

      if (!silent) {
        setSyncFeedback("Documento salvo e sincronizado com o banco de dados!");
        setTimeout(() => setSyncFeedback(null), 3000);
      }
    } catch (err) {
      console.error("Erro ao salvar documento:", err);
    } finally {
      if (!silent) setIsSaving(false);
    }
  };

  // Abrir documento diretamente em modo de edição HTML (/documentos/editar/editar-documento/:id)
  const handleEditDoc = (doc: DocumentItem) => {
    const editUrl = `/documentos/editar/editar-documento/${doc.id}`;
    setEditingDocId(doc.id);
    setViewMode("google_docs_editor");
    onEditorModeChange?.(true, doc.id);

    try {
      if (typeof window !== "undefined") {
        window.history.pushState(null, "", editUrl);
      }
    } catch {}
  };

  // Duplicar documento selecionado
  const handleDuplicateSelected = async () => {
    if (selectedDocIds.length === 0) return;
    const toDuplicate = documents.filter((d) => selectedDocIds.includes(d.id));
    const now = new Date().toISOString();

    for (const d of toDuplicate) {
      let duplicateId = `doc_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
      const baseName = d.nome_documento || d.titulo || "Documento";
      const copyName = `${baseName} (Cópia)`;
      const copyHtml = sanitizeDocumentHtml(d.conteudo_html ?? d.conteudo ?? "<p><br></p>");
      const safePastaId = cleanDbPastaId(d.pasta_id);
      const alunoSign =
        (d as any).incluir_assinatura_aluno !== undefined
          ? (d as any).incluir_assinatura_aluno
          : d.incluir_campo_assinatura_aluno;

      if (supabaseGeral && isSupabaseConfigured) {
        const payload: any = {
          matricula_usuario: d.matricula_usuario || effectiveMatricula || null,
          pasta_id: safePastaId,
          nome_documento: copyName,
          conteudo_html: copyHtml,
          incluir_assinatura_programa_certo: d.incluir_assinatura_programa_certo,
          incluir_assinatura_cordenacao: d.incluir_assinatura_cordenacao,
          incluir_assinatura_aluno: alunoSign,
          paginas_assinatura_programa_certo: d.paginas_assinatura_programa_certo || "ultima",
          paginas_assinatura_cordenacao: d.paginas_assinatura_cordenacao || "ultima",
          paginas_assinatura_aluno: d.paginas_assinatura_aluno || "ultima",
          status: d.status || "emitido",
          criado_em: now,
          atualizado_em: now,
        };

        const { data: inserted } = await supabaseGeral
          .from("documentos")
          .insert(payload)
          .select()
          .single();

        if (inserted?.id) duplicateId = String(inserted.id);
      }

      const copyDoc: DocumentItem = {
        ...d,
        id: duplicateId,
        nome_documento: copyName,
        titulo: copyName,
        conteudo_html: copyHtml,
        conteudo: copyHtml,
        criado_em: now,
        atualizado_em: now,
      };

      setDocuments((prev) => {
        const next = [copyDoc, ...prev];
        try {
          localStorage.setItem(STORAGE_KEY_DOCS, JSON.stringify(next));
        } catch {}
        return next;
      });
    }

    setSelectedDocIds([]);
    setSyncFeedback("Documento(s) duplicado(s) com sucesso!");
    setTimeout(() => setSyncFeedback(null), 3000);
  };

  // Mover documentos selecionados
  const handleMoveSelected = async () => {
    if (selectedDocIds.length === 0) return;
    const now = new Date().toISOString();
    const safeTargetPasta = cleanDbPastaId(targetMoveFolder);
    const numericIds = selectedDocIds.map(Number).filter((n) => !isNaN(n) && n > 0);

    if (supabaseGeral && isSupabaseConfigured && numericIds.length > 0) {
      await supabaseGeral
        .from("documentos")
        .update({ pasta_id: safeTargetPasta, atualizado_em: now })
        .in("id", numericIds);
    }

    const updated = documents.map((d) => {
      if (selectedDocIds.includes(d.id)) {
        return { ...d, pasta_id: safeTargetPasta, atualizado_em: now };
      }
      return d;
    });

    setDocuments(updated);
    try {
      localStorage.setItem(STORAGE_KEY_DOCS, JSON.stringify(updated));
    } catch {}

    setSelectedDocIds([]);
    setShowMoveModal(false);
    setSyncFeedback("Documentos movidos com sucesso!");
    setTimeout(() => setSyncFeedback(null), 3000);
  };

  // Confirmar exclusão
  const confirmDelete = async () => {
    if (deleteConfirmation.type === "document" && deleteConfirmation.targetId) {
      const docId = deleteConfirmation.targetId;
      const numDocId = Number(docId);

      if (supabaseGeral && isSupabaseConfigured && !isNaN(numDocId) && numDocId > 0) {
        await supabaseGeral.from("documentos").delete().eq("id", numDocId);
      }

      const updated = documents.filter((d) => d.id !== docId);
      setDocuments(updated);
      try {
        localStorage.setItem(STORAGE_KEY_DOCS, JSON.stringify(updated));
      } catch {}

      setSelectedDocIds(selectedDocIds.filter((id) => id !== docId));
      if (editingDocId === docId) {
        setViewMode("list");
        scrollToTop();
      }
    } else if (deleteConfirmation.type === "multiple") {
      const numericIds = selectedDocIds.map(Number).filter((n) => !isNaN(n) && n > 0);
      if (supabaseGeral && isSupabaseConfigured && numericIds.length > 0) {
        await supabaseGeral.from("documentos").delete().in("id", numericIds);
      }

      const updated = documents.filter((d) => !selectedDocIds.includes(d.id));
      setDocuments(updated);
      try {
        localStorage.setItem(STORAGE_KEY_DOCS, JSON.stringify(updated));
      } catch {}

      setSelectedDocIds([]);
    } else if (deleteConfirmation.type === "folder" && deleteConfirmation.targetId) {
      const fId = deleteConfirmation.targetId;

      if (supabaseGeral && isSupabaseConfigured) {
        await supabaseGeral.from("documentos").update({ pasta_id: null }).eq("pasta_id", fId);
        await supabaseGeral.from("pastas").delete().eq("id", fId);
      }

      const updatedFolders = folders.filter((f) => f.id !== fId);
      const updatedDocs = documents.map((d) => (isSameFolder(d.pasta_id, fId) ? { ...d, pasta_id: null } : d));

      setFolders(updatedFolders);
      setDocuments(updatedDocs);
      try {
        localStorage.setItem(STORAGE_KEY_FOLDERS, JSON.stringify(updatedFolders));
        localStorage.setItem(STORAGE_KEY_DOCS, JSON.stringify(updatedDocs));
      } catch {}

      if (currentFolderId === fId) setCurrentFolderId(null);
    }

    setDeleteConfirmation({ isOpen: false, type: "document" });
    setSyncFeedback("Exclusão realizada com sucesso.");
    setTimeout(() => setSyncFeedback(null), 3000);
  };

  // Seleção de itens
  const toggleSelectAll = () => {
    if (selectedDocIds.length === displayedDocs.length && displayedDocs.length > 0) {
      setSelectedDocIds([]);
    } else {
      setSelectedDocIds(displayedDocs.map((d) => d.id));
    }
  };

  const toggleSelectDoc = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (selectedDocIds.includes(id)) {
      setSelectedDocIds(selectedDocIds.filter((dId) => dId !== id));
    } else {
      setSelectedDocIds([...selectedDocIds, id]);
    }
  };

  // Impressão oficial do documento
  const handlePrintDoc = (doc: DocumentItem) => {
    printDocumentInBrowser(doc);
  };

  // Renomear documento diretamente
  const handleOpenRenameModal = (doc: DocumentItem) => {
    setRenameModalDoc(doc);
    setRenameNewTitle(doc.nome_documento || doc.titulo || "");
  };

  const handleConfirmRenameDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameModalDoc || !renameNewTitle.trim()) return;
    setIsRenaming(true);
    const updatedTitle = renameNewTitle.trim();
    const now = new Date().toISOString();
    try {
      const numDocId = Number(renameModalDoc.id);
      if (supabaseGeral && isSupabaseConfigured && !isNaN(numDocId) && numDocId > 0) {
        const { error } = await supabaseGeral
          .from("documentos")
          .update({ nome_documento: updatedTitle, atualizado_em: now })
          .eq("id", numDocId);
        if (error) throw error;
      }

      setDocuments((prev) => {
        const next = prev.map((d) =>
          d.id === renameModalDoc.id
            ? { ...d, nome_documento: updatedTitle, titulo: updatedTitle, atualizado_em: now }
            : d
        );
        try {
          localStorage.setItem(STORAGE_KEY_DOCS, JSON.stringify(next));
        } catch {}
        return next;
      });
      setSyncFeedback(`Documento renomeado para "${updatedTitle}" com sucesso!`);
      setTimeout(() => setSyncFeedback(null), 3500);
      setRenameModalDoc(null);
    } catch (err) {
      console.error("Erro ao renomear documento:", err);
      alert("Erro ao renomear documento.");
    } finally {
      setIsRenaming(false);
    }
  };


  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="max-w-6xl mx-auto space-y-6"
    >
      {/* Toast Feedback de Sincronização */}
      <AnimatePresence>
        {syncFeedback && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="fixed top-20 right-6 z-50 bg-[#0b439c] text-white px-4 py-2.5 rounded-xl shadow-lg font-bold text-xs flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-300" />
            <span>{syncFeedback}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ========================================================================= */}
      {/* TELA A: FORMULÁRIO DE CRIAÇÃO / EDIÇÃO DE DOCUMENTO                       */}
      {/* ========================================================================= */}
      <AnimatePresence mode="wait">
      {viewMode === "create_doc" && (
        <motion.div
          key="view-create-doc"
          initial={{ opacity: 0, y: 14, scale: 0.99 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -10, scale: 0.99 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          className="bg-white rounded-3xl border border-zinc-200/80 shadow-sm overflow-hidden"
        >
          <div className="p-6 border-b border-zinc-200 flex items-center justify-between bg-zinc-50/70">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setViewMode("list");
                  scrollToTop();
                }}
                className="p-2.5 rounded-xl bg-white border border-zinc-200 hover:bg-zinc-100 text-zinc-700 font-bold text-xs transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Voltar para Documentos</span>
              </button>
              <h2 className="text-xl font-black text-zinc-900">
                Criar Documento
              </h2>
            </div>
          </div>

          <form onSubmit={handleSaveDocument} className="p-6 sm:p-8 space-y-6">
            {/* Título com Ferramentas de Tamanho, Negrito e Alinhamento */}
            <DocumentTitleEditor
              docTitulo={docTitulo}
              setDocTitulo={setDocTitulo}
              docTamanhoTitulo={docTamanhoTitulo}
              setDocTamanhoTitulo={setDocTamanhoTitulo}
              docEstiloTitulo={docEstiloTitulo}
              setDocEstiloTitulo={setDocEstiloTitulo}
              docAlinhamentoTitulo={docAlinhamentoTitulo}
              setDocAlinhamentoTitulo={setDocAlinhamentoTitulo}
            />

            {/* Pasta de Destino com Busca Digitável e Botão Criar Pasta */}
            <div className="p-4 bg-zinc-50 border border-zinc-200 rounded-2xl space-y-2.5 relative">
              <label className="font-bold text-sm text-zinc-800 flex items-center gap-2">
                <Folder className="w-4 h-4 text-blue-600" />
                <span>Pasta de Destino:</span>
              </label>

              <div className="relative">
                <input
                  type="text"
                  value={folderInputText}
                  onChange={(e) => {
                    setFolderInputText(e.target.value);
                    setIsFolderDropdownOpen(true);
                    const exact = folders.find((f) => f.nome.toLowerCase() === e.target.value.trim().toLowerCase());
                    setDocPastaId(exact ? exact.id : null);
                  }}
                  onFocus={() => setIsFolderDropdownOpen(true)}
                  placeholder="Digite o nome da pasta para buscar ou criar..."
                  className="w-full px-4 py-2.5 rounded-xl border border-zinc-300 text-zinc-900 font-medium text-sm focus:outline-none focus:border-[#0b439c] bg-white"
                />

                {docPastaId && (
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200 flex items-center gap-1">
                    <Check className="w-3 h-3 text-emerald-600" />
                    Pasta Selecionada
                  </span>
                )}
              </div>

              {/* Dropdown de sugestões e criação de pasta */}
              <AnimatePresence>
                {isFolderDropdownOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.98 }}
                    transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                    className="bg-white border border-zinc-200 rounded-xl shadow-lg overflow-hidden max-h-56 overflow-y-auto divide-y divide-zinc-100 z-20"
                  >
                    {/* Opção: Fora de Pasta */}
                    <div
                      onClick={() => {
                        setDocPastaId(null);
                        setFolderInputText("");
                        setIsFolderDropdownOpen(false);
                      }}
                      className="p-3 text-xs font-bold text-zinc-600 hover:bg-zinc-100 cursor-pointer flex items-center justify-between transition-colors"
                    >
                      <span>(Sem pasta - Deixar fora de pasta)</span>
                      {docPastaId === null && <Check className="w-4 h-4 text-[#0b439c]" />}
                    </div>

                    {/* Pastas Encontradas */}
                    {matchedFoldersForInput.map((f) => (
                      <div
                        key={f.id}
                        onClick={() => {
                          setDocPastaId(f.id);
                          setFolderInputText(f.nome);
                          setIsFolderDropdownOpen(false);
                        }}
                        className="p-3 text-xs font-bold text-zinc-800 hover:bg-blue-50 cursor-pointer flex items-center justify-between transition-colors"
                      >
                        <div className="flex items-center gap-2">
                          <Folder className="w-3.5 h-3.5 text-blue-600" />
                          <span>{f.nome}</span>
                        </div>
                        {docPastaId === f.id && <Check className="w-4 h-4 text-[#0b439c]" />}
                      </div>
                    ))}

                    {/* Se digitou algo e não existe pasta com esse nome exato: Botão Criar Pasta */}
                    {folderInputText.trim() && !hasExactFolderMatch && (
                      <div className="p-2.5 bg-blue-50/70 border-t border-blue-100">
                        <button
                          type="button"
                          onClick={handleCreateFolderFromInput}
                          className="w-full px-3.5 py-2 bg-[#0b439c] hover:bg-blue-800 text-white rounded-lg font-bold text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-xs active:scale-95"
                        >
                          <FolderPlus className="w-3.5 h-3.5" />
                          <span>Criar pasta: "{folderInputText.trim()}"</span>
                        </button>
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Configuração de Assinaturas */}
            <div className="p-5 bg-blue-50/60 border border-blue-200/80 rounded-2xl space-y-4">
              <span className="font-extrabold text-[#0b439c] text-xs uppercase tracking-wider flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" />
                Configuração de Assinaturas
              </span>

              {/* 1. incluir_assinatura_programa_certo */}
              <div className="bg-white p-3.5 rounded-xl border border-blue-100">
                <label className="flex items-center gap-2.5 cursor-pointer font-bold text-sm text-zinc-800">
                  <input
                    type="checkbox"
                    checked={incluirAssinaturaProgramaCerto}
                    onChange={(e) => setIncluirAssinaturaProgramaCerto(e.target.checked)}
                    className="w-4 h-4 rounded text-[#0b439c] focus:ring-[#0b439c] cursor-pointer"
                  />
                  <span>Inserir assinatura do Programa Certo</span>
                </label>
              </div>

              {/* 2. incluir_assinatura_cordenacao */}
              <div className="bg-white p-3.5 rounded-xl border border-blue-100">
                <label className="flex items-center gap-2.5 cursor-pointer font-bold text-sm text-zinc-800">
                  <input
                    type="checkbox"
                    checked={incluirAssinaturaCordenacao}
                    onChange={(e) => setIncluirAssinaturaCordenacao(e.target.checked)}
                    className="w-4 h-4 rounded text-[#0b439c] focus:ring-[#0b439c] cursor-pointer"
                  />
                  <span>Inserir assinatura da Coordenação</span>
                </label>
              </div>

              {/* 3. incluir_campo_assinatura_aluno */}
              <div className="bg-white p-3.5 rounded-xl border border-blue-100">
                <label className="flex items-center gap-2.5 cursor-pointer font-bold text-sm text-zinc-800">
                  <input
                    type="checkbox"
                    checked={incluirCampoAssinaturaAluno}
                    onChange={(e) => setIncluirCampoAssinaturaAluno(e.target.checked)}
                    className="w-4 h-4 rounded text-[#0b439c] focus:ring-[#0b439c] cursor-pointer"
                  />
                  <span>Adicionar campo para assinatura do aluno</span>
                </label>
              </div>
            </div>

            {/* Conteúdo com Ferramentas, Negrito B na seleção ou total, Alinhamento e Pré-visualização na Folha Sulfite */}
            <DocumentContentEditor
              docConteudo={docConteudo}
              setDocConteudo={setDocConteudo}
              docTamanhoConteudo={docTamanhoConteudo}
              setDocTamanhoConteudo={setDocTamanhoConteudo}
              docAlinhamentoConteudo={docAlinhamentoConteudo}
              setDocAlinhamentoConteudo={setDocAlinhamentoConteudo}
              docEstiloConteudo={docEstiloConteudo}
              docTitulo={docTitulo}
              docTamanhoTitulo={docTamanhoTitulo}
              docEstiloTitulo={docEstiloTitulo}
              docAlinhamentoTitulo={docAlinhamentoTitulo}
              incluirAssinaturaProgramaCerto={incluirAssinaturaProgramaCerto}
              incluirAssinaturaCordenacao={incluirAssinaturaCordenacao}
              incluirCampoAssinaturaAluno={incluirCampoAssinaturaAluno}
              textareaRef={textareaCreateRef}
              onToggleBold={() => handleToggleBoldContent(textareaCreateRef)}
            />

            {/* Botões do Rodapé */}
            <div className="flex items-center justify-end gap-3 pt-4 border-t border-zinc-200">
              <button
                type="button"
                onClick={() => {
                  setViewMode("list");
                  scrollToTop();
                }}
                className="px-5 py-2.5 rounded-xl text-zinc-600 font-bold hover:bg-zinc-100 transition-colors text-sm cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="px-6 py-2.5 rounded-xl bg-[#0b439c] hover:bg-blue-800 text-white font-bold text-sm transition-colors shadow-md shadow-blue-900/15 cursor-pointer flex items-center gap-2"
              >
                {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                <span>Salvar Documento</span>
              </button>
            </div>
          </form>
        </motion.div>
      )}

      {/* ========================================================================= */}
      {/* TELA B: FORMULÁRIO DE CRIAÇÃO DE PASTA                                    */}
      {/* ========================================================================= */}
      {viewMode === "create_folder" && (
        <motion.div
          key="view-create-folder"
          initial={{ opacity: 0, y: 14, scale: 0.99 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -10, scale: 0.99 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          className="bg-white rounded-3xl border border-zinc-200/80 shadow-sm overflow-hidden"
        >
          <div className="p-6 border-b border-zinc-200 flex items-center justify-between bg-zinc-50/70">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setViewMode("list");
                  scrollToTop();
                }}
                className="p-2.5 rounded-xl bg-white border border-zinc-200 hover:bg-zinc-100 text-zinc-700 font-bold text-xs transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Voltar para Documentos</span>
              </button>
              <h2 className="text-xl font-black text-zinc-900">
                Criar Pasta
              </h2>
            </div>
          </div>

          <form onSubmit={handleSaveFolder} className="p-6 sm:p-8 space-y-6 max-w-xl">
            <div>
              <label className="block font-bold text-sm text-zinc-800 mb-1.5">
                Nome da Pasta:
              </label>
              <input
                type="text"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="Ex: Declarações 2026, Estágios, Ouvidoria..."
                className="w-full px-4 py-3 rounded-xl border border-zinc-300 text-zinc-900 focus:outline-none focus:border-[#0b439c] font-medium text-sm"
                autoFocus
                required
              />
            </div>

            <div className="flex items-center gap-3 pt-4 border-t border-zinc-200">
              <button
                type="button"
                onClick={() => {
                  setViewMode("list");
                  scrollToTop();
                }}
                className="px-5 py-2.5 rounded-xl text-zinc-600 font-bold hover:bg-zinc-100 transition-colors text-sm cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="px-6 py-2.5 rounded-xl bg-[#0b439c] hover:bg-blue-800 text-white font-bold text-sm transition-colors shadow-md shadow-blue-900/15 cursor-pointer flex items-center gap-2"
              >
                {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                <span>Criar Pasta</span>
              </button>
            </div>
          </form>
        </motion.div>
      )}

      {/* ========================================================================= */}
      {/* TELA C: VISUALIZAÇÃO E EDIÇÃO DO DOCUMENTO                                */}
      {/* ========================================================================= */}
      {viewMode === "view_doc" && (
        <motion.div
          key="view-doc-detail"
          initial={{ opacity: 0, y: 14, scale: 0.99 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -10, scale: 0.99 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          className="bg-white rounded-3xl border border-zinc-200/80 shadow-sm overflow-hidden"
        >
          <div className="p-6 border-b border-zinc-200 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-zinc-50/70">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setViewMode("list");
                  scrollToTop();
                }}
                className="p-2.5 rounded-xl bg-white border border-zinc-200 hover:bg-zinc-100 text-zinc-700 font-bold text-xs transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Voltar para Documentos</span>
              </button>
              <h2 className="text-xl font-black text-zinc-900 truncate max-w-xs sm:max-w-md">
                {docTitulo || "Documento"}
              </h2>
            </div>

            {/* Ações: Abrir na Web, Imprimir e Excluir */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const docObj = documents.find((d) => d.id === editingDocId);
                  if (docObj) openDocumentPdfInBrowser(docObj);
                }}
                className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-100 hover:text-white rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 shadow-xs cursor-pointer border border-zinc-700"
                title="Abrir PDF na Web para qualquer pessoa"
              >
                <ExternalLink className="w-4 h-4 text-blue-400" />
                <span>Abrir na Web</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const docObj = documents.find((d) => d.id === editingDocId);
                  if (docObj) downloadDocumentPdf(docObj);
                }}
                className="px-4 py-2 bg-blue-50 hover:bg-blue-100 text-[#0b439c] rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 shadow-xs cursor-pointer border border-blue-200"
                title="Baixar arquivo PDF com o nome do documento"
              >
                <Download className="w-4 h-4" />
                <span>Baixar PDF</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const docObj = documents.find((d) => d.id === editingDocId);
                  if (docObj) handlePrintDoc(docObj);
                }}
                className="p-2.5 bg-[#0b439c] hover:bg-blue-800 text-white rounded-xl transition-all flex items-center justify-center shadow-xs cursor-pointer"
                title="Imprimir documento"
                aria-label="Imprimir documento"
              >
                <Printer className="w-4 h-4" />
              </button>

              <button
                onClick={() => {
                  if (editingDocId) {
                    setDeleteConfirmation({
                      isOpen: true,
                      type: "document",
                      targetId: editingDocId,
                      title: docTitulo,
                    });
                  }
                }}
                className="p-2 text-rose-600 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer border border-rose-200"
                title="Excluir"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* MODO 1: VISUALIZAÇÃO DIRETA DO DOCUMENTO */}
          {viewDocTab === "sheet" ? (
            <div className="p-4 sm:p-8 space-y-6">
              <div className="flex items-center justify-between flex-wrap gap-3">
                <span className="text-xs font-black uppercase tracking-wider text-zinc-600 flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-[#0b439c]" />
                  Pré-visualização do Documento
                </span>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const docObj = documents.find((d) => d.id === editingDocId);
                      if (docObj) handleEditDoc(docObj);
                      else setViewDocTab("edit");
                    }}
                    className="px-3.5 py-1.5 bg-white border border-zinc-200 text-zinc-700 hover:text-[#0b439c] hover:border-blue-300 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs"
                  >
                    <PenTool className="w-3.5 h-3.5" />
                    <span>Editar Documento</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const docObj = documents.find((d) => d.id === editingDocId);
                      if (docObj) handlePrintDoc(docObj);
                    }}
                    className="p-2 bg-[#0b439c] text-white hover:bg-blue-800 rounded-lg transition-all flex items-center justify-center cursor-pointer shadow-xs"
                    title="Imprimir documento"
                    aria-label="Imprimir documento"
                  >
                    <Printer className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <SulfiteDocumentSheet
                titulo={docTitulo}
                tamanhoTitulo={docTamanhoTitulo}
                estiloTitulo={docEstiloTitulo}
                alinhamentoTitulo={docAlinhamentoTitulo}
                conteudo={docConteudo}
                tamanhoConteudo={docTamanhoConteudo}
                alinhamentoConteudo={docAlinhamentoConteudo}
                estiloConteudo={docEstiloConteudo}
                incluirAssinaturaProgramaCerto={incluirAssinaturaProgramaCerto}
                incluirAssinaturaCordenacao={incluirAssinaturaCordenacao}
                incluirCampoAssinaturaAluno={incluirCampoAssinaturaAluno}
              />
            </div>
          ) : (
            /* MODO 2: FORMULÁRIO DE EDIÇÃO COM FERRAMENTAS E PRÉ-VISUALIZAÇÃO AO VIVO */
            <form onSubmit={handleSaveDocument} className="p-6 sm:p-8 space-y-6">
              {/* Título com Ferramentas: 1. Tamanho [-] [num] [+], 2. [B], 3. Alinhar no final */}
              <DocumentTitleEditor
                docTitulo={docTitulo}
                setDocTitulo={setDocTitulo}
                docTamanhoTitulo={docTamanhoTitulo}
                setDocTamanhoTitulo={setDocTamanhoTitulo}
                docEstiloTitulo={docEstiloTitulo}
                setDocEstiloTitulo={setDocEstiloTitulo}
                docAlinhamentoTitulo={docAlinhamentoTitulo}
                setDocAlinhamentoTitulo={setDocAlinhamentoTitulo}
              />

              {/* Pasta de Destino com Busca Digitável */}
              <div className="p-3.5 bg-zinc-50 border border-zinc-200 rounded-2xl space-y-2 relative">
                <span className="text-xs font-bold text-zinc-600">Pasta:</span>
                <div className="relative">
                  <input
                    type="text"
                    value={folderInputText}
                    onChange={(e) => {
                      setFolderInputText(e.target.value);
                      setIsFolderDropdownOpen(true);
                      const exact = folders.find((f) => f.nome.toLowerCase() === e.target.value.trim().toLowerCase());
                      setDocPastaId(exact ? exact.id : null);
                    }}
                    onFocus={() => setIsFolderDropdownOpen(true)}
                    placeholder="Digite o nome da pasta..."
                    className="w-full px-3 py-1.5 rounded-lg border border-zinc-300 text-xs text-zinc-800 font-medium focus:outline-none bg-white"
                  />
                </div>

                <AnimatePresence>
                  {isFolderDropdownOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: -6, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -6, scale: 0.98 }}
                      transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                      className="bg-white border border-zinc-200 rounded-xl shadow-lg overflow-hidden max-h-48 overflow-y-auto divide-y divide-zinc-100 z-20"
                    >
                      <div
                        onClick={() => {
                          setDocPastaId(null);
                          setFolderInputText("");
                          setIsFolderDropdownOpen(false);
                        }}
                        className="p-2 text-xs font-bold text-zinc-600 hover:bg-zinc-100 cursor-pointer flex items-center justify-between transition-colors"
                      >
                        <span>(Sem pasta - Fora de pasta)</span>
                        {docPastaId === null && <Check className="w-3.5 h-3.5 text-[#0b439c]" />}
                      </div>

                      {matchedFoldersForInput.map((f) => (
                        <div
                          key={f.id}
                          onClick={() => {
                            setDocPastaId(f.id);
                            setFolderInputText(f.nome);
                            setIsFolderDropdownOpen(false);
                          }}
                          className="p-2 text-xs font-bold text-zinc-800 hover:bg-blue-50 cursor-pointer flex items-center justify-between transition-colors"
                        >
                          <div className="flex items-center gap-1.5">
                            <Folder className="w-3.5 h-3.5 text-[#0b439c]" />
                            <span>{f.nome}</span>
                          </div>
                          {docPastaId === f.id && <Check className="w-3.5 h-3.5 text-[#0b439c]" />}
                        </div>
                      ))}

                      {folderInputText.trim() && !hasExactFolderMatch && (
                        <div className="p-2 bg-blue-50 border-t border-blue-100">
                          <button
                            type="button"
                            onClick={handleCreateFolderFromInput}
                            className="w-full px-2.5 py-1.5 bg-[#0b439c] text-white rounded text-xs font-bold hover:bg-blue-800 cursor-pointer transition-all active:scale-95"
                          >
                            + Criar pasta "{folderInputText.trim()}"
                          </button>
                        </div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Configuração de Assinaturas */}
              <div className="p-4 bg-blue-50/60 border border-blue-200/80 rounded-2xl space-y-3">
                <span className="font-extrabold text-[#0b439c] text-xs uppercase tracking-wider">
                  Assinaturas Selecionadas:
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                  <label className="flex items-center gap-2 cursor-pointer font-bold text-zinc-700 bg-white p-2.5 rounded-xl border border-blue-100">
                    <input
                      type="checkbox"
                      checked={incluirAssinaturaProgramaCerto}
                      onChange={(e) => setIncluirAssinaturaProgramaCerto(e.target.checked)}
                      className="rounded text-[#0b439c]"
                    />
                    <span>Assinatura Programa Certo</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer font-bold text-zinc-700 bg-white p-2.5 rounded-xl border border-blue-100">
                    <input
                      type="checkbox"
                      checked={incluirAssinaturaCordenacao}
                      onChange={(e) => setIncluirAssinaturaCordenacao(e.target.checked)}
                      className="rounded text-[#0b439c]"
                    />
                    <span>Assinatura Coordenação</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer font-bold text-zinc-700 bg-white p-2.5 rounded-xl border border-blue-100">
                    <input
                      type="checkbox"
                      checked={incluirCampoAssinaturaAluno}
                      onChange={(e) => setIncluirCampoAssinaturaAluno(e.target.checked)}
                      className="rounded text-[#0b439c]"
                    />
                    <span>Assinatura do Aluno</span>
                  </label>
                </div>
              </div>

              {/* Conteúdo com Ferramentas, Negrito B na seleção ou total, Alinhamento e Folha Sulfite Ao Vivo */}
              <DocumentContentEditor
                docConteudo={docConteudo}
                setDocConteudo={setDocConteudo}
                docTamanhoConteudo={docTamanhoConteudo}
                setDocTamanhoConteudo={setDocTamanhoConteudo}
                docAlinhamentoConteudo={docAlinhamentoConteudo}
                setDocAlinhamentoConteudo={setDocAlinhamentoConteudo}
                docEstiloConteudo={docEstiloConteudo}
                docTitulo={docTitulo}
                docTamanhoTitulo={docTamanhoTitulo}
                docEstiloTitulo={docEstiloTitulo}
                docAlinhamentoTitulo={docAlinhamentoTitulo}
                incluirAssinaturaProgramaCerto={incluirAssinaturaProgramaCerto}
                incluirAssinaturaCordenacao={incluirAssinaturaCordenacao}
                incluirCampoAssinaturaAluno={incluirCampoAssinaturaAluno}
                textareaRef={textareaViewRef}
                onToggleBold={() => handleToggleBoldContent(textareaViewRef)}
              />

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-zinc-200">
                <button
                  type="button"
                  onClick={() => {
                    setViewMode("list");
                    scrollToTop();
                  }}
                  className="px-5 py-2.5 rounded-xl text-zinc-600 font-bold hover:bg-zinc-100 transition-colors text-sm cursor-pointer"
                >
                  Voltar
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-6 py-2.5 rounded-xl bg-[#0b439c] hover:bg-blue-800 text-white font-bold text-sm transition-colors shadow-md shadow-blue-900/15 cursor-pointer flex items-center gap-2"
                >
                  {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                  <span>Salvar Alterações</span>
                </button>
              </div>
            </form>
          )}
        </motion.div>
      )}

      {/* ========================================================================= */}
      {/* TELA PRINCIPAL: LISTA DE PASTAS E DOCUMENTOS FORA DE PASTAS              */}
      {/* ========================================================================= */}
      {(viewMode === "list" || viewMode === "google_docs_editor") && (
        <motion.div
          key="view-list"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          className="space-y-6"
        >
          {/* 1. Header Card Principal */}
          <div className="bg-white rounded-3xl border border-zinc-200/80 shadow-sm p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="flex items-start gap-4">
              <div className="w-14 h-14 rounded-2xl bg-blue-50 border border-blue-200/70 text-[#0b439c] flex items-center justify-center shrink-0 shadow-inner">
                <FileText className="w-7 h-7" />
              </div>
              <div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h1 className="text-2xl sm:text-3xl font-black text-zinc-900 tracking-tight">
                    Documentos
                  </h1>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-100/70 text-blue-800 border border-blue-200">
                    Gestão Acadêmica
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-zinc-500 mt-1 max-w-xl">
                  Crie e organize pastas e documentos oficiais com assinatura digital institucional sincronizados com o banco de dados.
                </p>
              </div>
            </div>

            {/* Botões de Ação na Tela Principal */}
            <div className="flex items-center gap-2.5 w-full md:w-auto shrink-0 justify-end flex-wrap">
              <button
                onClick={fetchSupabaseData}
                disabled={isLoading}
                title="Sincronizar agora com o banco de dados"
                className="p-2.5 bg-zinc-50 hover:bg-zinc-100 border border-zinc-200 rounded-xl text-zinc-600 font-bold transition-all cursor-pointer shadow-xs disabled:opacity-50"
              >
                <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin text-[#0b439c]" : ""}`} />
              </button>

              <button
                onClick={handleOpenCreateFolder}
                className="px-3.5 py-2.5 bg-zinc-50 hover:bg-zinc-100 border border-zinc-200 rounded-xl text-zinc-700 font-bold text-xs transition-all flex items-center gap-2 cursor-pointer shadow-xs"
              >
                <FolderPlus className="w-4 h-4 text-blue-600" />
                <span>Criar Pasta</span>
              </button>

              <button
                onClick={handleOpenCreateDoc}
                className="px-4 py-2.5 bg-[#0b439c] hover:bg-blue-800 text-white rounded-xl font-bold text-xs transition-all flex items-center gap-2 cursor-pointer shadow-md shadow-blue-900/15"
              >
                <FilePlus className="w-4 h-4" />
                <span>Criar Documento</span>
              </button>
            </div>
          </div>

          {/* 2. Barra de Navegação e Pesquisa */}
          <div className="bg-white rounded-2xl border border-zinc-200/80 p-4 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3">
            {/* Navegação de Pasta */}
            <div className="flex items-center gap-2 text-xs font-bold text-zinc-600 w-full sm:w-auto overflow-x-auto">
              <button
                onClick={() => setCurrentFolderId(null)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                  currentFolderId === null
                    ? "bg-blue-50 text-[#0b439c] font-black"
                    : "text-zinc-600 hover:bg-zinc-100"
                }`}
              >
                <Folder className="w-4 h-4 text-blue-600" />
                <span>Todas as Pastas</span>
              </button>

              {currentFolder && (
                <>
                  <ChevronRight className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                  <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 text-[#0b439c] font-black shrink-0">
                    <FolderOpen className="w-4 h-4" />
                    <span>{currentFolder.nome}</span>
                  </div>
                </>
              )}
            </div>

            {/* Barra de Pesquisa */}
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-zinc-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar documento ou pasta..."
                className="w-full pl-9 pr-3.5 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:border-[#0b439c] focus:bg-white transition-all text-zinc-800 placeholder:text-zinc-400"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-2.5 text-zinc-400 hover:text-zinc-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* 3. Seção de Pastas (Aparece na tela principal) */}
          {currentFolderId === null && (
            <div className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-zinc-400">
                  Pastas ({filteredFolders.length})
                </h2>
                <button
                  onClick={handleOpenCreateFolder}
                  className="text-xs font-bold text-blue-600 hover:text-blue-800 flex items-center gap-1 cursor-pointer"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                  <span>Criar Pasta</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {filteredFolders.map((folder, fIdx) => {
                  const count = getFolderCount(folder.id);
                  return (
                    <motion.div
                      key={folder.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2, delay: Math.min(fIdx * 0.035, 0.2), ease: [0.22, 1, 0.36, 1] }}
                      whileHover={{ y: -3 }}
                      whileTap={{ scale: 0.985 }}
                      onClick={() => setCurrentFolderId(folder.id)}
                      className="bg-white rounded-2xl border border-zinc-200/80 p-4 shadow-xs hover:shadow-md hover:border-blue-300 transition-colors cursor-pointer group flex flex-col justify-between"
                    >
                      <div className="flex items-start justify-between">
                        <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center group-hover:scale-105 transition-transform">
                          <Folder className="w-5 h-5" />
                        </div>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleteConfirmation({
                              isOpen: true,
                              type: "folder",
                              targetId: folder.id,
                              title: folder.nome,
                            });
                          }}
                          title="Excluir Pasta"
                          className="p-1 rounded-lg text-zinc-300 hover:text-rose-600 hover:bg-rose-50 transition-colors opacity-0 group-hover:opacity-100 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="mt-4">
                        <h3 className="font-bold text-sm text-zinc-900 truncate group-hover:text-[#0b439c] transition-colors" title={folder.nome}>
                          {folder.nome}
                        </h3>
                        <div className="flex items-center justify-between text-[11px] text-zinc-400 mt-1 font-medium">
                          <span>{count} documento{count === 1 ? "" : "s"}</span>
                          <span className="flex items-center gap-1 text-blue-600 font-bold group-hover:translate-x-0.5 transition-transform">
                            Abrir <ChevronRight className="w-3 h-3" />
                          </span>
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 4. BARRA DE AÇÕES DOS SELECIONADOS */}
          {selectedDocIds.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-blue-50 border border-blue-200 p-3 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs"
            >
              <div className="flex items-center gap-2 font-bold text-xs text-blue-900">
                <span className="w-6 h-6 rounded-full bg-[#0b439c] text-white flex items-center justify-center text-[11px] font-black">
                  {selectedDocIds.length}
                </span>
                <span>documento(s) selecionado(s)</span>
              </div>

              {/* Botões: Abrir (se 1 selecionado), Mover para, Duplicar, Apagar */}
              <div className="flex items-center gap-2 flex-wrap">
                {selectedDocIds.length === 1 && (
                  <button
                    onClick={() => {
                      const docObj = documents.find((d) => d.id === selectedDocIds[0]);
                      if (docObj) handleOpenDocView(docObj);
                    }}
                    className="px-3 py-1.5 bg-white border border-blue-200 text-blue-800 rounded-lg font-bold text-xs hover:bg-blue-50 transition-colors flex items-center gap-1.5 shadow-2xs cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Abrir</span>
                  </button>
                )}

                <button
                  onClick={() => setShowMoveModal(true)}
                  className="px-3 py-1.5 bg-white border border-blue-200 text-blue-800 rounded-lg font-bold text-xs hover:bg-blue-50 transition-colors flex items-center gap-1.5 shadow-2xs cursor-pointer"
                >
                  <Move className="w-3.5 h-3.5" />
                  <span>Mover para...</span>
                </button>

                <button
                  onClick={handleDuplicateSelected}
                  className="px-3 py-1.5 bg-white border border-blue-200 text-blue-800 rounded-lg font-bold text-xs hover:bg-blue-50 transition-colors flex items-center gap-1.5 shadow-2xs cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Duplicar</span>
                </button>

                <button
                  onClick={() => {
                    setDeleteConfirmation({
                      isOpen: true,
                      type: "multiple",
                      title: `${selectedDocIds.length} documento(s) selecionado(s)`,
                    });
                  }}
                  className="px-3 py-1.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg font-bold text-xs hover:bg-rose-100 transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Apagar</span>
                </button>
              </div>
            </motion.div>
          )}

          {/* 5. Tabela / Lista de Documentos */}
          <div className="bg-white rounded-3xl border border-zinc-200/80 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-zinc-200 flex items-center justify-between gap-3 bg-zinc-50/50">
              <div className="flex items-center gap-3">
                <button
                  onClick={toggleSelectAll}
                  className="text-zinc-400 hover:text-zinc-600 cursor-pointer"
                  title="Selecionar todos"
                >
                  {selectedDocIds.length > 0 && selectedDocIds.length === displayedDocs.length ? (
                    <CheckSquare className="w-4 h-4 text-[#0b439c]" />
                  ) : (
                    <Square className="w-4 h-4" />
                  )}
                </button>
                <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-600">
                  {currentFolder
                    ? `Documentos da Pasta: ${currentFolder.nome}`
                    : "Documentos (Fora de Pastas)"} ({displayedDocs.length})
                </h3>
              </div>
            </div>

            {displayedDocs.length === 0 ? (
              <div className="py-16 text-center space-y-3 px-4">
                <div className="w-12 h-12 rounded-2xl bg-zinc-100 text-zinc-400 flex items-center justify-center mx-auto">
                  <FileText className="w-6 h-6" />
                </div>
                <p className="text-sm font-bold text-zinc-700">Nenhum documento encontrado</p>
                <p className="text-xs text-zinc-400 max-w-sm mx-auto">
                  {searchQuery
                    ? `Nenhum resultado para "${searchQuery}".`
                    : currentFolder
                    ? "Esta pasta está vazia. Você pode mover ou criar documentos dentro dela."
                    : "Não há documentos fora de pastas no momento."}
                </p>
                <button
                  onClick={handleOpenCreateDoc}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-[#0b439c] text-white rounded-xl text-xs font-bold hover:bg-blue-800 transition-colors shadow-xs cursor-pointer"
                >
                  <FilePlus className="w-4 h-4" />
                  <span>Criar Documento</span>
                </button>
              </div>
            ) : (
              <div className="divide-y divide-zinc-100">
                {displayedDocs.map((doc, dIdx) => {
                  const isSelected = selectedDocIds.includes(doc.id);
                  const parentFolder = folders.find((f) => isSameFolder(f.id, doc.pasta_id));

                  return (
                    <motion.div
                      key={doc.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.18, delay: Math.min(dIdx * 0.025, 0.2), ease: [0.22, 1, 0.36, 1] }}
                      onClick={() => handleEditDoc(doc)}
                      className={`px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-blue-50/40 transition-colors cursor-pointer ${
                        isSelected ? "bg-blue-50/60" : ""
                      }`}
                    >
                      <div className="flex items-start gap-3.5 min-w-0">
                        {/* Checkbox de seleção */}
                        <button
                          onClick={(e) => toggleSelectDoc(doc.id, e)}
                          className="mt-1 text-zinc-400 hover:text-zinc-600 shrink-0 cursor-pointer"
                        >
                          {isSelected ? (
                            <CheckSquare className="w-4 h-4 text-[#0b439c]" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>

                        <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0 border border-blue-100/80">
                          <FileText className="w-4 h-4" />
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[11px] font-mono font-bold text-slate-500 tabular-nums shrink-0">
                              #{doc.id}
                            </span>
                            <h4 className="font-bold text-sm text-slate-900 hover:text-[#0b439c] transition-colors truncate">
                              {doc.nome_documento || doc.titulo}
                            </h4>
                            {doc.matricula_usuario && (
                              <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                                • Mat. {doc.matricula_usuario}
                              </span>
                            )}
                            {parentFolder && (
                              <span className="text-[11px] font-bold text-[#0b439c] flex items-center gap-1">
                                • <Folder className="w-3 h-3" /> {parentFolder.nome}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2.5 text-xs text-slate-500 mt-1 flex-wrap">
                            <span className="tabular-nums">
                              Criado em {new Date(doc.criado_em).toLocaleDateString("pt-BR")}
                            </span>
                            {(doc.incluir_assinatura_programa_certo ||
                              doc.incluir_assinatura_cordenacao ||
                              doc.incluir_campo_assinatura_aluno ||
                              doc.incluir_assinatura_aluno) && (
                              <>
                                <span>•</span>
                                <span className="text-[11px] font-semibold text-emerald-700 flex items-center gap-1">
                                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                  {[
                                    doc.incluir_assinatura_programa_certo ? "Programa Certo" : null,
                                    doc.incluir_assinatura_cordenacao ? "Coordenação" : null,
                                    doc.incluir_campo_assinatura_aluno || doc.incluir_assinatura_aluno ? "Aluno" : null,
                                  ]
                                    .filter(Boolean)
                                    .join(", ")}
                                </span>
                              </>
                            )}
                            {(() => {
                              const snippet = stripHtmlToPlainText(doc.conteudo_html || doc.conteudo || "");
                              if (!snippet) return null;
                              return (
                                <>
                                  <span>•</span>
                                  <span className="truncate max-w-md text-slate-400">
                                    {snippet.length > 85 ? `${snippet.substring(0, 85)}...` : snippet}
                                  </span>
                                </>
                              );
                            })()}
                          </div>
                        </div>
                      </div>

                      {/* Ações rápidas */}
                      <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                        <button
                          type="button"
                          onClick={() => handleOpenDocView(doc)}
                          className="px-3 py-1.5 bg-blue-50 hover:bg-[#0b439c] text-[#0b439c] hover:text-white rounded-lg font-bold text-xs transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs border border-blue-200"
                          title="Abrir Pré-visualização do Documento"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>Pré-visualizar</span>
                        </button>

                        {/* 1. Imprimir (Apenas ícone de impressão) */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handlePrintDoc(doc);
                          }}
                          className="p-2 bg-blue-50 hover:bg-[#0b439c] text-[#0b439c] hover:text-white rounded-xl transition-all flex items-center justify-center cursor-pointer shadow-2xs border border-blue-200/80"
                          title="Imprimir documento"
                          aria-label="Imprimir documento"
                        >
                          <Printer className="w-4 h-4" />
                        </button>

                        {/* Baixar PDF com o nome oficial */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            downloadDocumentPdf(doc);
                          }}
                          className="p-2 bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white rounded-xl transition-all flex items-center justify-center cursor-pointer shadow-2xs border border-emerald-200/80"
                          title="Baixar arquivo PDF com o nome do documento"
                          aria-label="Baixar arquivo PDF"
                        >
                          <Download className="w-4 h-4" />
                        </button>

                        {/* 2. Lapisinho (Editar documento) */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleEditDoc(doc);
                          }}
                          className="p-2 bg-amber-50 hover:bg-amber-600 text-amber-700 hover:text-white rounded-xl transition-all flex items-center justify-center cursor-pointer shadow-2xs border border-amber-200/80"
                          title="Editar documento"
                          aria-label="Editar documento"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>

                        {/* Renomear Nome do Documento */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenRenameModal(doc);
                          }}
                          className="p-2 bg-indigo-50 hover:bg-indigo-600 text-indigo-700 hover:text-white rounded-xl transition-all flex items-center justify-center cursor-pointer shadow-2xs border border-indigo-200/80"
                          title="Renomear documento"
                          aria-label="Renomear documento"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>

                        {/* 3. Abrir em PDF na Web */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openDocumentPdfInBrowser(doc);
                          }}
                          className="p-2 bg-zinc-100 hover:bg-zinc-800 text-zinc-700 hover:text-white rounded-xl transition-all flex items-center justify-center cursor-pointer shadow-2xs border border-zinc-200"
                          title="Abrir em PDF na Web"
                          aria-label="Abrir em PDF na Web"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </button>

                        {/* 4. Lixeirinho (Excluir documento) */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleteConfirmation({
                              isOpen: true,
                              type: "document",
                              targetId: doc.id,
                              title: doc.titulo,
                            });
                          }}
                          className="p-2 text-zinc-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-all flex items-center justify-center cursor-pointer border border-transparent hover:border-rose-200"
                          title="Excluir documento"
                          aria-label="Excluir documento"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            )}
          </div>
        </motion.div>
      )}
      </AnimatePresence>

      {/* ========================================================================= */}
      {/* TELA GOOGLE DOCS: OVERLAY ANIMADO DE ENTRADA E SAÍDA DO DOCUMENTO         */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {viewMode === "google_docs_editor" && (() => {
          const docToEdit = documents.find((d) => String(d.id) === String(editingDocId));
          if (docToEdit) {
            return (
              <GoogleDocsDocumentEditor
                key={`editor-${docToEdit.id}`}
                initialDoc={docToEdit}
                allFolders={folders}
                onSave={handleSaveGoogleDocsDoc}
                onCreateFolder={handleCreateFolderInline}
                onBack={() => {
                  if (typeof window !== "undefined" && window.opener && !window.opener.closed) {
                    window.close();
                  } else {
                    if (typeof window !== "undefined") {
                      window.history.pushState(null, "", "/documentos");
                    }
                    setEditingDocId(null);
                    setViewMode("list");
                    scrollToTop();
                  }
                }}
                onDelete={(docId) => {
                  setDeleteConfirmation({
                    isOpen: true,
                    type: "document",
                    targetId: docId,
                    title: docToEdit.titulo,
                  });
                }}
              />
            );
          }

          if (isLoading) {
            return (
              <motion.div
                key="editor-loading"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="fixed inset-0 z-40 bg-[#eaedf1] flex flex-col items-center justify-center p-6 text-zinc-600 gap-3"
              >
                <Loader2 className="w-8 h-8 text-[#0b439c] animate-spin" />
                <span className="text-sm font-bold">Carregando documento para edição...</span>
              </motion.div>
            );
          }

          return (
            <motion.div
              key="editor-not-found"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 z-40 bg-[#eaedf1] flex flex-col items-center justify-center p-6 text-zinc-600 gap-4"
            >
              <AlertTriangle className="w-10 h-10 text-amber-500" />
              <h2 className="text-lg font-black text-zinc-800">Documento não encontrado</h2>
              <p className="text-xs text-zinc-500">O documento não foi localizado ou ainda está sincronizando com o banco.</p>
              <button
                type="button"
                onClick={() => {
                  if (typeof window !== "undefined") {
                    window.history.pushState(null, "", "/documentos");
                  }
                  setEditingDocId(null);
                  setViewMode("list");
                }}
                className="px-4 py-2 bg-[#0b439c] text-white rounded-xl text-xs font-bold hover:bg-blue-800 cursor-pointer transition-all active:scale-95"
              >
                Voltar para Documentos
              </button>
            </motion.div>
          );
        })()}
      </AnimatePresence>

      {/* ========================================================================= */}
      {/* MODAL DE MOVER PARA PASTA                                                */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {showMoveModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 12 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="bg-white rounded-3xl border border-zinc-200 w-full max-w-md shadow-2xl p-6 space-y-4"
            >
              <div className="flex items-center justify-between border-b pb-3 border-zinc-200">
                <h3 className="font-bold text-sm text-zinc-900 flex items-center gap-2">
                  <Move className="w-4 h-4 text-blue-600" />
                  <span>Mover {selectedDocIds.length} documento(s)</span>
                </h3>
                <button onClick={() => setShowMoveModal(false)} className="text-zinc-400 hover:text-zinc-600 cursor-pointer transition-colors">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2 text-xs">
                <label className="font-bold text-zinc-700">Selecione a pasta de destino:</label>
                <select
                  value={targetMoveFolder || ""}
                  onChange={(e) => setTargetMoveFolder(e.target.value ? e.target.value : null)}
                  className="w-full px-3 py-2.5 rounded-xl border border-zinc-300 text-zinc-800 font-medium focus:outline-none focus:border-[#0b439c] bg-white cursor-pointer"
                >
                  <option value="">Sem pasta (Deixar fora da pasta)</option>
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.nome}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-zinc-200">
                <button
                  type="button"
                  onClick={() => setShowMoveModal(false)}
                  className="px-4 py-2 rounded-xl text-zinc-600 font-bold hover:bg-zinc-100 text-xs cursor-pointer transition-colors active:scale-95"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleMoveSelected}
                  className="px-5 py-2 rounded-xl bg-[#0b439c] text-white font-bold hover:bg-blue-800 text-xs shadow-xs cursor-pointer transition-all active:scale-95"
                >
                  Confirmar e Mover
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ========================================================================= */}
      {/* MODAL DE RENOMEAR DOCUMENTO                                              */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {renameModalDoc && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 12 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="bg-white rounded-3xl border border-zinc-200 w-full max-w-md shadow-2xl p-6 space-y-4"
            >
              <div className="flex items-center justify-between border-b pb-3 border-zinc-200">
                <h3 className="font-bold text-sm text-zinc-900 flex items-center gap-2">
                  <Edit3 className="w-4 h-4 text-[#0b439c]" />
                  <span>Renomear Documento</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setRenameModalDoc(null)}
                  className="text-zinc-400 hover:text-zinc-600 cursor-pointer transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleConfirmRenameDoc} className="space-y-4">
                <div className="space-y-1.5 text-xs">
                  <label className="font-bold text-zinc-700">Novo nome do documento:</label>
                  <input
                    type="text"
                    value={renameNewTitle}
                    onChange={(e) => setRenameNewTitle(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-zinc-300 text-zinc-900 font-bold focus:outline-none focus:border-[#0b439c] focus:ring-2 focus:ring-blue-500/20"
                    placeholder="Digite o nome do documento..."
                    autoFocus
                  />
                  <span className="text-[11px] text-zinc-400">
                    Este nome será usado no título e no nome de arquivo (.pdf) ao baixar ou imprimir.
                  </span>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-zinc-200">
                  <button
                    type="button"
                    onClick={() => setRenameModalDoc(null)}
                    className="px-4 py-2 rounded-xl text-zinc-600 font-bold hover:bg-zinc-100 text-xs cursor-pointer transition-colors active:scale-95"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={!renameNewTitle.trim() || isRenaming}
                    className="px-5 py-2 rounded-xl bg-[#0b439c] text-white font-bold hover:bg-blue-800 text-xs shadow-xs cursor-pointer disabled:opacity-50 transition-all active:scale-95"
                  >
                    {isRenaming ? "Salvando..." : "Salvar Nome"}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ========================================================================= */}
      {/* MODAL DE CONFIRMAÇÃO DE EXCLUSÃO COM TEXTO ESPECÍFICO                     */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {deleteConfirmation.isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 12 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="bg-white rounded-3xl border border-zinc-200 w-full max-w-md shadow-2xl p-6 space-y-4"
            >
              <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
                <AlertTriangle className="w-6 h-6" />
              </div>

              <div className="text-center space-y-1.5">
                <h3 className="font-bold text-base text-zinc-900">
                  Você tem certeza que deseja excluir?
                </h3>
                <p className="text-xs text-zinc-500">
                  {deleteConfirmation.title ? `"${deleteConfirmation.title}"` : "Esta ação é irreversível."}
                </p>
              </div>

              <div className="flex items-center justify-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDeleteConfirmation({ isOpen: false, type: "document" })}
                  className="px-5 py-2.5 rounded-xl border border-zinc-200 text-zinc-700 font-bold hover:bg-zinc-100 text-xs cursor-pointer transition-colors active:scale-95"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={confirmDelete}
                  className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs transition-all active:scale-95 shadow-xs cursor-pointer"
                >
                  Sim, desejo excluir
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
