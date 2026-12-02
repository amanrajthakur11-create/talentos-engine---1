/* =========================================================
   TalentOS V2.0 — Segment 2: Bulletproof Document Extractor
   - Coordinate-sorted PDF extraction with CSP worker fallback
   - Automatic Canva / Scanned PDF Base64 Vision fallback
   - Deep DOCX XML extraction (headers + body + tables)
   - Unified raw pasted text extractor for Admin & Intake
   ========================================================= */

(function initTalentOSExtractor() {
  const PDFJS_CDN = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
  const PDFJS_WORKER_CDN = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
  const JSZIP_CDN = "https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js";
  const MAX_VISION_PDF_BYTES = 3.2 * 1024 * 1024; // Keeps Base64 payload safely under Vercel's 4.5 MB limit

  const loadedScripts = new Set();

  function loadExternalScript(src) {
    if (loadedScripts.has(src)) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[src="${src}"]`);
      if (existing) {
        loadedScripts.add(src);
        resolve();
        return;
      }
      const script = document.createElement("script");
      script.src = src;
      script.async = true;
      script.onload = () => {
        loadedScripts.add(src);
        resolve();
      };
      script.onerror = () => reject(new Error(`Network error loading document parser: ${src}`));
      document.head.appendChild(script);
    });
  }

  function normalizeWhitespace(raw) {
    return String(raw || "")
      .replace(/\r\n/g, "\n")
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  function countWords(text) {
    return String(text || "")
      .trim()
      .split(/\s+/)
      .filter(Boolean).length;
  }

  /* ---------------------------------------------------------
     Safe Chunked ArrayBuffer -> Base64 Converter (Mobile-Safe)
     --------------------------------------------------------- */
  function arrayBufferToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    const chunkSize = 0x8000; // 32 KB chunks prevent call stack overflow on mobile
    const chunks = [];
    for (let i = 0; i < bytes.length; i += chunkSize) {
      const sub = bytes.subarray(i, i + chunkSize);
      chunks.push(String.fromCharCode.apply(null, sub));
    }
    return btoa(chunks.join(""));
  }

  /* ---------------------------------------------------------
     1. PDF Extraction (Coordinate-Sorted + Vision Fallback)
     --------------------------------------------------------- */
  async function loadPdfDocument(arrayBuffer) {
    await loadExternalScript(PDFJS_CDN);
    if (!window.pdfjsLib) {
      throw new Error("PDF parser failed to initialize. Check your internet connection and retry.");
    }

    try {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_CDN;
      const task = window.pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) });
      return await task.promise;
    } catch {
      // Fallback for strict mobile browsers blocking cross-origin workers
      const fallbackTask = window.pdfjsLib.getDocument({
        data: new Uint8Array(arrayBuffer),
        disableWorker: true,
      });
      return await fallbackTask.promise;
    }
  }

  async function extractPdf(arrayBuffer, fileName) {
    const pdf = await loadPdfDocument(arrayBuffer);
    const pageTexts = [];
    const warnings = [];

    if (pdf.numPages > 3) {
      warnings.push(`Resume spans ${pdf.numPages} pages (global remote standard is 1–2 pages).`);
    }

    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const content = await page.getTextContent();
      const lines = [];
      const Y_TOLERANCE = 3.5;

      for (const item of content.items) {
        const str = (item.str || "").trim();
        if (!str) continue;
        const x = item.transform[4];
        const y = item.transform[5];

        let targetLine = lines.find((line) => Math.abs(line.y - y) <= Y_TOLERANCE);
        if (!targetLine) {
          targetLine = { y, items: [] };
          lines.push(targetLine);
        }
        targetLine.items.push({ x, str });
      }

      lines.sort((a, b) => b.y - a.y);

      const formattedLines = lines.map((line) => {
        line.items.sort((a, b) => a.x - b.x);
        return line.items.map((i) => i.str).join(" ");
      });

      pageTexts.push(formattedLines.join("\n"));
    }

    const rawText = normalizeWhitespace(pageTexts.join("\n\n"));
    const charsPerPage = pdf.numPages > 0 ? rawText.length / pdf.numPages : 0;

    // Detect Canva / Flattened / Scanned Image PDFs
    if (rawText.length < 100 || charsPerPage < 50) {
      if (arrayBuffer.byteLength > MAX_VISION_PDF_BYTES) {
        throw new Error(
          "Scanned or Canva image-based PDF exceeds 3.2 MB vision limit. Compress the PDF under 3 MB or paste the resume text instead."
        );
      }

      warnings.unshift(
        "Image-based or flattened Canva PDF detected — standard recruiter ATS software cannot extract selectable text from this file (export as a text-based PDF or DOCX)."
      );

      return {
        mode: "vision_pdf",
        mimeType: "application/pdf",
        base64Data: arrayBufferToBase64(arrayBuffer),
        fileName,
        rawText: "[Scanned / Canva Image PDF — processed via Gemini Multimodal Vision OCR]",
        stats: {
          fileType: "PDF (Vision OCR)",
          pageCount: pdf.numPages,
          wordCount: 0,
          charCount: 0,
          isVisionFallback: true,
          hasTables: false,
          hasHeaderText: false,
          atsStructuralWarnings: warnings,
        },
      };
    }

    return {
      mode: "text",
      fileName,
      rawText,
      stats: {
        fileType: "PDF",
        pageCount: pdf.numPages,
        wordCount: countWords(rawText),
        charCount: rawText.length,
        isVisionFallback: false,
        hasTables: false,
        hasHeaderText: false,
        atsStructuralWarnings: warnings,
      },
    };
  }

  /* ---------------------------------------------------------
     2. Deep DOCX XML Extraction (Headers + Body + Tables)
     --------------------------------------------------------- */
  function extractParagraphText(pNode) {
    const parts = [];
    const walker = document.createTreeWalker(pNode, NodeFilter.SHOW_ELEMENT, null);
    let node = walker.nextNode();
    while (node) {
      const local = node.localName;
      if (local === "t") {
        parts.push(node.textContent || "");
      } else if (local === "tab") {
        parts.push("  ");
      } else if (local === "br") {
        parts.push("\n");
      }
      node = walker.nextNode();
    }
    return parts.join("").trim();
  }

  function parseXmlString(xmlString) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(xmlString, "application/xml");
    if (doc.querySelector("parsererror")) {
      throw new Error("Corrupted DOCX XML structure detected.");
    }
    return doc;
  }

  async function extractDocx(arrayBuffer, fileName) {
    await loadExternalScript(JSZIP_CDN);
    if (!window.JSZip) {
      throw new Error("DOCX parser failed to initialize. Check your internet connection and retry.");
    }

    const zip = await window.JSZip.loadAsync(arrayBuffer);
    const mainDocFile = zip.file("word/document.xml");
    if (!mainDocFile) {
      throw new Error("Invalid .docx file: missing main document content.");
    }

    const chunks = [];
    const warnings = [];
    let hasHeaderText = false;
    let hasTables = false;

    const headerPaths = Object.keys(zip.files)
      .filter((path) => /^word\/header\d+\.xml$/i.test(path))
      .sort();

    for (const hPath of headerPaths) {
      const xmlStr = await zip.file(hPath).async("string");
      const xmlDoc = parseXmlString(xmlStr);
      const paragraphs = Array.from(xmlDoc.getElementsByTagName("*")).filter(
        (el) => el.localName === "p"
      );
      const headerLines = paragraphs.map(extractParagraphText).filter(Boolean);
      if (headerLines.length > 0) {
        hasHeaderText = true;
        chunks.push("[Document Header]\n" + headerLines.join(" | "));
      }
    }

    if (hasHeaderText) {
      warnings.push(
        "Contact or profile details found inside Word Document Header (legacy ATS parsers often skip headers — move into main body)."
      );
    }

    const mainXmlStr = await mainDocFile.async("string");
    const mainXmlDoc = parseXmlString(mainXmlStr);
    const bodyEl = Array.from(mainXmlDoc.getElementsByTagName("*")).find(
      (el) => el.localName === "body"
    );

    if (bodyEl) {
      for (const child of Array.from(bodyEl.children)) {
        if (child.localName === "p") {
          const text = extractParagraphText(child);
          if (text) chunks.push(text);
        } else if (child.localName === "tbl") {
          hasTables = true;
          const rows = Array.from(child.getElementsByTagName("*")).filter(
            (el) => el.localName === "tr"
          );
          for (const row of rows) {
            const cells = Array.from(row.children).filter((el) => el.localName === "tc");
            const cellTexts = cells
              .map((cell) => {
                const cellParas = Array.from(cell.getElementsByTagName("*")).filter(
                  (el) => el.localName === "p"
                );
                return cellParas.map(extractParagraphText).filter(Boolean).join(" / ");
              })
              .filter(Boolean);
            if (cellTexts.length > 0) {
              chunks.push(cellTexts.join(" | "));
            }
          }
        }
      }
    }

    if (hasTables) {
      warnings.push(
        "Word table layout detected (multi-column tables can scramble field mapping in older ATS systems)."
      );
    }

    const rawText = normalizeWhitespace(chunks.join("\n"));
    if (rawText.length < 100) {
      throw new Error("Could not extract readable text from this .docx file. Verify it is not empty.");
    }

    return {
      mode: "text",
      fileName,
      rawText,
      stats: {
        fileType: "DOCX",
        pageCount: null,
        wordCount: countWords(rawText),
        charCount: rawText.length,
        isVisionFallback: false,
        hasTables,
        hasHeaderText,
        atsStructuralWarnings: warnings,
      },
    };
  }

  /* ---------------------------------------------------------
     3. Pasted Raw Text Extraction
     --------------------------------------------------------- */
  function extractFromText(pastedString) {
    const rawText = normalizeWhitespace(pastedString);
    if (rawText.length < 120) {
      throw new Error("Pasted resume text is too short (minimum 120 characters required).");
    }

    return {
      mode: "text",
      fileName: "Pasted_Resume.txt",
      rawText,
      stats: {
        fileType: "Pasted Text",
        pageCount: null,
        wordCount: countWords(rawText),
        charCount: rawText.length,
        isVisionFallback: false,
        hasTables: false,
        hasHeaderText: false,
        atsStructuralWarnings: [],
      },
    };
  }

  /* ---------------------------------------------------------
     4. Public API Attached to Window
     --------------------------------------------------------- */
  window.TalentOSExtractor = {
    async extractFromFile(file) {
      if (!file) throw new Error("No resume file selected.");
      const arrayBuffer = await file.arrayBuffer();
      const lower = file.name.toLowerCase();

      if (lower.endsWith(".pdf")) {
        return await extractPdf(arrayBuffer, file.name);
      }
      if (lower.endsWith(".docx")) {
        return await extractDocx(arrayBuffer, file.name);
      }
      throw new Error("Unsupported file type. Upload a .pdf or .docx file.");
    },

    extractFromText,

    async extractAdminInput() {
      const state = window.TalentOSState || {};
      if (state.inputMode === "text") {
        return extractFromText(state.pastedText || "");
      }
      return await this.extractFromFile(state.selectedFile);
    },

    async extractIntakeInput() {
      const state = window.TalentOSState || {};
      if (state.intakeInputMode === "text") {
        const textVal = document.getElementById("intakePasteInput")?.value || "";
        return extractFromText(textVal);
      }
      if (!state.intakeFile) {
        throw new Error("Please upload your resume (.pdf or .docx) or paste your resume text.");
      }
      return await this.extractFromFile(state.intakeFile);
    },
  };
})();
