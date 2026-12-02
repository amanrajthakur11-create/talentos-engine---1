/* =========================================================
   TalentOS — Segment 2: Client-Side Document Extractor
   Handles coordinate-sorted PDF extraction & deep DOCX XML
   ========================================================= */

(function initTalentOSExtractor() {
  const PDFJS_CDN = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
  const PDFJS_WORKER_CDN = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
  const JSZIP_CDN = "https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js";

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
      script.onerror = () => reject(new Error(`Network error loading parser library: ${src}`));
      document.head.appendChild(script);
    });
  }

  function normalizeWhitespace(raw) {
    return raw
      .replace(/\r\n/g, "\n")
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  function countWords(text) {
    const tokens = text.trim().split(/\s+/).filter(Boolean);
    return tokens.length;
  }

  /* ---------------------------------------------------------
     1. Coordinate-Sorted PDF Extraction
     Groups text items into visual lines (Y-tolerance) and
     sorts left-to-right (X) so multi-column PDFs stay readable.
     --------------------------------------------------------- */
  async function extractPdf(arrayBuffer) {
    await loadExternalScript(PDFJS_CDN);
    if (!window.pdfjsLib) {
      throw new Error("PDF parser failed to initialize. Check your internet connection and retry.");
    }
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_CDN;

    const loadingTask = window.pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) });
    const pdf = await loadingTask.promise;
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

      // Top-to-bottom visual order
      lines.sort((a, b) => b.y - a.y);

      const formattedLines = lines.map((line) => {
        // Left-to-right within each line
        line.items.sort((a, b) => a.x - b.x);
        return line.items.map((i) => i.str).join(" ");
      });

      pageTexts.push(formattedLines.join("\n"));
    }

    const rawText = normalizeWhitespace(pageTexts.join("\n\n"));

    if (rawText.length < 80) {
      throw new Error(
        "Scanned or image-only PDF detected (no selectable text found). Ask the candidate for a text-based PDF or .docx file."
      );
    }

    return {
      rawText,
      stats: {
        fileType: "PDF",
        pageCount: pdf.numPages,
        wordCount: countWords(rawText),
        charCount: rawText.length,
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
    const errNode = doc.querySelector("parsererror");
    if (errNode) {
      throw new Error("Corrupted DOCX XML structure detected.");
    }
    return doc;
  }

  async function extractDocx(arrayBuffer) {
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

    // Inspect Word headers (many candidates trap phone/email/LinkedIn here)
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
        "Contact or profile details found inside Word Document Header (legacy ATS parsers often skip headers—move into main body)."
      );
    }

    // Parse main body in exact reading order (paragraphs + tables)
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
    if (rawText.length < 80) {
      throw new Error("Could not extract readable text from this .docx file. Verify the document is not empty.");
    }

    return {
      rawText,
      stats: {
        fileType: "DOCX",
        pageCount: null,
        wordCount: countWords(rawText),
        charCount: rawText.length,
        hasTables,
        hasHeaderText,
        atsStructuralWarnings: warnings,
      },
    };
  }

  /* ---------------------------------------------------------
     Public API Attached to Window
     --------------------------------------------------------- */
  window.TalentOSExtractor = {
    async extractFromFile(file) {
      if (!file) throw new Error("No resume file selected.");
      const arrayBuffer = await file.arrayBuffer();
      const lower = file.name.toLowerCase();

      if (lower.endsWith(".pdf")) {
        return await extractPdf(arrayBuffer);
      }
      if (lower.endsWith(".docx")) {
        return await extractDocx(arrayBuffer);
      }
      throw new Error("Unsupported file type. Upload a .pdf or .docx file.");
    },
  };

  // Wire Stage 1 runner so you can test extraction immediately before Segment 3
  window.runTalentOSPipeline = async function () {
    const state = window.TalentOSState;
    const banner = document.getElementById("statusBanner");
    const pipeline = document.getElementById("pipelineSteps");
    const extractStep = pipeline?.querySelector('[data-step="extract"]');
    const reportSection = document.getElementById("reportSection");
    const rawDrawer = document.getElementById("rawTextDrawer");
    const rawTextContent = document.getElementById("rawTextContent");
    const btn = document.getElementById("analyzeBtn");
    const spinner = document.getElementById("btnSpinner");
    const btnLabel = document.getElementById("btnLabel");

    function setAlert(msg, type) {
      banner.textContent = msg;
      banner.className = `alert-banner alert-${type}`;
    }

    try {
      btn.disabled = true;
      spinner.classList.remove("hidden");
      btnLabel.textContent = "Extracting Document...";
      pipeline.classList.remove("hidden");
      extractStep.className = "pipe-step active";

      const result = await window.TalentOSExtractor.extractFromFile(state.selectedFile);
      state.extractedText = result.rawText;
      state.extractionStats = result.stats;

      extractStep.className = "pipe-step done";
      rawTextContent.textContent = result.rawText;
      reportSection.classList.remove("hidden");
      rawDrawer.open = true;

      const warnNote =
        result.stats.atsStructuralWarnings.length > 0
          ? ` | ${result.stats.atsStructuralWarnings.length} ATS warning(s) flagged`
          : " | Clean ATS structure";

      setAlert(
        `Stage 1 Complete: Extracted ${result.stats.wordCount} words (${result.stats.fileType}${warnNote}). Ready for Segment 3 AI Audit.`,
        "success"
      );
    } catch (err) {
      extractStep.className = "pipe-step";
      setAlert(err.message || "Extraction failed.", "error");
    } finally {
      btn.disabled = false;
      spinner.classList.add("hidden");
      btnLabel.textContent = "Run Epistemic Resume Audit";
    }
  };
})();
