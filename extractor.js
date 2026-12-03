/* =========================================================
   TalentOS V3.0 — Zero-Dependency Forensic Document Extractor
   Parses .docx (native ZIP + WordXML) and .pdf (stream + Flate
   + Vision OCR fallback), auto-extracts candidate contacts,
   career timeline cues, page count, and ATS parse health.
   ========================================================= */

(function initTalentOSExtractor() {
  "use strict";

  const TEXT_DECODER_UTF8 = new TextDecoder("utf-8", { fatal: false });
  const TEXT_DECODER_LATIN = new TextDecoder("iso-8859-1", { fatal: false });

  /* ---------------------------------------------------------
     1. Native Decompression Helpers (Zero External Libraries)
     --------------------------------------------------------- */
  async function inflateBytes(compressedBytes, format = "deflate-raw") {
    if (typeof DecompressionStream === "undefined") {
      throw new Error("Browser DecompressionStream API unavailable.");
    }
    const ds = new DecompressionStream(format);
    const writer = ds.writable.getWriter();
    writer.write(compressedBytes);
    writer.close();

    const reader = ds.readable.getReader();
    const chunks = [];
    let totalLen = 0;

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        totalLen += value.byteLength;
      }
    }

    const out = new Uint8Array(totalLen);
    let offset = 0;
    for (const chunk of chunks) {
      out.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return out;
  }

  /* ---------------------------------------------------------
     2. Pure-JS DOCX Extractor (Central Directory + WordXML)
     --------------------------------------------------------- */
  function readUint16LE(view, offset) {
    return view.getUint16(offset, true);
  }

  function readUint32LE(view, offset) {
    return view.getUint32(offset, true);
  }

  function parseWordXmlText(xmlString) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(xmlString, "application/xml");
    const paragraphs = Array.from(doc.getElementsByTagName("w:p"));
    const lines = [];

    for (const p of paragraphs) {
      const runs = Array.from(p.getElementsByTagName("w:t"));
      const tabs = p.getElementsByTagName("w:tab").length;
      let line = "";
      for (const r of runs) {
        line += r.textContent || "";
      }
      if (tabs > 0 && line.includes("  ")) {
        line = line.replace(/\s{2,}/g, " | ");
      }
      const cleaned = line.replace(/\s+/g, " ").trim();
      if (cleaned) lines.push(cleaned);
    }

    return lines.join("\n");
  }

  async function extractDocxFromBuffer(arrayBuffer) {
    const bytes = new Uint8Array(arrayBuffer);
    const view = new DataView(arrayBuffer);

    // Find End of Central Directory (0x06054b50) scanning backwards
    let eocdOffset = -1;
    const minSearch = Math.max(0, bytes.length - 65558);
    for (let i = bytes.length - 22; i >= minSearch; i--) {
      if (readUint32LE(view, i) === 0x06054b50) {
        eocdOffset = i;
        break;
      }
    }

    if (eocdOffset === -1) {
      throw new Error("Invalid DOCX archive structure.");
    }

    const totalEntries = readUint16LE(view, eocdOffset + 10);
    const cdOffset = readUint32LE(view, eocdOffset + 16);

    const targetXmlFiles = new Map();
    let ptr = cdOffset;

    for (let i = 0; i < totalEntries && ptr + 46 <= bytes.length; i++) {
      if (readUint32LE(view, ptr) !== 0x02014b50) break;

      const compression = readUint16LE(view, ptr + 10);
      const compressedSize = readUint32LE(view, ptr + 20);
      const fileNameLen = readUint16LE(view, ptr + 28);
      const extraLen = readUint16LE(view, ptr + 30);
      const commentLen = readUint16LE(view, ptr + 32);
      const localHeaderOffset = readUint32LE(view, ptr + 42);

      const nameBytes = bytes.slice(ptr + 46, ptr + 46 + fileNameLen);
      const entryName = TEXT_DECODER_UTF8.decode(nameBytes);

      if (
        entryName === "word/document.xml" ||
        /^word\/header\d+\.xml$/i.test(entryName) ||
        /^word\/footer\d+\.xml$/i.test(entryName)
      ) {
        targetXmlFiles.set(entryName, {
          compression,
          compressedSize,
          localHeaderOffset,
        });
      }

      ptr += 46 + fileNameLen + extraLen + commentLen;
    }

    if (!targetXmlFiles.has("word/document.xml")) {
      throw new Error("Could not locate document body inside DOCX file.");
    }

    const orderedKeys = [
      ...Array.from(targetXmlFiles.keys()).filter((k) => k.startsWith("word/header")),
      "word/document.xml",
      ...Array.from(targetXmlFiles.keys()).filter((k) => k.startsWith("word/footer")),
    ];

    const sections = [];
    for (const key of orderedKeys) {
      const meta = targetXmlFiles.get(key);
      const lh = meta.localHeaderOffset;
      if (lh + 30 > bytes.length || readUint32LE(view, lh) !== 0x04034b50) continue;

      const lhNameLen = readUint16LE(view, lh + 26);
      const lhExtraLen = readUint16LE(view, lh + 28);
      const dataStart = lh + 30 + lhNameLen + lhExtraLen;
      const slice = bytes.slice(dataStart, dataStart + meta.compressedSize);

      let xmlBytes;
      if (meta.compression === 0) {
        xmlBytes = slice;
      } else if (meta.compression === 8) {
        xmlBytes = await inflateBytes(slice, "deflate-raw");
      } else {
        continue;
      }

      const xmlStr = TEXT_DECODER_UTF8.decode(xmlBytes);
      const parsedText = parseWordXmlText(xmlStr);
      if (parsedText) sections.push(parsedText);
    }

    const combinedText = sections.join("\n\n").trim();
    const estimatedPages = Math.max(1, Math.ceil(combinedText.split(/\s+/).length / 420));
    return {
      text: combinedText,
      pageCount: estimatedPages,
      isScanned: false,
      extractionMethod: "docx-xml",
    };
  }

  /* ---------------------------------------------------------
     3. Pure-JS PDF Stream Extractor + Vision OCR Fallback
     --------------------------------------------------------- */
  function decodePdfLiteralString(raw) {
    let out = "";
    for (let i = 0; i < raw.length; i++) {
      const ch = raw[i];
      if (ch === "\\" && i + 1 < raw.length) {
        const next = raw[i + 1];
        if (next === "n") {
          out += "\n";
          i++;
        } else if (next === "r") {
          out += "\r";
          i++;
        } else if (next === "t") {
          out += "\t";
          i++;
        } else if (next === "(" || next === ")" || next === "\\") {
          out += next;
          i++;
        } else if (/[0-7]/.test(next)) {
          const octMatch = raw.slice(i + 1, i + 4).match(/^[0-7]{1,3}/);
          if (octMatch) {
            out += String.fromCharCode(parseInt(octMatch[0], 8));
            i += octMatch[0].length;
          }
        } else {
          out += next;
          i++;
        }
      } else {
        out += ch;
      }
    }
    return out;
  }

  function decodePdfHexString(hex) {
    const clean = hex.replace(/\s+/g, "");
    if (!clean) return "";
    if (clean.startsWith("FEFF") || clean.startsWith("feff")) {
      let u16 = "";
      for (let i = 4; i + 3 < clean.length; i += 4) {
        const code = parseInt(clean.slice(i, i + 4), 16);
        if (!Number.isNaN(code) && code >= 32) u16 += String.fromCharCode(code);
      }
      return u16;
    }
    let ascii = "";
    for (let i = 0; i + 1 < clean.length; i += 2) {
      const code = parseInt(clean.slice(i, i + 2), 16);
      if (!Number.isNaN(code) && code >= 32 && code <= 126) {
        ascii += String.fromCharCode(code);
      }
    }
    return ascii;
  }

  function extractTextOperatorsFromStream(content) {
    const fragments = [];
    const btBlocks = content.match(/BT[\s\S]*?ET/g) || [content];

    for (const block of btBlocks) {
      let blockLine = "";
      const tokenRegex = /\((?:\\.|[^\\()])*\)\s*(?:Tj|'|")|\[(?:[\s\S]*?)\]\s*TJ|<[0-9A-Fa-f\s]+>\s*Tj/g;
      let match;

      while ((match = tokenRegex.exec(block)) !== null) {
        const token = match[0];
        if (token.endsWith("TJ")) {
          const inner = token.slice(1, token.lastIndexOf("]"));
          const parts = inner.match(/\((?:\\.|[^\\()])*\)|<[0-9A-Fa-f\s]+>|-?\d+(?:\.\d+)?/g) || [];
          for (const part of parts) {
            if (part.startsWith("(")) {
              blockLine += decodePdfLiteralString(part.slice(1, -1));
            } else if (part.startsWith("<")) {
              blockLine += decodePdfHexString(part.slice(1, -1));
            } else {
              const kern = parseFloat(part);
              if (!Number.isNaN(kern) && kern < -140) {
                blockLine += " ";
              }
            }
          }
        } else if (token.startsWith("(")) {
          const closeIdx = token.lastIndexOf(")");
          blockLine += decodePdfLiteralString(token.slice(1, closeIdx));
          if (token.endsWith("'") || token.endsWith('"')) {
            blockLine += "\n";
          }
        } else if (token.startsWith("<")) {
          const closeIdx = token.lastIndexOf(">");
          blockLine += decodePdfHexString(token.slice(1, closeIdx));
        }
      }

      const cleaned = blockLine
        .replace(/[^\x09\x0A\x0D\x20-\x7E\u00A0-\u024F]/g, " ")
        .replace(/[ \t]{2,}/g, " ")
        .trim();
      if (cleaned) fragments.push(cleaned);
    }

    return fragments.join("\n");
  }

  function arrayBufferToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    let binary = "";
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      const slice = bytes.subarray(i, i + chunkSize);
      binary += String.fromCharCode.apply(null, slice);
    }
    return btoa(binary);
  }

  async function requestServerVisionFallback(file, arrayBuffer) {
    const base64 = arrayBufferToBase64(arrayBuffer);
    const endpoints = ["/api/extract-pdf", "/api/vision"];

    for (const url of endpoints) {
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fileName: file.name,
            mimeType: file.type || "application/pdf",
            base64Data: base64,
            pdfBase64: base64,
          }),
        });
        if (!res.ok) continue;
        const data = await res.json().catch(() => ({}));
        const extracted = data.text || data.extractedText || data.resumeText || "";
        if (extracted && extracted.trim().length >= 80) {
          return extracted.trim();
        }
      } catch (_) {
        // Try next available endpoint
      }
    }
    return "";
  }

  async function extractPdfFromBuffer(file, arrayBuffer) {
    const bytes = new Uint8Array(arrayBuffer);
    const latin = TEXT_DECODER_LATIN.decode(bytes);

    const pageMatches = latin.match(/\/Type\s*\/Page\b(?!s)/g);
    const pageCount = pageMatches ? Math.max(1, pageMatches.length) : 1;

    const extractedChunks = [];
    let searchPos = 0;

    while (searchPos < latin.length) {
      const streamIdx = latin.indexOf("stream", searchPos);
      if (streamIdx === -1) break;

      const dictStart = Math.max(0, streamIdx - 420);
      const dictWindow = latin.slice(dictStart, streamIdx);
      const isFlate = /\/FlateDecode\b/.test(dictWindow);
      const isImage = /\/Subtype\s*\/Image\b/.test(dictWindow);

      let dataStart = streamIdx + 6;
      if (bytes[dataStart] === 0x0d && bytes[dataStart + 1] === 0x0a) {
        dataStart += 2;
      } else if (bytes[dataStart] === 0x0a || bytes[dataStart] === 0x0d) {
        dataStart += 1;
      }

      const endStreamIdx = latin.indexOf("endstream", dataStart);
      if (endStreamIdx === -1) break;

      if (!isImage && endStreamIdx > dataStart) {
        const rawSlice = bytes.slice(dataStart, endStreamIdx);
        let decodedStream = "";

        if (isFlate) {
          try {
            const inflated = await inflateBytes(rawSlice, "deflate");
            decodedStream = TEXT_DECODER_LATIN.decode(inflated);
          } catch (_) {
            try {
              if (rawSlice.length > 2) {
                const inflatedRaw = await inflateBytes(rawSlice.slice(2), "deflate-raw");
                decodedStream = TEXT_DECODER_LATIN.decode(inflatedRaw);
              }
            } catch (_) {}
          }
        } else {
          decodedStream = TEXT_DECODER_LATIN.decode(rawSlice);
        }

        if (decodedStream && (decodedStream.includes("Tj") || decodedStream.includes("TJ"))) {
          const textPiece = extractTextOperatorsFromStream(decodedStream);
          if (textPiece) extractedChunks.push(textPiece);
        }
      }

      searchPos = endStreamIdx + 9;
    }

    let combinedText = extractedChunks
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();

    const wordCount = combinedText ? combinedText.split(/\s+/).length : 0;
    let isScanned = false;
    let extractionMethod = "pdf-stream";

    // If PDF is Canva/image-based (< 65 selectable words), try server Vision OCR
    if (wordCount < 65) {
      isScanned = true;
      const visionText = await requestServerVisionFallback(file, arrayBuffer);
      if (visionText) {
        combinedText = visionText;
        extractionMethod = "pdf-vision-ocr";
      }
    }

    return {
      text: combinedText,
      pageCount,
      isScanned,
      extractionMethod,
    };
  }

  /* ---------------------------------------------------------
     4. Automatic Candidate Metadata & ATS Health Extraction
     --------------------------------------------------------- */
  function extractMetadata(rawText, fileInfo = {}) {
    const text = String(rawText || "").trim();
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    // Email
    const emailMatch = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
    const email = emailMatch ? emailMatch[0] : "";

    // Phone (India +91, US/Global formats)
    const phoneMatch = text.match(
      /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{2,5}\)?[\s.-]?)?\d{3,5}[\s.-]?\d{4,6}/
    );
    let phone = "";
    if (phoneMatch) {
      const digits = phoneMatch[0].replace(/\D/g, "");
      if (digits.length >= 10 && digits.length <= 14 && !/^(19|20)\d{2}/.test(digits)) {
        phone = phoneMatch[0].trim();
      }
    }

    // LinkedIn & Portfolio URLs
    const linkedinMatch = text.match(/(?:https?:\/\/)?(?:www\.)?linkedin\.com\/in\/[a-zA-Z0-9_-]+\/?/i);
    const linkedin = linkedinMatch ? linkedinMatch[0] : "";

    const urlMatches = text.match(/https?:\/\/[^\s)>\]]+/gi) || [];
    const portfolio =
      urlMatches.find((u) => !/linkedin\.com/i.test(u)) || "";

    // Candidate Name heuristic from top lines
    const sectionStopWords =
      /^(resume|curriculum vitae|cv|summary|profile|objective|experience|work experience|education|skills|contact|projects|certifications)$/i;
    let fullName = "";

    for (const line of lines.slice(0, 7)) {
      const candidateLine = line.split(/[|•·]/)[0].trim();
      if (
        candidateLine.length >= 3 &&
        candidateLine.length <= 46 &&
        !candidateLine.includes("@") &&
        !/\d{4,}/.test(candidateLine) &&
        !sectionStopWords.test(candidateLine) &&
        /^[A-Za-z][A-Za-z .'-]+$/.test(candidateLine)
      ) {
        const words = candidateLine.split(/\s+/);
        if (words.length >= 2 && words.length <= 5) {
          fullName = candidateLine;
          break;
        }
      }
    }

    if (!fullName && fileInfo.fileName) {
      fullName = fileInfo.fileName
        .replace(/\.[^.]+$/, "")
        .replace(/[_-]+/g, " ")
        .replace(/\b(resume|cv|final|updated|latest|202\d)\b/gi, "")
        .replace(/\s+/g, " ")
        .trim();
    }

    const words = text ? text.split(/\s+/).filter(Boolean) : [];
    const wordCount = words.length;
    const pageCount = fileInfo.pageCount || Math.max(1, Math.ceil(wordCount / 420));

    // ATS Parse Health Assessment
    const warnings = [];
    if (!email) warnings.push("Email address not clearly detected in selectable text");
    if (!phone) warnings.push("Phone number not clearly detected");
    if (fileInfo.isScanned && wordCount < 65) {
      warnings.push("Image/Canva PDF detected — paste text if any section looks incomplete");
    }

    const atsHealth =
      wordCount >= 120 && email
        ? "Clean ATS Text"
        : wordCount >= 65
        ? "Partial Text Extracted"
        : "Low Text Density (Check Paste Tab)";

    return {
      fullName: fullName || "Candidate",
      email,
      phone,
      linkedin,
      portfolio,
      wordCount,
      pageCount,
      atsHealth,
      warnings,
      fileName: fileInfo.fileName || "pasted_resume.txt",
      extractionMethod: fileInfo.extractionMethod || "text",
    };
  }

  /* ---------------------------------------------------------
     5. Pre-Flight UI Card Renderer (#intakePreflightCard)
     --------------------------------------------------------- */
  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderPreflightBadge(containerEl, meta) {
    if (!containerEl || !meta) return;

    const pills = [
      `<span class="preflight-pill">${escapeHtml(meta.atsHealth)}</span>`,
      `<span class="preflight-pill">${meta.pageCount} ${meta.pageCount === 1 ? "Page" : "Pages"} · ${meta.wordCount} Words</span>`,
    ];

    if (meta.fullName && meta.fullName !== "Candidate") {
      pills.push(`<span class="preflight-pill">Detected: ${escapeHtml(meta.fullName)}</span>`);
    }
    if (meta.email) {
      pills.push(`<span class="preflight-pill">${escapeHtml(meta.email)}</span>`);
    }
    if (meta.phone) {
      pills.push(`<span class="preflight-pill">${escapeHtml(meta.phone)}</span>`);
    }

    containerEl.innerHTML = pills.join("");
    containerEl.classList.remove("hidden");
  }

  /* ---------------------------------------------------------
     6. Main Public Entry Points
     --------------------------------------------------------- */
  async function extractFromFile(file, options = {}) {
    if (!file) {
      throw new Error("No resume file provided.");
    }

    const lower = file.name.toLowerCase();
    const arrayBuffer = await file.arrayBuffer();

    let parsed;
    if (lower.endsWith(".docx")) {
      parsed = await extractDocxFromBuffer(arrayBuffer);
    } else if (lower.endsWith(".pdf")) {
      parsed = await extractPdfFromBuffer(file, arrayBuffer);
    } else {
      const plain = TEXT_DECODER_UTF8.decode(new Uint8Array(arrayBuffer)).trim();
      parsed = {
        text: plain,
        pageCount: 1,
        isScanned: false,
        extractionMethod: "plain-text",
      };
    }

    const meta = extractMetadata(parsed.text, {
      fileName: file.name,
      pageCount: parsed.pageCount,
      isScanned: parsed.isScanned,
      extractionMethod: parsed.extractionMethod,
    });

    if (options.preflightEl) {
      renderPreflightBadge(options.preflightEl, meta);
    }

    if (!parsed.text || parsed.text.trim().length < 50) {
      throw new Error(
        "This PDF appears to be an image-only scan or Canva export without selectable text. Switch to 'Paste Resume Text' and paste your resume directly."
      );
    }

    return {
      text: parsed.text.trim(),
      rawText: parsed.text.trim(),
      meta,
      pageCount: meta.pageCount,
      wordCount: meta.wordCount,
      isScanned: parsed.isScanned,
    };
  }

  window.TalentOSExtractor = {
    extractFromFile,
    extract: extractFromFile,
    parseFile: extractFromFile,
    extractMetadata,
    renderPreflightBadge,
  };

  window.extractResumeText = async function extractResumeText(file) {
    const result = await extractFromFile(file);
    return result.text;
  };
})();
