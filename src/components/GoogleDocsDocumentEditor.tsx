import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  ArrowLeft,
  Printer,
  ExternalLink,
  Save,
  CheckCircle2,
  Loader2,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  PenTool,
  Trash2,
  X,
  Plus,
  Minus,
  Sparkles,
  Folder,
  FolderPlus,
  Check,
  ChevronDown,
  Download,
  List,
  ListOrdered,
  Undo2,
  Redo2,
  RemoveFormatting,
  Type,
  Palette,
} from "lucide-react";
import { DocumentItem, DocFolder, parseFontSize } from "./DocumentosManager";
import { LOGO_PROGRAMA_CERTO_BASE64 } from "../lib/logoBase64";
import { openDocumentPdfInBrowser, printDocumentInBrowser, downloadDocumentPdf } from "../lib/generateDocumentPdf";
import { sanitizeDocumentHtml } from "../lib/sanitizeDocHtml";

export interface GoogleDocsDocumentEditorProps {
  initialDoc: DocumentItem;
  allFolders: DocFolder[];
  onSave: (updatedDoc: DocumentItem, silent?: boolean) => Promise<void>;
  onCreateFolder?: (folderName: string) => Promise<DocFolder | null>;
  onBack: () => void;
  onDelete?: (docId: string) => void;
}

export const PAGE_BREAK_MARKER = "<!-- PAGE_BREAK -->";

export const AVAILABLE_FONTS = [
  { label: "Arial", value: "Arial, Helvetica, sans-serif" },
  { label: "Times New Roman", value: "'Times New Roman', Times, serif" },
  { label: "Georgia", value: "Georgia, serif" },
  { label: "Verdana", value: "Verdana, Geneva, sans-serif" },
  { label: "Tahoma", value: "Tahoma, Geneva, sans-serif" },
  { label: "Trebuchet MS", value: "'Trebuchet MS', Helvetica, sans-serif" },
  { label: "Courier New", value: "'Courier New', Courier, monospace" },
];

export const FONT_SIZE_PRESETS = [10, 11, 12, 14, 15, 16, 18, 20, 22, 24, 28, 32, 36, 42];

export const TEXT_COLOR_SWATCHES = [
  { label: "Preto Puro", value: "#000000" },
  { label: "Preto Padrão", value: "#18181b" },
  { label: "Cinza Escuro", value: "#3f3f46" },
  { label: "Cinza Grafite", value: "#475569" },
  { label: "Cinza Médio", value: "#94a3b8" },
  { label: "Cinza Claro", value: "#cbd5e1" },

  { label: "Azul Marinho", value: "#1e3a8a" },
  { label: "Azul Institucional", value: "#0b439c" },
  { label: "Azul Royal", value: "#2563eb" },
  { label: "Azul Celeste", value: "#0284c7" },
  { label: "Ciano", value: "#0891b2" },
  { label: "Turquesa", value: "#0d9488" },

  { label: "Verde Musgo", value: "#14532d" },
  { label: "Verde Escuro", value: "#15803d" },
  { label: "Verde", value: "#16a34a" },
  { label: "Esmeralda", value: "#059669" },
  { label: "Lima", value: "#65a30d" },
  { label: "Oliva", value: "#4d7c0f" },

  { label: "Vinho", value: "#7f1d1d" },
  { label: "Vermelho Escuro", value: "#b91c1c" },
  { label: "Vermelho", value: "#dc2626" },
  { label: "Coral", value: "#ef4444" },
  { label: "Rosa Escuro", value: "#be185d" },
  { label: "Rosa", value: "#ec4899" },

  { label: "Marrom", value: "#78350f" },
  { label: "Laranja Escuro", value: "#c2410c" },
  { label: "Laranja", value: "#ea580c" },
  { label: "Âmbar", value: "#d97706" },
  { label: "Dourado", value: "#ca8a04" },
  { label: "Amarelo", value: "#eab308" },

  { label: "Índigo", value: "#4338ca" },
  { label: "Roxo Escuro", value: "#5b21b6" },
  { label: "Roxo", value: "#7c3aed" },
  { label: "Violeta", value: "#9333ea" },
  { label: "Magenta", value: "#c026d3" },
  { label: "Terracota", value: "#9a3412" },
];

/**
 * Escapa caracteres HTML para conversão segura de legado
 */
function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

/**
 * Converte texto simples legado para blocos de HTML preservando quebras de linha e enters
 */
function convertPlainTextToHtml(plain: string): string {
  if (!plain) return "<p><br></p>";
  const lines = plain.split("\n");
  const paragraphs = lines.map((line) => {
    if (!line.trim()) return "<p><br></p>";
    return `<p class="doc-text">${escapeHtml(line)}</p>`;
  });
  return paragraphs.join("") || "<p><br></p>";
}

/**
 * Divide o conteúdo do documento (HTML ou legado) em páginas para edição
 */
export function parseInitialPages(content: string | undefined): string[] {
  if (!content || !content.trim()) {
    return ["<p><br></p>"];
  }

  const sanitized = sanitizeDocumentHtml(content);

  // Divisão oficial por marcador PAGE_BREAK
  if (sanitized.includes(PAGE_BREAK_MARKER)) {
    const parts = sanitized.split(PAGE_BREAK_MARKER);
    return parts.map((p) => p.trim() || "<p><br></p>");
  }

  // Suporte a marcador legado \f (form feed)
  if (sanitized.includes("\f")) {
    const parts = sanitized.split("\f");
    return parts.map((p) => {
      if (/<(p|h[1-6]|div|br|ul|ol|li|span)[^>]*>/i.test(p)) {
        return p.trim() || "<p><br></p>";
      }
      return convertPlainTextToHtml(p);
    });
  }

  // Se já contém tags HTML
  if (/<(p|h[1-6]|div|br|span|ul|ol|li|b|strong|i|em|u)[^>]*>/i.test(sanitized)) {
    return [sanitized];
  }

  // Se é texto legado sem tags
  return [convertPlainTextToHtml(sanitized)];
}

/**
 * Junta as páginas HTML em um único documento persistido no Supabase
 */
export function joinPagesToContent(pages: string[]): string {
  return sanitizeDocumentHtml(pages.join(PAGE_BREAK_MARKER));
}

// Verifica se uma assinatura deve aparecer em determinada página (1-indexed)
export function isSignatureOnPage(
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

export function getActiveSignaturesForPage(
  doc: {
    incluir_assinatura_programa_certo?: boolean;
    incluir_assinatura_cordenacao?: boolean;
    incluir_campo_assinatura_aluno?: boolean;
    incluir_assinatura_aluno?: boolean;
    paginas_assinatura_programa_certo?: string;
    paginas_assinatura_cordenacao?: string;
    paginas_assinatura_aluno?: string;
  },
  pageNumber: number,
  totalPages: number
) {
  const isSignOnPage = (rule: string | undefined) => {
    if (!rule || rule.trim().toLowerCase() === "ultima" || rule.trim().toLowerCase() === "última") {
      return pageNumber === totalPages;
    }
    const nums = rule
      .split(/[,\s]+/)
      .map((n) => parseInt(n.trim(), 10))
      .filter((n) => !isNaN(n));
    if (nums.length === 0) return pageNumber === totalPages;
    return nums.includes(pageNumber);
  };

  const hasProgramaCerto =
    !!doc.incluir_assinatura_programa_certo && isSignOnPage(doc.paginas_assinatura_programa_certo);
  const hasCordenacao =
    !!doc.incluir_assinatura_cordenacao && isSignOnPage(doc.paginas_assinatura_cordenacao);
  const hasAluno =
    !!(doc.incluir_campo_assinatura_aluno || doc.incluir_assinatura_aluno) &&
    isSignOnPage(doc.paginas_assinatura_aluno);

  const count = [hasProgramaCerto, hasCordenacao, hasAluno].filter(Boolean).length;
  return {
    hasProgramaCerto,
    hasCordenacao,
    hasAluno,
    hasAny: count > 0,
    count,
  };
}

function normalizeFontTagsToSpans(root: HTMLElement, explicitFontFamily?: string, explicitFontSizePx?: number) {
  const fontTags = Array.from(root.querySelectorAll("font"));
  for (const fontEl of fontTags) {
    const span = document.createElement("span");
    const face = fontEl.getAttribute("face");
    const size = fontEl.getAttribute("size");
    const color = fontEl.getAttribute("color");

    if (explicitFontFamily && face) {
      span.style.fontFamily = explicitFontFamily;
    } else if (face) {
      span.style.fontFamily = face;
    }

    if (explicitFontSizePx && size === "7") {
      span.style.fontSize = `${explicitFontSizePx}px`;
    } else if (size) {
      const legacyPxMap: Record<string, number> = {
        "1": 10,
        "2": 13,
        "3": 15,
        "4": 18,
        "5": 24,
        "6": 32,
        "7": 42,
      };
      if (legacyPxMap[size]) {
        span.style.fontSize = `${legacyPxMap[size]}px`;
      }
    }

    if (color) {
      span.style.color = color;
    }

    while (fontEl.firstChild) {
      span.appendChild(fontEl.firstChild);
    }
    fontEl.parentNode?.replaceChild(span, fontEl);
  }
}

export function GoogleDocsDocumentEditor({
  initialDoc,
  allFolders,
  onSave,
  onCreateFolder,
  onBack,
  onDelete,
}: GoogleDocsDocumentEditorProps) {
  // 1. Nome do Documento (PERMANENTE no arquivo, separado de títulos no corpo HTML)
  const [docTitulo, setDocTitulo] = useState<string>(
    initialDoc.nome_documento || initialDoc.titulo || "Novo Documento"
  );
  const [docPastaId, setDocPastaId] = useState<string | null>(initialDoc.pasta_id || null);
  const [localFolders, setLocalFolders] = useState<DocFolder[]>(allFolders);

  useEffect(() => {
    setLocalFolders(allFolders);
  }, [allFolders]);

  // 2. Páginas em HTML
  const [pagesHtml, setPagesHtml] = useState<string[]>(() =>
    parseInitialPages(initialDoc.conteudo_html ?? initialDoc.conteudo)
  );
  const [activePageIndex, setActivePageIndex] = useState<number>(0);

  // 3. Estados da seleção ativa
  const [isCurrentSelectionTitle, setIsCurrentSelectionTitle] = useState<boolean>(false);
  const [activeFormats, setActiveFormats] = useState<{
    bold: boolean;
    italic: boolean;
    underline: boolean;
    strikeThrough: boolean;
    align: "left" | "center" | "right" | "justify";
    unorderedList: boolean;
    orderedList: boolean;
    fontFamily: string;
    fontSize: number;
    color: string;
  }>({
    bold: false,
    italic: false,
    underline: false,
    strikeThrough: false,
    align: "justify",
    unorderedList: false,
    orderedList: false,
    fontFamily: AVAILABLE_FONTS[0].value,
    fontSize: parseFontSize(initialDoc.tamanho_conteudo, 15),
    color: "#18181b",
  });

  // 4. Estilos base da folha (usados para novos blocos e CSS base)
  const [docTamanhoTitulo, setDocTamanhoTitulo] = useState<number>(
    parseFontSize(initialDoc.tamanho_titulo, 20)
  );
  const [docEstiloTitulo] = useState<"negrito" | "normal">(
    initialDoc.estilo_titulo === "normal" ? "normal" : "negrito"
  );
  const [docAlinhamentoTitulo, setDocAlinhamentoTitulo] = useState<"center" | "left" | "right">(
    initialDoc.alinhamento_titulo || "center"
  );

  const [docTamanhoConteudo, setDocTamanhoConteudo] = useState<number>(
    parseFontSize(initialDoc.tamanho_conteudo, 15)
  );
  const [docFontFamily, setDocFontFamily] = useState<string>(AVAILABLE_FONTS[0].value);
  const [docAlinhamentoConteudo, setDocAlinhamentoConteudo] = useState<
    "justify" | "left" | "center" | "right"
  >(initialDoc.alinhamento_conteudo || "justify");
  const [docEstiloConteudo] = useState<string>(initialDoc.estilo_conteudo || "");

  // 5. Assinaturas e Páginas
  const [incluirAssinaturaProgramaCerto, setIncluirAssinaturaProgramaCerto] = useState<boolean>(
    initialDoc.incluir_assinatura_programa_certo !== false
  );
  const [paginasProgramaCerto, setPaginasProgramaCerto] = useState<string>(
    initialDoc.paginas_assinatura_programa_certo || "ultima"
  );

  const [incluirAssinaturaCordenacao, setIncluirAssinaturaCordenacao] = useState<boolean>(
    initialDoc.incluir_assinatura_cordenacao !== false
  );
  const [paginasCordenacao, setPaginasCordenacao] = useState<string>(
    initialDoc.paginas_assinatura_cordenacao || "ultima"
  );

  const [incluirAssinaturaAluno, setIncluirAssinaturaAluno] = useState<boolean>(
    Boolean(initialDoc.incluir_campo_assinatura_aluno || initialDoc.incluir_assinatura_aluno)
  );
  const [paginasAluno, setPaginasAluno] = useState<string>(
    initialDoc.paginas_assinatura_aluno || "ultima"
  );

  // 6. Popovers
  const [isSignaturesPanelOpen, setIsSignaturesPanelOpen] = useState(false);
  const [isColorMenuOpen, setIsColorMenuOpen] = useState(false);
  const [isFolderMenuOpen, setIsFolderMenuOpen] = useState(false);
  const [isCreatingFolderInline, setIsCreatingFolderInline] = useState(false);
  const [newFolderNameInput, setNewFolderNameInput] = useState("");
  const [isCreatingFolderLoading, setIsCreatingFolderLoading] = useState(false);

  // 7. Status de salvamento e feedback
  const [isSaving, setIsSaving] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [lastSavedTime, setLastSavedTime] = useState<string | null>(null);
  const [feedbackToast, setFeedbackToast] = useState<string | null>(null);

  const editableRefs = useRef<(HTMLDivElement | null)[]>([]);
  const containerRef = useRef<HTMLDivElement>(null);
  const savedRangeRef = useRef<{ pageIdx: number; range: Range } | null>(null);
  const [scale, setScale] = useState<number>(1);

  const showToast = useCallback((msg: string, ms = 2500) => {
    setFeedbackToast(msg);
    setTimeout(() => setFeedbackToast(null), ms);
  }, []);

  // Escala responsiva da folha A4 (794px)
  useEffect(() => {
    const updateScale = () => {
      if (containerRef.current) {
        const availableW = containerRef.current.clientWidth;
        const targetScale = Math.min(1, Math.max(0.35, (availableW - 32) / 794));
        setScale(targetScale);
      }
    };
    updateScale();
    window.addEventListener("resize", updateScale);
    return () => window.removeEventListener("resize", updateScale);
  }, []);

  // Detecta estado completo da seleção (Título, Negrito, Itálico, Fonte, Tamanho, Alinhamento, Listas)
  const syncSelectionToolbarState = useCallback(() => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) {
      setIsCurrentSelectionTitle(false);
      return;
    }

    const range = sel.getRangeAt(0);
    let node: Node | null = sel.anchorNode;
    let insideEditable = false;
    let editableIdx = activePageIndex;
    let insideTitle = false;

    while (node && node !== document.body) {
      if (node.nodeType === Node.ELEMENT_NODE) {
        const el = node as HTMLElement;
        const tag = el.tagName.toUpperCase();
        if (tag === "H1" || tag === "H2" || tag === "H3" || tag === "H4" || el.classList.contains("doc-title")) {
          insideTitle = true;
        }
        if (el.getAttribute("contenteditable") === "true") {
          insideEditable = true;
          editableIdx = parseInt(el.getAttribute("data-page-index") || String(activePageIndex), 10);
          break;
        }
      }
      node = node.parentNode;
    }

    if (insideEditable) {
      savedRangeRef.current = { pageIdx: editableIdx, range: range.cloneRange() };
      setActivePageIndex(editableIdx);
    }

    setIsCurrentSelectionTitle(insideTitle);

    if (!insideEditable) return;

    try {
      const anchorEl =
        sel.anchorNode?.nodeType === Node.ELEMENT_NODE
          ? (sel.anchorNode as HTMLElement)
          : sel.anchorNode?.parentElement;

      let detectedFont = docFontFamily;
      let detectedSize = insideTitle ? docTamanhoTitulo : docTamanhoConteudo;
      let detectedAlign: "left" | "center" | "right" | "justify" = docAlinhamentoConteudo;
      let detectedColor = "#18181b";

      if (anchorEl) {
        const computed = window.getComputedStyle(anchorEl);
        if (computed.fontSize) {
          const px = Math.round(parseFloat(computed.fontSize));
          if (!isNaN(px) && px >= 8 && px <= 72) {
            detectedSize = px;
          }
        }
        if (computed.fontFamily) {
          const matchedFont = AVAILABLE_FONTS.find((f) => {
            const firstToken = f.label.toLowerCase();
            return computed.fontFamily.toLowerCase().includes(firstToken);
          });
          if (matchedFont) detectedFont = matchedFont.value;
        }
        if (computed.textAlign === "left" || computed.textAlign === "center" || computed.textAlign === "right" || computed.textAlign === "justify") {
          detectedAlign = computed.textAlign;
        }
        if (computed.color) {
          detectedColor = computed.color;
        }
      }

      setActiveFormats({
        bold: document.queryCommandState("bold"),
        italic: document.queryCommandState("italic"),
        underline: document.queryCommandState("underline"),
        strikeThrough: document.queryCommandState("strikeThrough"),
        align: detectedAlign,
        unorderedList: document.queryCommandState("insertUnorderedList"),
        orderedList: document.queryCommandState("insertOrderedList"),
        fontFamily: detectedFont,
        fontSize: detectedSize,
        color: detectedColor,
      });
    } catch {}
  }, [activePageIndex, docFontFamily, docTamanhoConteudo, docTamanhoTitulo, docAlinhamentoConteudo]);

  useEffect(() => {
    document.addEventListener("selectionchange", syncSelectionToolbarState);
    return () => {
      document.removeEventListener("selectionchange", syncSelectionToolbarState);
    };
  }, [syncSelectionToolbarState]);

  const isFirstRenderRef = useRef(true);
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const skipNextDirtyMarkRef = useRef(false);

  useEffect(() => {
    if (isFirstRenderRef.current) {
      isFirstRenderRef.current = false;
      return;
    }
    if (skipNextDirtyMarkRef.current) {
      skipNextDirtyMarkRef.current = false;
      return;
    }
    setHasUnsavedChanges(true);
  }, [
    docTitulo,
    docPastaId,
    pagesHtml,
    docTamanhoTitulo,
    docAlinhamentoTitulo,
    docTamanhoConteudo,
    docAlinhamentoConteudo,
    incluirAssinaturaProgramaCerto,
    paginasProgramaCerto,
    incluirAssinaturaCordenacao,
    paginasCordenacao,
    incluirAssinaturaAluno,
    paginasAluno,
  ]);

  const consolidatedHtml = useMemo(() => joinPagesToContent(pagesHtml), [pagesHtml]);

  const currentDocItem: DocumentItem = useMemo(() => {
    return {
      ...initialDoc,
      nome_documento: docTitulo,
      titulo: docTitulo,
      tamanho_titulo: docTamanhoTitulo,
      estilo_titulo: docEstiloTitulo,
      alinhamento_titulo: docAlinhamentoTitulo,
      pasta_id: docPastaId,
      conteudo_html: consolidatedHtml,
      conteudo: consolidatedHtml,
      tamanho_conteudo: docTamanhoConteudo,
      alinhamento_conteudo: docAlinhamentoConteudo,
      estilo_conteudo: docEstiloConteudo,
      incluir_assinatura_programa_certo: incluirAssinaturaProgramaCerto,
      paginas_assinatura_programa_certo: paginasProgramaCerto,
      incluir_assinatura_cordenacao: incluirAssinaturaCordenacao,
      paginas_assinatura_cordenacao: paginasCordenacao,
      incluir_campo_assinatura_aluno: incluirAssinaturaAluno,
      incluir_assinatura_aluno: incluirAssinaturaAluno,
      paginas_assinatura_aluno: paginasAluno,
    };
  }, [
    initialDoc,
    docTitulo,
    docTamanhoTitulo,
    docEstiloTitulo,
    docAlinhamentoTitulo,
    docPastaId,
    consolidatedHtml,
    docTamanhoConteudo,
    docAlinhamentoConteudo,
    docEstiloConteudo,
    incluirAssinaturaProgramaCerto,
    paginasProgramaCerto,
    incluirAssinaturaCordenacao,
    paginasCordenacao,
    incluirAssinaturaAluno,
    paginasAluno,
  ]);

  const handlePageHtmlInput = (pIdx: number, newHtml: string) => {
    setPagesHtml((prev) => {
      const copy = [...prev];
      copy[pIdx] = newHtml;
      return copy;
    });
  };

  // Restaura foco/seleção salva antes de executar comandos vindos de dropdowns/popovers
  const ensureEditableFocusAndSelection = (): { container: HTMLElement | null; pIdx: number; hasSelection: boolean } => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      let node: Node | null = sel.anchorNode;
      while (node && node !== document.body) {
        if (node.nodeType === Node.ELEMENT_NODE && (node as HTMLElement).getAttribute("contenteditable") === "true") {
          const el = node as HTMLElement;
          const idx = parseInt(el.getAttribute("data-page-index") || String(activePageIndex), 10);
          return { container: el, pIdx: idx, hasSelection: !sel.isCollapsed };
        }
        node = node.parentNode;
      }
    }

    if (savedRangeRef.current) {
      const { pageIdx, range } = savedRangeRef.current;
      const el = editableRefs.current[pageIdx];
      if (el) {
        el.focus();
        const s = window.getSelection();
        if (s) {
          s.removeAllRanges();
          s.addRange(range);
          return { container: el, pIdx: pageIdx, hasSelection: !range.collapsed };
        }
      }
    }

    const fallback = editableRefs.current[activePageIndex] || editableRefs.current[0];
    if (fallback) {
      fallback.focus();
    }
    return { container: fallback, pIdx: activePageIndex, hasSelection: false };
  };

  const syncPageAfterCommand = (pIdx: number, container: HTMLElement | null) => {
    if (!container) return;
    handlePageHtmlInput(pIdx, container.innerHTML);
    syncSelectionToolbarState();
  };

  // Executa comando padrão de edição (bold, italic, underline, strikeThrough, lists, undo, redo, removeFormat, foreColor)
  const runEditorCommand = (command: string, value?: string) => {
    const { container, pIdx, hasSelection } = ensureEditableFocusAndSelection();
    if (!container) return;
    if (command === "foreColor" && value) {
      try {
        document.execCommand("styleWithCSS", false, "true");
      } catch {}
      document.execCommand(command, false, value);
      if (container.querySelector("font")) {
        normalizeFontTagsToSpans(container);
      }
      if (!hasSelection) {
        const sel = window.getSelection();
        let blockEl = sel?.anchorNode?.parentElement;
        while (blockEl && blockEl !== container && !["P", "H1", "H2", "H3", "H4", "LI", "DIV"].includes(blockEl.tagName)) {
          blockEl = blockEl.parentElement;
        }
        if (blockEl && blockEl !== container && !(blockEl.textContent || "").trim()) {
          blockEl.style.color = value;
        }
      }
      setActiveFormats((prev) => ({ ...prev, color: value }));
    } else {
      document.execCommand(command, false, value);
    }
    syncPageAfterCommand(pIdx, container);
  };

  // Criar nova pasta inline a partir da caixinha de seleção de pasta
  const handleConfirmCreateFolderInline = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const nomeLimpo = newFolderNameInput.trim();
    if (!nomeLimpo || isCreatingFolderLoading) return;

    setIsCreatingFolderLoading(true);
    try {
      let created: DocFolder | null = null;
      if (onCreateFolder) {
        created = await onCreateFolder(nomeLimpo);
      }
      if (!created) {
        created = {
          id: String(Date.now()),
          nome: nomeLimpo,
          nome_pasta: nomeLimpo,
          criado_em: new Date().toISOString(),
        };
      }
      setLocalFolders((prev) => {
        const exists = prev.some((f) => String(f.id) === String(created!.id));
        return exists ? prev : [created!, ...prev];
      });
      setDocPastaId(String(created.id));
      setNewFolderNameInput("");
      setIsCreatingFolderInline(false);
      setIsFolderMenuOpen(false);
      showToast(`Pasta "${created.nome}" criada e selecionada!`, 2500);
    } catch (err) {
      console.error("Erro ao criar pasta inline:", err);
      showToast("Não foi possível criar a pasta.", 3000);
    } finally {
      setIsCreatingFolderLoading(false);
    }
  };

  // Alterar fonte ("Mais Letras")
  const handleChangeFontFamily = (fontValue: string) => {
    const { container, pIdx, hasSelection } = ensureEditableFocusAndSelection();
    setDocFontFamily(fontValue);
    if (!container) return;

    if (hasSelection) {
      document.execCommand("fontName", false, fontValue);
      normalizeFontTagsToSpans(container, fontValue);
      syncPageAfterCommand(pIdx, container);
    } else {
      // Se nada selecionado, aplica no bloco atual ou base da folha
      const sel = window.getSelection();
      let blockEl = sel?.anchorNode?.parentElement;
      while (blockEl && blockEl !== container && !["P", "H1", "H2", "H3", "H4", "LI", "DIV"].includes(blockEl.tagName)) {
        blockEl = blockEl.parentElement;
      }
      if (blockEl && blockEl !== container) {
        blockEl.style.fontFamily = fontValue;
      }
      syncPageAfterCommand(pIdx, container);
    }
  };

  // Aplicar tamanho de fonte em px diretamente na seleção ou no padrão do documento
  const handleApplyFontSizePx = (nextPx: number) => {
    const clamped = Math.min(48, Math.max(8, nextPx));
    const { container, pIdx, hasSelection } = ensureEditableFocusAndSelection();

    if (container && hasSelection) {
      document.execCommand("fontSize", false, "7");
      normalizeFontTagsToSpans(container, undefined, clamped);
      syncPageAfterCommand(pIdx, container);
    } else {
      // Atualiza bloco atual se existir, além da configuração padrão
      const sel = window.getSelection();
      let blockEl = sel?.anchorNode?.parentElement;
      while (blockEl && blockEl !== container && !["P", "H1", "H2", "H3", "H4", "LI"].includes(blockEl.tagName)) {
        blockEl = blockEl.parentElement;
      }
      if (isCurrentSelectionTitle) {
        setDocTamanhoTitulo(clamped);
        if (blockEl && blockEl !== container) {
          blockEl.style.fontSize = `${clamped}px`;
        }
      } else {
        setDocTamanhoConteudo(clamped);
        if (blockEl && blockEl !== container) {
          blockEl.style.fontSize = `${clamped}px`;
        }
      }
      if (container) syncPageAfterCommand(pIdx, container);
    }
  };

  const handleApplyAlignment = (align: "left" | "center" | "right" | "justify") => {
    const { container, pIdx } = ensureEditableFocusAndSelection();
    if (isCurrentSelectionTitle && align !== "justify") {
      setDocAlinhamentoTitulo(align);
    } else {
      setDocAlinhamentoConteudo(align);
    }

    if (!container) return;
    if (align === "left") document.execCommand("justifyLeft", false);
    else if (align === "center") document.execCommand("justifyCenter", false);
    else if (align === "right") document.execCommand("justifyRight", false);
    else if (align === "justify") document.execCommand("justifyFull", false);

    syncPageAfterCommand(pIdx, container);
  };

  const handleAddNewPage = () => {
    setPagesHtml((prev) => [...prev, "<p><br></p>"]);
    const nextIdx = pagesHtml.length;
    setActivePageIndex(nextIdx);
    showToast(`Nova folha (Página ${nextIdx + 1}) adicionada!`, 2200);
    setTimeout(() => {
      editableRefs.current[nextIdx]?.focus();
    }, 350);
  };

  const handleRemovePage = (idxToRemove: number) => {
    if (pagesHtml.length <= 1) return;
    setPagesHtml((prev) => prev.filter((_, idx) => idx !== idxToRemove));
    setActivePageIndex((prev) => Math.max(0, Math.min(prev, pagesHtml.length - 2)));
    showToast("Folha removida.", 2000);
  };

  const buildLatestDocSnapshot = useCallback((): { doc: DocumentItem; latestPages: string[] } => {
    const latestPages = pagesHtml.map((originalHtml, idx) => {
      const el = editableRefs.current[idx];
      return sanitizeDocumentHtml(el ? el.innerHTML : originalHtml);
    });
    const latestConsolidated = joinPagesToContent(latestPages);
    return {
      latestPages,
      doc: {
        ...currentDocItem,
        nome_documento: docTitulo,
        titulo: docTitulo,
        conteudo_html: latestConsolidated,
        conteudo: latestConsolidated,
      },
    };
  }, [pagesHtml, currentDocItem, docTitulo]);

  // Auto-save estilo Google Docs
  useEffect(() => {
    if (!hasUnsavedChanges) return;

    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
    }

    autoSaveTimerRef.current = setTimeout(async () => {
      try {
        setIsSaving(true);
        const { doc: docToSave } = buildLatestDocSnapshot();
        await onSave(docToSave, true);
        setHasUnsavedChanges(false);
        const timeStr = new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
        setLastSavedTime(timeStr);
      } catch (err) {
        console.warn("Aviso no auto-save:", err);
      } finally {
        setIsSaving(false);
      }
    }, 900);

    return () => {
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
      }
    };
  }, [hasUnsavedChanges, buildLatestDocSnapshot, onSave]);

  const handleSave = async () => {
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    setIsSaving(true);
    try {
      const { doc: docToSave, latestPages } = buildLatestDocSnapshot();
      skipNextDirtyMarkRef.current = true;
      setPagesHtml(latestPages);

      await onSave(docToSave, false);
      setHasUnsavedChanges(false);
      const timeStr = new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
      setLastSavedTime(timeStr);
      showToast("Documento e HTML salvos com sucesso!", 3000);
    } catch (err) {
      console.error("Erro ao salvar documento:", err);
      showToast("Erro ao salvar documento no banco de dados.", 4000);
    } finally {
      setIsSaving(false);
    }
  };

  const handleBackAction = async () => {
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    if (hasUnsavedChanges) {
      try {
        const { doc: docToSave } = buildLatestDocSnapshot();
        await onSave(docToSave, true);
      } catch {}
    }
    if (window.opener && !window.opener.closed) {
      window.close();
    } else {
      onBack();
    }
  };

  const dataAtual = new Date().toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
  const horaAtual = new Date().toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  });

  const totalPagesCount = pagesHtml.length;

  return (
    <motion.div
      key={`doc-editor-${initialDoc.id}`}
      initial={{ opacity: 0, y: 18, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 16, scale: 0.985 }}
      transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
      className="fixed inset-0 z-40 bg-[#eaedf1] text-zinc-900 flex flex-col font-sans select-text overflow-hidden h-screen w-screen"
    >
      {/* Estilos tipográficos do canvas HTML */}
      <style>{`
        .doc-editable-sheet {
          white-space: pre-wrap;
          word-break: break-word;
          font-family: ${docFontFamily};
          color: #18181b;
          font-size: ${docTamanhoConteudo}px;
          line-height: 1.55;
        }
        .doc-editable-sheet p,
        .doc-editable-sheet div.doc-text {
          margin: 0 0 4px 0;
          min-height: 1.4em;
          font-size: ${docTamanhoConteudo}px;
          line-height: 1.55;
          text-align: ${docAlinhamentoConteudo};
        }
        .doc-editable-sheet h1,
        .doc-editable-sheet h2,
        .doc-editable-sheet h3,
        .doc-editable-sheet h4,
        .doc-editable-sheet .doc-title {
          margin: 12px 0 6px 0;
          font-size: ${docTamanhoTitulo}px;
          line-height: 1.3;
          font-weight: ${docEstiloTitulo === "normal" ? 600 : 900};
          text-align: ${docAlinhamentoTitulo};
          text-transform: uppercase;
          letter-spacing: 0.04em;
          color: #09090b;
        }
        .doc-editable-sheet ul {
          list-style-type: disc;
          padding-left: 1.6rem;
          margin: 6px 0;
        }
        .doc-editable-sheet ol {
          list-style-type: decimal;
          padding-left: 1.6rem;
          margin: 6px 0;
        }
        .doc-editable-sheet li {
          margin: 2px 0;
        }
        .doc-editable-sheet:focus {
          outline: none;
        }
        .doc-editable-sheet b,
        .doc-editable-sheet strong {
          font-weight: 800;
        }
      `}</style>

      {/* MENU SUPERIOR FIXO */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, delay: 0.04, ease: [0.22, 1, 0.36, 1] }}
        className="shrink-0 z-30 flex flex-col bg-white border-b border-slate-200 select-none shadow-xs"
      >
        {/* 1. BARRA SUPERIOR */}
        <header className="bg-white border-b border-slate-200 px-3 sm:px-6 py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-3 w-full">
            {/* Logo + Voltar */}
            <div className="flex items-center gap-2.5 sm:gap-3 shrink-0 flex-wrap">
              <div className="flex items-center gap-2 select-none shrink-0">
                <img
                  src={LOGO_PROGRAMA_CERTO_BASE64 || "/logo-programa-certo.png"}
                  alt="Logo Gestão Cursos Programa Certo"
                  className="w-8 h-8 object-contain rounded-lg border border-slate-200 shadow-2xs"
                />
                <div className="flex flex-col">
                  <span className="font-black text-xs text-[#0b439c] leading-none">Gestão Cursos</span>
                  <span className="font-bold text-[9px] text-slate-500 leading-none mt-0.5">Programa Certo</span>
                </div>
              </div>

              <div className="h-6 w-px bg-slate-200 hidden sm:block shrink-0" />

              <button
                type="button"
                onClick={handleBackAction}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs transition-colors cursor-pointer border border-slate-200 shrink-0"
                title="Voltar para a lista de Documentos"
              >
                <ArrowLeft className="w-4 h-4 text-[#0b439c]" />
                <span>Voltar para Documentos</span>
              </button>
            </div>

            {/* Nome do Documento + ID + Pasta */}
            <div className="flex items-center gap-2 flex-1 min-w-[240px] max-w-2xl flex-wrap">
              <span className="text-[11px] font-mono font-bold text-slate-500 bg-slate-100 border border-slate-200 px-2 py-1 rounded-lg tabular-nums shrink-0">
                ID #{initialDoc.id}
              </span>

              <input
                type="text"
                value={docTitulo}
                onChange={(e) => setDocTitulo(e.target.value)}
                placeholder="Nome do documento..."
                className="flex-1 min-w-[160px] text-xs sm:text-sm font-black text-slate-900 bg-transparent hover:bg-slate-50 focus:bg-white focus:ring-2 focus:ring-blue-500/30 px-2.5 py-1 rounded-lg border border-transparent hover:border-slate-300 focus:border-[#0b439c] outline-none transition-all truncate"
                title="Nome oficial do documento (permanente, não muda ao formatar títulos no texto)"
              />

              {/* Seletor de Pasta Customizado (Caixinha com criação inline) */}
              <div className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setIsFolderMenuOpen((prev) => !prev);
                    setIsCreatingFolderInline(false);
                  }}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200/80 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 shrink-0 transition-colors cursor-pointer"
                  title="Pasta onde este documento está alocado"
                >
                  <Folder className="w-3.5 h-3.5 text-[#0b439c] shrink-0" />
                  <span className="max-w-[140px] truncate">
                    {docPastaId
                      ? localFolders.find((f) => String(f.id) === String(docPastaId))?.nome || "Pasta selecionada"
                      : "Sem pasta"}
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-slate-500 shrink-0 transition-transform duration-200 ${
                      isFolderMenuOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>

                <AnimatePresence>
                  {isFolderMenuOpen && (
                    <>
                      <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.15 }}
                        className="fixed inset-0 z-40"
                        onClick={() => {
                          setIsFolderMenuOpen(false);
                          setIsCreatingFolderInline(false);
                        }}
                      />
                      <motion.div
                        initial={{ opacity: 0, y: -6, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -6, scale: 0.96 }}
                        transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                        className="absolute left-0 top-full mt-1.5 w-72 sm:w-80 bg-white border border-slate-200 rounded-2xl shadow-2xl z-50 overflow-hidden origin-top-left"
                      >
                      <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                        <span className="text-[11px] font-black uppercase tracking-wider text-slate-600">
                          Pasta do Documento
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setIsFolderMenuOpen(false);
                            setIsCreatingFolderInline(false);
                          }}
                          className="p-0.5 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
                        {/* Opção Sem pasta */}
                        <button
                          type="button"
                          onClick={() => {
                            setDocPastaId(null);
                            setIsFolderMenuOpen(false);
                            setIsCreatingFolderInline(false);
                          }}
                          className="w-full px-3.5 py-2.5 text-left text-xs font-bold text-slate-700 hover:bg-slate-50 flex items-center justify-between cursor-pointer transition-colors"
                        >
                          <span>Sem pasta</span>
                          {!docPastaId && <Check className="w-4 h-4 text-[#0b439c]" />}
                        </button>

                        {/* Lista de pastas existentes */}
                        {localFolders.map((f) => {
                          const isSelected = String(docPastaId) === String(f.id);
                          return (
                            <button
                              key={f.id}
                              type="button"
                              onClick={() => {
                                setDocPastaId(String(f.id));
                                setIsFolderMenuOpen(false);
                                setIsCreatingFolderInline(false);
                              }}
                              className="w-full px-3.5 py-2.5 text-left text-xs font-bold text-slate-800 hover:bg-blue-50/70 flex items-center justify-between cursor-pointer transition-colors"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <Folder className="w-3.5 h-3.5 text-[#0b439c] shrink-0" />
                                <span className="truncate">{f.nome}</span>
                              </div>
                              {isSelected && <Check className="w-4 h-4 text-[#0b439c] shrink-0" />}
                            </button>
                          );
                        })}

                        {/* Mensagem quando não há nenhuma pasta */}
                        {localFolders.length === 0 && !isCreatingFolderInline && (
                          <div className="p-3.5 bg-blue-50/50">
                            <button
                              type="button"
                              onClick={() => {
                                setIsCreatingFolderInline(true);
                                setNewFolderNameInput("");
                              }}
                              className="w-full p-2.5 rounded-xl bg-white hover:bg-blue-50 border border-blue-200 text-left text-xs font-bold text-[#0b439c] flex items-center gap-2 cursor-pointer transition-colors shadow-2xs"
                            >
                              <FolderPlus className="w-4 h-4 shrink-0" />
                              <span>Você não tem nenhuma pasta, quer criar uma?</span>
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Ação de Criar nova pasta (quando já existem pastas) ou Formulário inline */}
                      <AnimatePresence mode="wait">
                        {isCreatingFolderInline ? (
                          <motion.form
                            key="folder-inline-form"
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -6 }}
                            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                            onSubmit={handleConfirmCreateFolderInline}
                            className="p-3 bg-slate-50 border-t border-slate-200 space-y-2"
                          >
                            <label className="block text-[11px] font-bold text-slate-700">
                              Nome da nova pasta
                            </label>
                            <input
                              type="text"
                              autoFocus
                              value={newFolderNameInput}
                              onChange={(e) => setNewFolderNameInput(e.target.value)}
                              placeholder="Digite o nome da pasta..."
                              className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-medium text-slate-900 outline-none focus:border-[#0b439c] focus:ring-2 focus:ring-blue-500/20"
                            />
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setIsCreatingFolderInline(false);
                                  setNewFolderNameInput("");
                                }}
                                className="px-2.5 py-1 text-xs font-bold text-slate-600 hover:bg-slate-200 rounded-lg cursor-pointer transition-colors active:scale-95"
                              >
                                Cancelar
                              </button>
                              <button
                                type="submit"
                                disabled={!newFolderNameInput.trim() || isCreatingFolderLoading}
                                className="px-3 py-1 bg-[#0b439c] hover:bg-blue-800 text-white rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50 transition-all active:scale-95"
                              >
                                {isCreatingFolderLoading && <Loader2 className="w-3 h-3 animate-spin" />}
                                <span>Criar Pasta</span>
                              </button>
                            </div>
                          </motion.form>
                        ) : (
                          localFolders.length > 0 && (
                            <motion.div
                              key="folder-create-btn"
                              initial={{ opacity: 0 }}
                              animate={{ opacity: 1 }}
                              exit={{ opacity: 0 }}
                              transition={{ duration: 0.14 }}
                              className="p-2.5 bg-slate-50 border-t border-slate-200"
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setIsCreatingFolderInline(true);
                                  setNewFolderNameInput("");
                                }}
                                className="w-full px-3 py-2 bg-[#0b439c] hover:bg-blue-800 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all active:scale-95 shadow-xs"
                              >
                                <FolderPlus className="w-3.5 h-3.5" />
                                <span>Criar nova pasta</span>
                              </button>
                            </motion.div>
                          )
                        )}
                      </AnimatePresence>
                    </motion.div>
                  </>
                )}
                </AnimatePresence>
              </div>
            </div>

            {/* Botões de Ação */}
            <div className="flex items-center gap-2 flex-wrap shrink-0">
              <div className="hidden xl:flex items-center gap-1.5 text-xs font-semibold shrink-0">
                {isSaving ? (
                  <span className="text-amber-600 flex items-center gap-1">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Salvando...
                  </span>
                ) : hasUnsavedChanges ? (
                  <span className="text-slate-400">Alterações pendentes</span>
                ) : (
                  <span className="text-emerald-700 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    {lastSavedTime ? `Salvo às ${lastSavedTime}` : "Salvo"}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => openDocumentPdfInBrowser(currentDocItem)}
                className="px-2.5 sm:px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer border border-slate-200"
                title="Abrir PDF na Web"
              >
                <ExternalLink className="w-3.5 h-3.5 text-[#0b439c]" />
                <span>Abrir na Web</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const ok = downloadDocumentPdf(currentDocItem);
                  if (ok) showToast("Download do PDF iniciado!", 3000);
                }}
                className="px-2.5 sm:px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-[#0b439c] rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer border border-blue-200"
                title="Baixar arquivo PDF com o nome do documento no dispositivo"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Baixar PDF</span>
              </button>

              <button
                type="button"
                onClick={() => printDocumentInBrowser(currentDocItem)}
                className="px-2.5 sm:px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer border border-slate-200"
                title="Imprimir documento oficial"
              >
                <Printer className="w-3.5 h-3.5 text-slate-700" />
                <span>Imprimir</span>
              </button>

              <button
                type="button"
                onClick={handleSave}
                disabled={isSaving}
                className="px-3 sm:px-4 py-1.5 bg-[#0b439c] hover:bg-blue-800 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-md shadow-blue-900/15 cursor-pointer disabled:opacity-50"
                title="Salvar alterações no documento e código HTML"
              >
                {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>Salvar Alterações</span>
              </button>

              {onDelete && (
                <button
                  type="button"
                  onClick={() => onDelete(initialDoc.id)}
                  className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer border border-rose-200 ml-1"
                  title="Excluir documento"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </header>

        {/* 2. BARRA DE FORMATAÇÃO RICA HTML (MAIS LETRAS, TAMANHO, NEGRITO, ITÁLICO, SUBLINHADO, CORES, TÍTULO, ALINHAMENTO, LISTAS, ASSINATURAS) */}
        <div className="bg-slate-50 px-3 sm:px-6 py-2 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            {/* Desfazer / Refazer */}
            <div className="flex items-center bg-white border border-slate-200 rounded-xl p-0.5 shadow-2xs">
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => runEditorCommand("undo")}
                className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                title="Desfazer (Ctrl+Z)"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => runEditorCommand("redo")}
                className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                title="Refazer (Ctrl+Y)"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* MAIS LETRAS (Fonte) + TAMANHO */}
            <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl p-1 shadow-2xs">
              <div className="flex items-center gap-1 pl-1">
                <Type className="w-3.5 h-3.5 text-[#0b439c] shrink-0" />
                <select
                  value={activeFormats.fontFamily}
                  onChange={(e) => handleChangeFontFamily(e.target.value)}
                  className="bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg px-2 py-1 text-xs font-bold text-slate-800 outline-none cursor-pointer max-w-[140px]"
                  title="Tipo de letra (Fonte)"
                >
                  {AVAILABLE_FONTS.map((f) => (
                    <option key={f.label} value={f.value} style={{ fontFamily: f.value }}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="h-5 w-px bg-slate-200" />

              {/* Stepper + Dropdown de Tamanho */}
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleApplyFontSizePx(activeFormats.fontSize - 1)}
                  className="w-6 h-7 flex items-center justify-center text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                  title="Diminuir tamanho da letra"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <select
                  value={
                    FONT_SIZE_PRESETS.includes(activeFormats.fontSize)
                      ? activeFormats.fontSize
                      : activeFormats.fontSize
                  }
                  onChange={(e) => handleApplyFontSizePx(Number(e.target.value))}
                  className="bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg px-1.5 py-1 text-xs font-black text-slate-800 outline-none cursor-pointer tabular-nums text-center"
                  title="Tamanho da letra (px)"
                >
                  {!FONT_SIZE_PRESETS.includes(activeFormats.fontSize) && (
                    <option value={activeFormats.fontSize}>{activeFormats.fontSize}</option>
                  )}
                  {FONT_SIZE_PRESETS.map((sz) => (
                    <option key={sz} value={sz}>
                      {sz}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleApplyFontSizePx(activeFormats.fontSize + 1)}
                  className="w-6 h-7 flex items-center justify-center text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                  title="Aumentar tamanho da letra"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>
            </div>

            {/* ESTILOS: Negrito, Itálico, Sublinhado, Tachado, Cor, Limpar */}
            <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-xl p-1 shadow-2xs relative">
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => runEditorCommand("bold")}
                className={`w-7 h-7 flex items-center justify-center rounded-lg transition-colors cursor-pointer ${
                  activeFormats.bold
                    ? "bg-[#0b439c] text-white shadow-xs"
                    : "text-slate-700 hover:bg-slate-100"
                }`}
                title="Negrito (Ctrl+B)"
              >
                <Bold className="w-3.5 h-3.5 stroke-[2.6]" />
              </button>

              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => runEditorCommand("italic")}
                className={`w-7 h-7 flex items-center justify-center rounded-lg transition-colors cursor-pointer ${
                  activeFormats.italic
                    ? "bg-[#0b439c] text-white shadow-xs"
                    : "text-slate-700 hover:bg-slate-100"
                }`}
                title="Itálico (Ctrl+I)"
              >
                <Italic className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => runEditorCommand("underline")}
                className={`w-7 h-7 flex items-center justify-center rounded-lg transition-colors cursor-pointer ${
                  activeFormats.underline
                    ? "bg-[#0b439c] text-white shadow-xs"
                    : "text-slate-700 hover:bg-slate-100"
                }`}
                title="Sublinhado (Ctrl+U)"
              >
                <Underline className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => runEditorCommand("strikeThrough")}
                className={`w-7 h-7 flex items-center justify-center rounded-lg transition-colors cursor-pointer ${
                  activeFormats.strikeThrough
                    ? "bg-[#0b439c] text-white shadow-xs"
                    : "text-slate-700 hover:bg-slate-100"
                }`}
                title="Tachado"
              >
                <Strikethrough className="w-3.5 h-3.5" />
              </button>

              <div className="h-5 w-px bg-slate-200 mx-0.5" />

              {/* Seletor de Cor */}
              <div className="relative">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setIsColorMenuOpen((prev) => !prev)}
                  className="h-7 px-2 flex items-center gap-1 rounded-lg text-slate-700 hover:bg-slate-100 cursor-pointer"
                  title="Cor do texto"
                >
                  <Palette className="w-3.5 h-3.5" />
                  <span
                    className="w-3 h-3 rounded-full border border-slate-300"
                    style={{ backgroundColor: activeFormats.color }}
                  />
                </button>

                <AnimatePresence>
                  {isColorMenuOpen && (
                    <>
                      <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.14 }}
                        className="fixed inset-0 z-40"
                        onClick={() => setIsColorMenuOpen(false)}
                      />
                      <motion.div
                        initial={{ opacity: 0, y: -6, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -6, scale: 0.96 }}
                        transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                        className="absolute left-0 top-full mt-1.5 w-64 bg-white border border-slate-200 rounded-2xl shadow-2xl p-3 z-50 space-y-3 origin-top-left"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-black uppercase tracking-wider text-slate-600">
                            Cores do Texto
                          </span>
                          <span
                            className="w-4 h-4 rounded-full border border-slate-300 transition-colors"
                            style={{ backgroundColor: activeFormats.color }}
                          />
                        </div>

                        <div className="grid grid-cols-6 gap-2">
                          {TEXT_COLOR_SWATCHES.map((swatch) => (
                            <motion.button
                              key={swatch.value}
                              type="button"
                              whileHover={{ scale: 1.15 }}
                              whileTap={{ scale: 0.9 }}
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => {
                                runEditorCommand("foreColor", swatch.value);
                                setIsColorMenuOpen(false);
                              }}
                              title={swatch.label}
                              className="w-7 h-7 rounded-full border border-slate-300 cursor-pointer shadow-2xs"
                              style={{ backgroundColor: swatch.value }}
                            />
                          ))}
                        </div>

                        <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-slate-600">
                            Cor personalizada:
                          </span>
                          <label className="flex items-center gap-1.5 px-2.5 py-1 bg-slate-100 hover:bg-slate-200 rounded-lg border border-slate-200 cursor-pointer text-[11px] font-bold text-slate-700 transition-colors active:scale-95">
                            <input
                              type="color"
                              value={activeFormats.color.startsWith("#") ? activeFormats.color : "#0b439c"}
                              onChange={(e) => {
                                runEditorCommand("foreColor", e.target.value);
                              }}
                              className="w-5 h-5 p-0 border-0 bg-transparent cursor-pointer"
                              title="Escolher qualquer cor personalizada"
                            />
                            <span>Escolher</span>
                          </label>
                        </div>
                      </motion.div>
                    </>
                  )}
                </AnimatePresence>
              </div>

              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => runEditorCommand("removeFormat")}
                className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
                title="Limpar formatação do trecho selecionado"
              >
                <RemoveFormatting className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* ALINHAMENTOS + LISTAS */}
            <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-xl p-1 shadow-2xs">
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleApplyAlignment("left")}
                className={`p-1.5 rounded-lg cursor-pointer ${
                  activeFormats.align === "left"
                    ? "bg-[#0b439c] text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
                title="Alinhar à esquerda"
              >
                <AlignLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleApplyAlignment("center")}
                className={`p-1.5 rounded-lg cursor-pointer ${
                  activeFormats.align === "center"
                    ? "bg-[#0b439c] text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
                title="Centralizar"
              >
                <AlignCenter className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleApplyAlignment("right")}
                className={`p-1.5 rounded-lg cursor-pointer ${
                  activeFormats.align === "right"
                    ? "bg-[#0b439c] text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
                title="Alinhar à direita"
              >
                <AlignRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleApplyAlignment("justify")}
                className={`p-1.5 rounded-lg cursor-pointer ${
                  activeFormats.align === "justify"
                    ? "bg-[#0b439c] text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
                title="Justificado"
              >
                <AlignJustify className="w-3.5 h-3.5" />
              </button>

              <div className="h-5 w-px bg-slate-200 mx-0.5" />

              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => runEditorCommand("insertUnorderedList")}
                className={`p-1.5 rounded-lg cursor-pointer ${
                  activeFormats.unorderedList
                    ? "bg-[#0b439c] text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
                title="Lista com marcadores"
              >
                <List className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => runEditorCommand("insertOrderedList")}
                className={`p-1.5 rounded-lg cursor-pointer ${
                  activeFormats.orderedList
                    ? "bg-[#0b439c] text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
                title="Lista numerada"
              >
                <ListOrdered className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* ASSINATURAS EM PÁGINAS (ABRE PARA O INTERIOR: right-0) */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsSignaturesPanelOpen((prev) => !prev)}
                className="px-3 py-1.5 bg-white hover:bg-blue-50 border border-blue-200 text-[#0b439c] rounded-xl text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs"
                title="Configurar em quais páginas cada assinatura deve aparecer"
              >
                <PenTool className="w-3.5 h-3.5" />
                <span>Assinaturas em Páginas</span>
                <span className="w-2 h-2 rounded-full bg-blue-600 ml-0.5" />
              </button>

              <AnimatePresence>
                {isSignaturesPanelOpen && (
                  <>
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.15 }}
                      className="fixed inset-0 z-40 bg-black/15 sm:bg-black/5 backdrop-blur-[1px]"
                      onClick={() => setIsSignaturesPanelOpen(false)}
                    />

                    <motion.div
                      initial={{ opacity: 0, y: -8, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -8, scale: 0.96 }}
                      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                      className="absolute right-0 top-full mt-2 w-[calc(100vw-32px)] max-w-sm sm:w-96 max-h-[80vh] overflow-y-auto bg-white border border-slate-200 rounded-2xl shadow-2xl p-4 z-50 space-y-4 origin-top-right"
                    >
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                      <div className="flex items-center gap-1.5">
                        <PenTool className="w-4 h-4 text-[#0b439c]" />
                        <span className="text-xs font-black text-slate-900 uppercase tracking-wider">
                          Assinaturas em Páginas
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsSignaturesPanelOpen(false)}
                        className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      Escolha quais assinaturas incluir e selecione se aparecem sempre na <strong>Última página</strong> ou em <strong>Páginas específicas</strong> (ex: 1, 4, 6).
                    </p>

                    <div className="space-y-3">
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                        <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-800">
                          <input
                            type="checkbox"
                            checked={incluirAssinaturaProgramaCerto}
                            onChange={(e) => setIncluirAssinaturaProgramaCerto(e.target.checked)}
                            className="rounded text-[#0b439c] cursor-pointer"
                          />
                          <span>Assinatura Programa Certo</span>
                        </label>
                        {incluirAssinaturaProgramaCerto && (
                          <div className="pl-6 space-y-1.5 pt-1">
                            <span className="text-[10px] font-bold text-slate-500 uppercase">Páginas:</span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setPaginasProgramaCerto("ultima")}
                                className={`px-2 py-1 rounded text-[11px] font-bold cursor-pointer transition-colors ${
                                  paginasProgramaCerto.trim().toLowerCase() === "ultima"
                                    ? "bg-[#0b439c] text-white"
                                    : "bg-slate-200 text-slate-700 hover:bg-slate-300"
                                }`}
                              >
                                Última página
                              </button>
                              <input
                                type="text"
                                value={paginasProgramaCerto === "ultima" ? "" : paginasProgramaCerto}
                                onChange={(e) => setPaginasProgramaCerto(e.target.value || "ultima")}
                                placeholder="Ex: 1, 4, 6"
                                className="flex-1 px-2 py-1 bg-white border border-slate-300 rounded text-xs font-medium text-slate-800 outline-none focus:border-[#0b439c]"
                              />
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                        <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-800">
                          <input
                            type="checkbox"
                            checked={incluirAssinaturaCordenacao}
                            onChange={(e) => setIncluirAssinaturaCordenacao(e.target.checked)}
                            className="rounded text-[#0b439c] cursor-pointer"
                          />
                          <span>Assinatura Coordenação</span>
                        </label>
                        {incluirAssinaturaCordenacao && (
                          <div className="pl-6 space-y-1.5 pt-1">
                            <span className="text-[10px] font-bold text-slate-500 uppercase">Páginas:</span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setPaginasCordenacao("ultima")}
                                className={`px-2 py-1 rounded text-[11px] font-bold cursor-pointer transition-colors ${
                                  paginasCordenacao.trim().toLowerCase() === "ultima"
                                    ? "bg-[#0b439c] text-white"
                                    : "bg-slate-200 text-slate-700 hover:bg-slate-300"
                                }`}
                              >
                                Última página
                              </button>
                              <input
                                type="text"
                                value={paginasCordenacao === "ultima" ? "" : paginasCordenacao}
                                onChange={(e) => setPaginasCordenacao(e.target.value || "ultima")}
                                placeholder="Ex: 2"
                                className="flex-1 px-2 py-1 bg-white border border-slate-300 rounded text-xs font-medium text-slate-800 outline-none focus:border-[#0b439c]"
                              />
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                        <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-800">
                          <input
                            type="checkbox"
                            checked={incluirAssinaturaAluno}
                            onChange={(e) => setIncluirAssinaturaAluno(e.target.checked)}
                            className="rounded text-[#0b439c] cursor-pointer"
                          />
                          <span>Assinatura do Aluno</span>
                        </label>
                        {incluirAssinaturaAluno && (
                          <div className="pl-6 space-y-1.5 pt-1">
                            <span className="text-[10px] font-bold text-slate-500 uppercase">Páginas:</span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setPaginasAluno("ultima")}
                                className={`px-2 py-1 rounded text-[11px] font-bold cursor-pointer transition-colors ${
                                  paginasAluno.trim().toLowerCase() === "ultima"
                                    ? "bg-[#0b439c] text-white"
                                    : "bg-slate-200 text-slate-700 hover:bg-slate-300"
                                }`}
                              >
                                Última página
                              </button>
                              <input
                                type="text"
                                value={paginasAluno === "ultima" ? "" : paginasAluno}
                                onChange={(e) => setPaginasAluno(e.target.value || "ultima")}
                                placeholder="Ex: 1"
                                className="flex-1 px-2 py-1 bg-white border border-slate-300 rounded text-xs font-medium text-slate-800 outline-none focus:border-[#0b439c]"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-100 flex justify-end">
                      <button
                        type="button"
                        onClick={() => setIsSignaturesPanelOpen(false)}
                        className="px-3 py-1.5 bg-[#0b439c] text-white rounded-lg text-xs font-bold hover:bg-blue-800 cursor-pointer transition-all active:scale-95"
                      >
                        Confirmar Definições
                      </button>
                    </div>
                  </motion.div>
                </>
              )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </motion.div>

      {/* Toast Feedback */}
      <AnimatePresence>
        {feedbackToast && (
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.95 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="fixed bottom-6 right-6 z-50 bg-[#0b439c] text-white px-4 py-2.5 rounded-xl shadow-2xl text-xs font-bold flex items-center gap-2"
          >
            <Sparkles className="w-4 h-4 text-amber-300" />
            <span>{feedbackToast}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ÁREA DAS FOLHAS A4 */}
      <main
        ref={containerRef}
        className="flex-1 min-h-0 py-8 px-2 sm:px-6 flex flex-col items-center overflow-y-auto overscroll-contain space-y-8 select-text"
      >
        {pagesHtml.map((pageHtml, pIdx) => {
          const pageNumber = pIdx + 1;
          const isFirstPage = pIdx === 0;
          const sigs = getActiveSignaturesForPage(
            {
              incluir_assinatura_programa_certo: incluirAssinaturaProgramaCerto,
              paginas_assinatura_programa_certo: paginasProgramaCerto,
              incluir_assinatura_cordenacao: incluirAssinaturaCordenacao,
              paginas_assinatura_cordenacao: paginasCordenacao,
              incluir_campo_assinatura_aluno: incluirAssinaturaAluno,
              incluir_assinatura_aluno: incluirAssinaturaAluno,
              paginas_assinatura_aluno: paginasAluno,
            },
            pageNumber,
            totalPagesCount
          );

          const scaledW = Math.round(794 * scale);
          const scaledH = Math.round(1123 * scale);

          return (
            <motion.div
              key={pageNumber}
              initial={{ opacity: 0, y: 18, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.28, delay: Math.min(pIdx * 0.05, 0.15), ease: [0.22, 1, 0.36, 1] }}
              className="w-full flex flex-col items-center space-y-8"
            >
              {pIdx > 0 && (
                <div className="w-full max-w-[794px] flex items-center justify-between gap-3 py-1 select-none">
                  <div className="h-px bg-slate-300 flex-1 border-t border-dashed border-slate-400" />
                  <div className="flex items-center gap-2 bg-white px-3 py-1 rounded-full border border-slate-300 shadow-2xs">
                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-500 tabular-nums">
                      Página {pageNumber} • Início da Folha
                    </span>
                    {pagesHtml.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemovePage(pIdx)}
                        className="text-rose-500 hover:text-rose-700 p-0.5 rounded cursor-pointer transition-transform active:scale-90"
                        title="Remover esta folha extra"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                  <div className="h-px bg-slate-300 flex-1 border-t border-dashed border-slate-400" />
                </div>
              )}

              <div
                style={{
                  width: `${scaledW}px`,
                  height: `${scaledH}px`,
                  position: "relative",
                }}
                className="shrink-0 transition-shadow duration-300 shadow-2xl rounded-xs border border-slate-300 bg-white"
              >
                <div
                  className="bg-white text-zinc-900 p-8 sm:p-12 flex flex-col justify-between"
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
                  onClick={() => {
                    setActivePageIndex(pIdx);
                    editableRefs.current[pIdx]?.focus();
                  }}
                >
                  {/* TOPO DA FOLHA */}
                  <div className="flex-1 flex flex-col min-h-0">
                    <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-6 shrink-0 select-none">
                      <div className="flex items-center gap-3">
                        <img
                          src={LOGO_PROGRAMA_CERTO_BASE64 || "/logo-programa-certo.png"}
                          alt="Logo Gestão Cursos Programa Certo"
                          className="w-10 h-10 rounded-xl object-contain shadow-2xs border border-slate-200 shrink-0"
                        />
                        <div className="flex flex-col justify-center">
                          <h1 className="text-lg font-black text-slate-900 leading-none">
                            Gestão <span className="text-[#0b439c]">Cursos</span>
                          </h1>
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mt-0.5">
                            Programa Certo
                          </span>
                        </div>
                      </div>

                      <div className="px-3 py-1 bg-blue-50 border border-blue-200 rounded-lg text-[10px] font-black text-[#0b439c] uppercase tracking-wider">
                        {isFirstPage ? "DOCUMENTO OFICIAL" : `CONTINUAÇÃO • PÁG. ${pageNumber}`}
                      </div>
                    </div>

                    {/* CORPO EDITÁVEL HTML */}
                    <div className="w-full flex-1 flex flex-col min-h-0 relative overflow-y-auto overscroll-contain">
                      <div
                        ref={(el) => {
                          editableRefs.current[pIdx] = el;
                          if (el && !el.hasAttribute("data-mounted")) {
                            el.innerHTML = sanitizeDocumentHtml(pageHtml);
                            el.setAttribute("data-mounted", "true");
                          }
                        }}
                        data-page-index={pIdx}
                        contentEditable
                        suppressContentEditableWarning
                        onInput={(e) => {
                          const target = e.currentTarget;
                          handlePageHtmlInput(pIdx, target.innerHTML);
                          syncSelectionToolbarState();
                        }}
                        onFocus={() => {
                          setActivePageIndex(pIdx);
                          syncSelectionToolbarState();
                        }}
                        onKeyUp={syncSelectionToolbarState}
                        onMouseUp={syncSelectionToolbarState}
                        className="doc-editable-sheet w-full flex-1 min-h-[300px] outline-none select-text cursor-text"
                        style={{
                          minHeight: sigs.hasAny ? "580px" : "750px",
                        }}
                      />
                    </div>
                  </div>

                  {/* BASE DA FOLHA */}
                  <div className="mt-auto pt-4 shrink-0 select-none">
                    <AnimatePresence>
                      {sigs.hasAny && (
                        <motion.div
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: 8 }}
                          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                          className="border border-slate-300 rounded-xl p-4 bg-white mb-5 shadow-2xs"
                        >
                          <div className="text-[9px] font-black uppercase tracking-wider text-slate-400 mb-5 text-center">
                            HOMOLOGAÇÃO E ASSINATURAS INSTITUCIONAIS
                          </div>

                        <div className="flex items-end justify-between gap-6 w-full">
                          {sigs.hasProgramaCerto && (
                            <div className="flex-1 min-w-0 text-center flex flex-col items-center">
                              <div className="flex items-center justify-center gap-1.5 mb-2">
                                <img
                                  src={LOGO_PROGRAMA_CERTO_BASE64 || "/logo-programa-certo.png"}
                                  alt="Logo Gestão Cursos Programa Certo"
                                  className="w-5 h-5 rounded object-contain shrink-0"
                                />
                                <span className="text-xs font-black text-slate-900 truncate">
                                  Programa <span className="text-[#0b439c]">Certo</span>
                                </span>
                              </div>
                              <div className="w-full border-t border-slate-800 mb-1.5" />
                              <div className="text-xs font-extrabold text-slate-900 truncate w-full">
                                Gestor Responsável
                              </div>
                              <div className="text-[10px] text-slate-500 truncate w-full">
                                Administração Programa Certo
                              </div>
                            </div>
                          )}

                          {sigs.hasCordenacao && (
                            <div className="flex-1 min-w-0 text-center flex flex-col items-center">
                              <div className="h-7" />
                              <div className="w-full border-t border-slate-800 mb-1.5" />
                              <div className="text-xs font-extrabold text-slate-900 truncate w-full">
                                Data: ____ / ____ / ________
                              </div>
                              <div className="text-[10px] text-slate-500 truncate w-full">
                                Visto da Coordenação
                              </div>
                            </div>
                          )}

                          {sigs.hasAluno && (
                            <div className="flex-1 min-w-0 text-center flex flex-col items-center">
                              <div className="h-7" />
                              <div className="w-full border-t border-slate-800 mb-1.5" />
                              <div className="text-xs font-extrabold text-slate-900 truncate w-full">
                                Assinatura do Aluno
                              </div>
                              <div className="text-[10px] text-slate-500 truncate w-full">
                                Estudante / Responsável Legal
                              </div>
                            </div>
                          )}
                        </div>
                      </motion.div>
                    )}
                    </AnimatePresence>

                    <div className="border-t border-slate-200 pt-2.5 flex items-center justify-between text-[10px] text-slate-400 font-medium">
                      <div>
                        <strong className="text-slate-700 font-bold">Gestão Cursos Programa Certo</strong>
                      </div>
                      <div className="font-bold text-slate-600 tabular-nums">
                        {totalPagesCount > 1
                          ? `Página ${pageNumber} de ${totalPagesCount}`
                          : "Documento Oficial"}
                      </div>
                      <div className="tabular-nums">
                        Emitido em: {dataAtual} às {horaAtual}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          );
        })}

        {/* BOTÃO DE ADICIONAR NOVA FOLHA NO FINAL */}
        <div className="w-full max-w-[794px] flex justify-center py-6 select-none">
          <motion.button
            type="button"
            whileHover={{ y: -2, scale: 1.01 }}
            whileTap={{ scale: 0.97 }}
            onClick={handleAddNewPage}
            className="flex items-center gap-2 px-6 py-3 bg-white hover:bg-blue-50/70 text-[#0b439c] font-black text-xs sm:text-sm rounded-2xl border-2 border-dashed border-blue-200 hover:border-[#0b439c] shadow-xs hover:shadow-md transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4 text-[#0b439c]" />
            <span>Adicionar próxima folha, página {totalPagesCount + 1}</span>
          </motion.button>
        </div>
      </main>
    </motion.div>
  );
}
