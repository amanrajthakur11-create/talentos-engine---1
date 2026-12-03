/* =========================================================
   TalentOS V3.1 — Flagship Human-Mind Resume Studio & Exporters
   - Executive Living Paper Canvas with Direct Inline Editing
   - Live Undo Stack + 1-Tap Bullet Micro-Polishers (Shorten,
     Plain-English, Add Bullet, Revert to Original, Delete)
   - Copy by Segment (Summary, Metrics, Skills, Each Role, All)
   - Truth-Diff Proof Mode & Human Voice / Psychometric Telemetry
   - Pocket Interview Defense Shield Drawer
   - Zero-Dependency Genuine Binary .DOCX & Multi-Page .PDF Writers
   ========================================================= */

(function initTalentOSResumeStudio() {
  "use strict";

  let activeResume = null;
  let activeContext = null;
  let truthDiffEnabled = false;
  let undoStack = [];
  let activeBulletId = null;

  /* ---------------------------------------------------------
     1. Security, Cloning & Undo History Helpers
     --------------------------------------------------------- */
  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function cloneState(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function pushUndoSnapshot() {
    if (!activeResume) return;
    undoStack.push(cloneState(activeResume));
    if (undoStack.length > 25) undoStack.shift();
    updateUndoButtonState();
  }

  function updateUndoButtonState() {
    const btn = document.getElementById("studioUndoBtn");
    if (!btn) return;
    btn.disabled = undoStack.length === 0;
    btn.textContent = undoStack.length > 0 ? `Undo (${undoStack.length})` : "Undo";
  }

  function syncStateToEngine() {
    if (window.TalentOSAIEngine && typeof window.TalentOSAIEngine.getState === "function") {
      const st = window.TalentOSAIEngine.getState();
      st.builtResume = activeResume;
      try {
        sessionStorage.setItem("talentos_active_session_v3", JSON.stringify(st));
      } catch (_) {}
    }
  }

  async function copyTextWithFeedback(text, btnEl, defaultLabel = "Copy") {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
    } catch (_) {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    if (btnEl) {
      const orig = btnEl.textContent;
      btnEl.textContent = "Copied ✓";
      setTimeout(() => {
        btnEl.textContent = orig || defaultLabel;
      }, 1600);
    }
  }

  /* ---------------------------------------------------------
     2. Plain-Text Formatters (For Segment Copy & Full Copy)
     --------------------------------------------------------- */
  function formatHeaderPlain(header) {
    if (!header) return "";
    const contactParts = [
      header.location,
      header.phone,
      header.email,
      header.linkedin,
      header.portfolio,
    ].filter(Boolean);
    return [header.fullName, header.targetHeadline, contactParts.join(" | ")]
      .filter(Boolean)
      .join("\n");
  }

  function formatRolePlain(role) {
    if (!role) return "";
    const topLine = [role.title, role.company].filter(Boolean).join(" — ");
    const subLine = [role.location, role.dates].filter(Boolean).join(" | ");
    const bullets = (role.bullets || []).map((b) => `• ${b.text}`).join("\n");
    return [topLine, subLine, bullets].filter(Boolean).join("\n");
  }

  function formatSectionPlain(sec) {
    if (!sec) return "";
    const lines = [sec.title.toUpperCase()];
    if (Array.isArray(sec.roles) && sec.roles.length > 0) {
      lines.push(sec.roles.map(formatRolePlain).join("\n\n"));
    } else if (Array.isArray(sec.bullets) && sec.bullets.length > 0) {
      lines.push(sec.bullets.map((b) => `• ${b.text}`).join("\n"));
    } else if (sec.content) {
      lines.push(sec.content);
    }
    return lines.filter(Boolean).join("\n");
  }

  function formatFullResumePlain(resume) {
    if (!resume) return "";
    const blocks = [];
    blocks.push(formatHeaderPlain(resume.header));
    if (resume.summary) {
      blocks.push(`PROFESSIONAL SUMMARY\n${resume.summary}`);
    }
    for (const sec of resume.sections || []) {
      blocks.push(formatSectionPlain(sec));
    }
    return blocks.filter(Boolean).join("\n\n");
  }

  /* ---------------------------------------------------------
     3. Zero-Dependency Genuine Binary .DOCX Generator (OpenXML)
     --------------------------------------------------------- */
  function xmlEscape(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");
  }

  const CRC_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) {
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
      table[i] = c >>> 0;
    }
    return table;
  })();

  function crc32Bytes(uint8Arr) {
    let crc = 0xffffffff;
    for (let i = 0; i < uint8Arr.length; i++) {
      crc = CRC_TABLE[(crc ^ uint8Arr[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function buildZipBlob(filesMap) {
    const encoder = new TextEncoder();
    const entries = [];
    let offset = 0;

    for (const [name, contentStr] of Object.entries(filesMap)) {
      const nameBytes = encoder.encode(name);
      const dataBytes = encoder.encode(contentStr);
      const crc = crc32Bytes(dataBytes);

      const localHeader = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(localHeader.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true); // UTF-8 flag
      lv.setUint16(8, 0, true); // Store (no compression)
      lv.setUint16(10, 0, true);
      lv.setUint16(12, 0, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, dataBytes.length, true);
      lv.setUint32(22, dataBytes.length, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      localHeader.set(nameBytes, 30);

      entries.push({
        nameBytes,
        dataBytes,
        crc,
        offset,
        localHeader,
      });

      offset += localHeader.length + dataBytes.length;
    }

    const centralRecords = [];
    let centralSize = 0;

    for (const ent of entries) {
      const cd = new Uint8Array(46 + ent.nameBytes.length);
      const cv = new DataView(cd.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, 0, true);
      cv.setUint16(14, 0, true);
      cv.setUint32(16, ent.crc, true);
      cv.setUint32(20, ent.dataBytes.length, true);
      cv.setUint32(24, ent.dataBytes.length, true);
      cv.setUint16(28, ent.nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, ent.offset, true);
      cd.set(ent.nameBytes, 46);

      centralRecords.push(cd);
      centralSize += cd.length;
    }

    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    const parts = [];
    for (const ent of entries) {
      parts.push(ent.localHeader, ent.dataBytes);
    }
    for (const cd of centralRecords) {
      parts.push(cd);
    }
    parts.push(eocd);

    return new Blob(parts, {
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });
  }

  function generateDocxBlob(resume) {
    const h = resume.header || {};
    const contactLine = [h.location, h.phone, h.email, h.linkedin, h.portfolio]
      .filter(Boolean)
      .join("  |  ");

    const pXml = (text, opts = {}) => {
      const sz = opts.size || 21; // half-points (21 = 10.5pt)
      const bold = opts.bold ? "<w:b/>" : "";
      const color = opts.color ? `<w:color w:val="${opts.color}"/>` : '<w:color w:val="0F172A"/>';
      const spaceBefore = opts.before ?? 0;
      const spaceAfter = opts.after ?? 80;
      const keepNext = opts.keepNext ? "<w:keepNext/>" : "";
      const borderBottom = opts.borderBottom
        ? '<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="4" w:color="CBD5E1"/></w:pBdr>'
        : "";
      const indent = opts.bullet ? '<w:ind w:left="280" w:hanging="160"/>' : "";
      const prefix = opts.bullet ? "•  " : "";

      return `<w:p>
        <w:pPr>
          ${keepNext}
          ${borderBottom}
          ${indent}
          <w:spacing w:before="${spaceBefore}" w:after="${spaceAfter}" w:line="264" w:lineRule="auto"/>
        </w:pPr>
        <w:r>
          <w:rPr>
            <w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/>
            ${bold}
            ${color}
            <w:sz w:val="${sz}"/>
            <w:szCs w:val="${sz}"/>
          </w:rPr>
          <w:t xml:space="preserve">${xmlEscape(prefix + text)}</w:t>
        </w:r>
      </w:p>`;
    };

    const bodyBlocks = [];
    bodyBlocks.push(pXml(h.fullName || "Candidate", { size: 36, bold: true, after: 40, keepNext: true }));
    if (h.targetHeadline) {
      bodyBlocks.push(
        pXml(h.targetHeadline, { size: 23, bold: true, color: "334155", after: 50, keepNext: true })
      );
    }
    if (contactLine) {
      bodyBlocks.push(pXml(contactLine, { size: 19, color: "475569", after: 160 }));
    }

    if (resume.summary) {
      bodyBlocks.push(
        pXml("PROFESSIONAL SUMMARY", {
          size: 21,
          bold: true,
          before: 120,
          after: 80,
          keepNext: true,
          borderBottom: true,
        })
      );
      bodyBlocks.push(pXml(resume.summary, { size: 21, after: 140 }));
    }

    for (const sec of resume.sections || []) {
      bodyBlocks.push(
        pXml(String(sec.title || "SECTION").toUpperCase(), {
          size: 21,
          bold: true,
          before: 160,
          after: 90,
          keepNext: true,
          borderBottom: true,
        })
      );

      if (Array.isArray(sec.roles) && sec.roles.length > 0) {
        for (const role of sec.roles) {
          const titleLine = [role.title, role.company].filter(Boolean).join(" — ");
          const metaLine = [role.location, role.dates].filter(Boolean).join("  |  ");
          bodyBlocks.push(pXml(titleLine, { size: 22, bold: true, before: 80, after: 20, keepNext: true }));
          if (metaLine) {
            bodyBlocks.push(pXml(metaLine, { size: 19, color: "475569", after: 60, keepNext: true }));
          }
          for (const b of role.bullets || []) {
            bodyBlocks.push(pXml(b.text, { size: 21, bullet: true, after: 55 }));
          }
        }
      } else if (Array.isArray(sec.bullets) && sec.bullets.length > 0) {
        for (const b of sec.bullets) {
          bodyBlocks.push(pXml(b.text, { size: 21, bullet: true, after: 55 }));
        }
      } else if (sec.content) {
        const paras = String(sec.content).split(/\r?\n/).filter(Boolean);
        for (const para of paras) {
          bodyBlocks.push(pXml(para, { size: 21, after: 70 }));
        }
      }
    }

    const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;

    const relsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

    const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${bodyBlocks.join("\n")}
    <w:sectPr>
      <w:pgSz w:w="12240" w:h="15840"/>
      <w:pgMar w:top="900" w:right="900" w:bottom="900" w:left="900" w:header="450" w:footer="450" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`;

    return buildZipBlob({
      "[Content_Types].xml": contentTypesXml,
      "_rels/.rels": relsXml,
      "word/document.xml": documentXml,
    });
  }

  /* ---------------------------------------------------------
     4. Zero-Dependency Genuine Multi-Page Binary .PDF Writer
        (Spec-Compliant PDF 1.4, Type1 Helvetica + Bold,
         Elastic 1-to-4 Page Flow, Safe WinAnsi Transliteration)
     --------------------------------------------------------- */
  function toPdfWinAnsi(str) {
    return String(str || "")
      .replace(/₹/g, "Rs. ")
      .replace(/€/g, "EUR ")
      .replace(/£/g, "GBP ")
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/\u2014/g, " - ")
      .replace(/\u2013/g, "-")
      .replace(/\u2022/g, "*")
      .replace(/\u2026/g, "...")
      .replace(/[^\x20-\x7E]/g, " ")
      .replace(/\\/g, "\\\\")
      .replace(/\(/g, "\\(")
      .replace(/\)/g, "\\)");
  }

  function wrapPdfText(text, maxChars) {
    const clean = String(text || "").replace(/\s+/g, " ").trim();
    if (!clean) return [];
    const words = clean.split(" ");
    const lines = [];
    let current = "";

    for (const word of words) {
      if (!current) {
        current = word;
      } else if (current.length + 1 + word.length <= maxChars) {
        current += " " + word;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
    return lines;
  }

  function generatePdfBlob(resume) {
    const PAGE_W = 612; // Letter width (pt)
    const PAGE_H = 792; // Letter height (pt)
    const MARGIN_X = 48;
    const TOP_Y = 742;
    const BOTTOM_Y = 52;
    const CONTENT_W = PAGE_W - MARGIN_X * 2;

    const pages = [[]];
    let curY = TOP_Y;

    const ensureSpace = (neededPt) => {
      if (curY - neededPt < BOTTOM_Y) {
        pages.push([]);
        curY = TOP_Y;
      }
    };

    const drawTextLine = (text, opts = {}) => {
      const font = opts.bold ? "/F2" : "/F1";
      const size = opts.size || 10;
      const x = opts.x || MARGIN_X;
      const gray = opts.gray ?? 0.06;
      const escaped = toPdfWinAnsi(text);
      pages[pages.length - 1].push(
        `BT ${font} ${size} Tf ${gray.toFixed(2)} g ${x} ${curY.toFixed(1)} Td (${escaped}) Tj ET`
      );
      curY -= opts.leading || size + 4.5;
    };

    const drawRule = () => {
      pages[pages.length - 1].push(
        `0.78 G 0.7 w ${MARGIN_X} ${(curY + 3).toFixed(1)} m ${PAGE_W - MARGIN_X} ${(
          curY + 3
        ).toFixed(1)} l S`
      );
      curY -= 8;
    };

    const h = resume.header || {};
    drawTextLine(h.fullName || "Candidate", { bold: true, size: 17, leading: 21 });
    if (h.targetHeadline) {
      drawTextLine(h.targetHeadline, { bold: true, size: 11, gray: 0.22, leading: 15 });
    }
    const contactLine = [h.location, h.phone, h.email, h.linkedin, h.portfolio]
      .filter(Boolean)
      .join(" | ");
    if (contactLine) {
      for (const cl of wrapPdfText(contactLine, 92)) {
        drawTextLine(cl, { size: 9, gray: 0.32, leading: 13 });
      }
    }
    curY -= 6;

    if (resume.summary) {
      ensureSpace(46);
      drawTextLine("PROFESSIONAL SUMMARY", { bold: true, size: 10, leading: 13 });
      drawRule();
      for (const line of wrapPdfText(resume.summary, 94)) {
        ensureSpace(15);
        drawTextLine(line, { size: 10, leading: 14.5 });
      }
      curY -= 6;
    }

    for (const sec of resume.sections || []) {
      ensureSpace(44);
      drawTextLine(String(sec.title || "SECTION").toUpperCase(), {
        bold: true,
        size: 10,
        leading: 13,
      });
      drawRule();

      if (Array.isArray(sec.roles) && sec.roles.length > 0) {
        for (const role of sec.roles) {
          ensureSpace(36);
          const titleLine = [role.title, role.company].filter(Boolean).join(" - ");
          const metaLine = [role.location, role.dates].filter(Boolean).join(" | ");
          drawTextLine(titleLine, { bold: true, size: 10.5, leading: 14.5 });
          if (metaLine) {
            drawTextLine(metaLine, { size: 9, gray: 0.32, leading: 13.5 });
          }
          for (const b of role.bullets || []) {
            const wrapped = wrapPdfText(b.text, 89);
            wrapped.forEach((wLine, idx) => {
              ensureSpace(14.5);
              drawTextLine(idx === 0 ? `* ${wLine}` : `  ${wLine}`, {
                x: MARGIN_X + 8,
                size: 10,
                leading: 14.2,
              });
            });
          }
          curY -= 5;
        }
      } else if (Array.isArray(sec.bullets) && sec.bullets.length > 0) {
        for (const b of sec.bullets) {
          const wrapped = wrapPdfText(b.text, 89);
          wrapped.forEach((wLine, idx) => {
            ensureSpace(14.5);
            drawTextLine(idx === 0 ? `* ${wLine}` : `  ${wLine}`, {
              x: MARGIN_X + 8,
              size: 10,
              leading: 14.2,
            });
          });
        }
        curY -= 5;
      } else if (sec.content) {
        for (const para of String(sec.content).split(/\r?\n/).filter(Boolean)) {
          for (const line of wrapPdfText(para, 94)) {
            ensureSpace(14.5);
            drawTextLine(line, { size: 10, leading: 14.2 });
          }
        }
        curY -= 5;
      }
    }

    // Assemble PDF 1.4 objects
    const objects = [];
    const addObj = (content) => {
      objects.push(content);
      return objects.length;
    };

    const catalogId = addObj(""); // placeholder 1
    const pagesId = addObj(""); // placeholder 2
    const fontRegularId = addObj(
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"
    );
    const fontBoldId = addObj(
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>"
    );

    const pageObjIds = [];
    for (const pageCmds of pages) {
      const streamData = pageCmds.join("\n");
      const contentId = addObj(
        `<< /Length ${streamData.length} >>\nstream\n${streamData}\nendstream`
      );
      const pId = addObj(
        `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 ${fontRegularId} 0 R /F2 ${fontBoldId} 0 R >> >> /Contents ${contentId} 0 R >>`
      );
      pageObjIds.push(pId);
    }

    objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
    objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageObjIds
      .map((id) => `${id} 0 R`)
      .join(" ")}] /Count ${pageObjIds.length} >>`;

    let pdf = "%PDF-1.4\n";
    const offsets = [0];
    for (let i = 0; i < objects.length; i++) {
      offsets.push(pdf.length);
      pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
    }

    const xrefStart = pdf.length;
    pdf += `xref\n0 ${objects.length + 1}\n`;
    pdf += "0000000000 65535 f \n";
    for (let i = 1; i <= objects.length; i++) {
      pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
    }
    pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;

    return new Blob([pdf], { type: "application/pdf" });
  }

  function triggerBlobDownload(blob, fileName) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  /* ---------------------------------------------------------
     5. Bullet & Section Mutation Helpers
     --------------------------------------------------------- */
  function findBulletLocation(bulletId) {
    if (!activeResume || !Array.isArray(activeResume.sections)) return null;
    for (let sIdx = 0; sIdx < activeResume.sections.length; sIdx++) {
      const sec = activeResume.sections[sIdx];
      if (Array.isArray(sec.bullets)) {
        const bIdx = sec.bullets.findIndex((b) => b.id === bulletId);
        if (bIdx !== -1) return { sec, role: null, list: sec.bullets, index: bIdx };
      }
      if (Array.isArray(sec.roles)) {
        for (const role of sec.roles) {
          if (Array.isArray(role.bullets)) {
            const bIdx = role.bullets.findIndex((b) => b.id === bulletId);
            if (bIdx !== -1) return { sec, role, list: role.bullets, index: bIdx };
          }
        }
      }
    }
    return null;
  }

  async function handleBulletAction(bulletId, action, btnEl) {
    const loc = findBulletLocation(bulletId);
    if (!loc) return;
    const bullet = loc.list[loc.index];

    if (action === "revert") {
      if (!bullet.originalText) return;
      pushUndoSnapshot();
      bullet.text = bullet.originalText;
      bullet.isModified = false;
      syncStateToEngine();
      renderCanvasOnly();
      return;
    }

    if (action === "delete") {
      pushUndoSnapshot();
      loc.list.splice(loc.index, 1);
      activeBulletId = null;
      syncStateToEngine();
      renderCanvasOnly();
      return;
    }

    if (action === "add_below") {
      pushUndoSnapshot();
      const newId = `b_custom_${Date.now().toString(36)}`;
      loc.list.splice(loc.index + 1, 0, {
        id: newId,
        text: "Describe a concrete action and measurable outcome...",
        originalText: "",
        sourceRef: "user_edit",
        jdAlignmentNote: "Added manually",
        isModified: true,
      });
      activeBulletId = newId;
      syncStateToEngine();
      renderCanvasOnly();
      return;
    }

    if (action === "shorten" || action === "plain_english") {
      if (!window.TalentOSAIEngine || typeof window.TalentOSAIEngine.refineSingleBullet !== "function") {
        return;
      }
      const origLabel = btnEl ? btnEl.textContent : "";
      try {
        if (btnEl) {
          btnEl.disabled = true;
          btnEl.textContent = "Polishing...";
        }
        const polished = await window.TalentOSAIEngine.refineSingleBullet(bullet.text, action);
        if (polished && polished !== bullet.text) {
          pushUndoSnapshot();
          if (!bullet.originalText) bullet.originalText = bullet.text;
          bullet.text = polished;
          bullet.isModified = true;
          syncStateToEngine();
          renderCanvasOnly();
        }
      } catch (_) {
      } finally {
        if (btnEl) {
          btnEl.disabled = false;
          btnEl.textContent = origLabel;
        }
      }
    }
  }

  function moveSection(index, delta) {
    if (!activeResume || !Array.isArray(activeResume.sections)) return;
    const target = index + delta;
    if (target < 0 || target >= activeResume.sections.length) return;
    pushUndoSnapshot();
    const [moved] = activeResume.sections.splice(index, 1);
    activeResume.sections.splice(target, 0, moved);
    syncStateToEngine();
    renderCanvasOnly();
  }

  /* ---------------------------------------------------------
     6. Living Paper Canvas Renderer (#resumeCanvas)
     --------------------------------------------------------- */
  function renderBulletItemHtml(b) {
    const isSelected = activeBulletId === b.id;
    const modClass = b.isModified ? "diff-modified" : "";
    const sourceTag =
      truthDiffEnabled && b.sourceRef
        ? `<span class="preflight-pill" style="margin-left:6px; font-size:0.68rem;">Source: ${escapeHtml(
            b.sourceRef
          )}</span>`
        : "";
    const origDiffHtml =
      truthDiffEnabled && b.isModified && b.originalText
        ? `<div style="font-size:0.75rem; color:var(--text-muted); margin:2px 0 6px 14px;">
             <strong>Original:</strong> ${escapeHtml(b.originalText)}
           </div>`
        : "";

    const refineToolbarHtml = isSelected
      ? `<div class="bullet-refine-bar">
           <button type="button" class="seg-mini-btn" data-bact="shorten" data-bid="${escapeHtml(b.id)}">Shorten</button>
           <button type="button" class="seg-mini-btn" data-bact="plain_english" data-bid="${escapeHtml(b.id)}">Plain-English</button>
           <button type="button" class="seg-mini-btn" data-bact="add_below" data-bid="${escapeHtml(b.id)}">+ Bullet</button>
           ${
             b.originalText
               ? `<button type="button" class="seg-mini-btn" data-bact="revert" data-bid="${escapeHtml(b.id)}">Revert</button>`
               : ""
           }
           <button type="button" class="seg-mini-btn" data-bact="delete" data-bid="${escapeHtml(b.id)}">Remove</button>
         </div>`
      : "";

    return `
      <div class="bullet-row-wrap" data-bullet-wrap="${escapeHtml(b.id)}" style="margin-bottom:6px;">
        <div style="display:flex; align-items:flex-start; gap:8px;">
          <span style="font-weight:800; color:var(--text-secondary); line-height:1.58;">•</span>
          <div
            class="resume-editable-block ${modClass}"
            contenteditable="true"
            spellcheck="true"
            data-edit-bullet="${escapeHtml(b.id)}"
            style="flex:1;"
          >${escapeHtml(b.text)}${sourceTag}</div>
        </div>
        ${origDiffHtml}
        ${refineToolbarHtml}
      </div>
    `;
  }

  function renderCanvasOnly() {
    const canvas = document.getElementById("resumeCanvas");
    if (!canvas || !activeResume) return;

    canvas.classList.toggle("show-truth-diff", truthDiffEnabled);
    const h = activeResume.header || {};
    const sections = activeResume.sections || [];

    const sectionsHtml = sections
      .map((sec, sIdx) => {
        let innerBody = "";

        if (Array.isArray(sec.roles) && sec.roles.length > 0) {
          innerBody = sec.roles
            .map(
              (role, rIdx) => `
              <div style="margin-bottom:14px;">
                <div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:6px; margin-bottom:4px;">
                  <div>
                    <span
                      class="resume-editable-block"
                      contenteditable="true"
                      data-role-field="title"
                      data-sidx="${sIdx}"
                      data-ridx="${rIdx}"
                      style="font-weight:800; display:inline-block;"
                    >${escapeHtml(role.title)}</span>
                    <span style="color:var(--text-muted); font-weight:700;"> — </span>
                    <span
                      class="resume-editable-block"
                      contenteditable="true"
                      data-role-field="company"
                      data-sidx="${sIdx}"
                      data-ridx="${rIdx}"
                      style="font-weight:700; color:var(--text-secondary); display:inline-block;"
                    >${escapeHtml(role.company)}</span>
                  </div>
                  <div style="display:flex; align-items:center; gap:6px;">
                    <span
                      class="resume-editable-block"
                      contenteditable="true"
                      data-role-field="dates"
                      data-sidx="${sIdx}"
                      data-ridx="${rIdx}"
                      style="font-size:0.8rem; color:var(--text-muted); font-weight:600;"
                    >${escapeHtml(role.dates)}</span>
                    <button type="button" class="seg-mini-btn" data-copy-role="${sIdx}:${rIdx}">Copy Role</button>
                  </div>
                </div>
                <div>
                  ${(role.bullets || []).map(renderBulletItemHtml).join("")}
                </div>
              </div>
            `
            )
            .join("");
        } else if (Array.isArray(sec.bullets) && sec.bullets.length > 0) {
          innerBody = sec.bullets.map(renderBulletItemHtml).join("");
        } else {
          innerBody = `
            <div
              class="resume-editable-block ${sec.isModified ? "diff-modified" : ""}"
              contenteditable="true"
              spellcheck="true"
              data-edit-seccontent="${sIdx}"
              style="white-space:pre-line;"
            >${escapeHtml(sec.content || "")}</div>
          `;
        }

        return `
          <div class="resume-segment" data-sec-idx="${sIdx}">
            <div class="segment-header">
              <h3
                class="segment-title resume-editable-block"
                contenteditable="true"
                data-edit-sectitle="${sIdx}"
              >${escapeHtml(sec.title)}</h3>
              <div class="segment-actions">
                <button type="button" class="seg-mini-btn" data-move-sec="${sIdx}:-1" ${
          sIdx === 0 ? "disabled" : ""
        } title="Move section up">▲</button>
                <button type="button" class="seg-mini-btn" data-move-sec="${sIdx}:1" ${
          sIdx === sections.length - 1 ? "disabled" : ""
        } title="Move section down">▼</button>
                <button type="button" class="seg-mini-btn" data-copy-sec="${sIdx}">Copy</button>
              </div>
            </div>
            ${innerBody}
          </div>
        `;
      })
      .join("");

    canvas.innerHTML = `
      <!-- Segment 0: Candidate Header & Contact -->
      <div class="resume-segment">
        <div class="segment-header">
          <span class="segment-title">Candidate Header</span>
          <div class="segment-actions">
            <button type="button" class="seg-mini-btn" data-copy-header="1">Copy</button>
          </div>
        </div>
        <div
          class="resume-editable-block"
          contenteditable="true"
          data-header-field="fullName"
          style="font-size:1.35rem; font-weight:850; letter-spacing:-0.02em;"
        >${escapeHtml(h.fullName || "")}</div>
        <div
          class="resume-editable-block"
          contenteditable="true"
          data-header-field="targetHeadline"
          style="font-size:0.95rem; font-weight:700; color:var(--text-secondary);"
        >${escapeHtml(h.targetHeadline || "")}</div>
        <div style="display:flex; flex-wrap:wrap; gap:6px 12px; margin-top:4px; font-size:0.82rem; color:var(--text-muted);">
          <span class="resume-editable-block" contenteditable="true" data-header-field="location">${escapeHtml(
            h.location || "Location"
          )}</span>
          <span>•</span>
          <span class="resume-editable-block" contenteditable="true" data-header-field="phone">${escapeHtml(
            h.phone || "Phone"
          )}</span>
          <span>•</span>
          <span class="resume-editable-block" contenteditable="true" data-header-field="email">${escapeHtml(
            h.email || "Email"
          )}</span>
          ${
            h.linkedin
              ? `<span>•</span><span class="resume-editable-block" contenteditable="true" data-header-field="linkedin">${escapeHtml(
                  h.linkedin
                )}</span>`
              : ""
          }
        </div>
      </div>

      <!-- Segment 1: Human Positioning Story (Summary) -->
      <div class="resume-segment">
        <div class="segment-header">
          <h3 class="segment-title">Professional Summary</h3>
          <div class="segment-actions">
            <button type="button" class="seg-mini-btn" data-copy-summary="1">Copy</button>
          </div>
        </div>
        <div
          class="resume-editable-block ${activeResume.summaryMeta?.isModified ? "diff-modified" : ""}"
          contenteditable="true"
          spellcheck="true"
          data-edit-summary="1"
        >${escapeHtml(activeResume.summary || "")}</div>
      </div>

      <!-- Dynamic Sections (Metrics, Skills/Tools, Experience, Education, Endurance) -->
      ${sectionsHtml}
    `;

    wireCanvasInteractions(canvas);
  }

  function wireCanvasInteractions(canvas) {
    // Header inline edits
    canvas.querySelectorAll("[data-header-field]").forEach((el) => {
      el.addEventListener("blur", () => {
        const field = el.getAttribute("data-header-field");
        const val = el.textContent.trim();
        if (field && activeResume?.header && activeResume.header[field] !== val) {
          pushUndoSnapshot();
          activeResume.header[field] = val;
          syncStateToEngine();
        }
      });
    });

    // Summary inline edit
    const sumEl = canvas.querySelector("[data-edit-summary]");
    sumEl?.addEventListener("blur", () => {
      const val = sumEl.textContent.trim();
      if (activeResume && activeResume.summary !== val) {
        pushUndoSnapshot();
        activeResume.summary = val;
        syncStateToEngine();
      }
    });

    // Section title & content edits
    canvas.querySelectorAll("[data-edit-sectitle]").forEach((el) => {
      el.addEventListener("blur", () => {
        const idx = Number(el.getAttribute("data-edit-sectitle"));
        const val = el.textContent.trim();
        if (activeResume?.sections?.[idx] && activeResume.sections[idx].title !== val) {
          pushUndoSnapshot();
          activeResume.sections[idx].title = val;
          syncStateToEngine();
        }
      });
    });

    canvas.querySelectorAll("[data-edit-seccontent]").forEach((el) => {
      el.addEventListener("blur", () => {
        const idx = Number(el.getAttribute("data-edit-seccontent"));
        const val = el.innerText.trim();
        if (activeResume?.sections?.[idx] && activeResume.sections[idx].content !== val) {
          pushUndoSnapshot();
          activeResume.sections[idx].content = val;
          syncStateToEngine();
        }
      });
    });

    // Role metadata edits
    canvas.querySelectorAll("[data-role-field]").forEach((el) => {
      el.addEventListener("blur", () => {
        const sIdx = Number(el.getAttribute("data-sidx"));
        const rIdx = Number(el.getAttribute("data-ridx"));
        const field = el.getAttribute("data-role-field");
        const val = el.textContent.trim();
        const role = activeResume?.sections?.[sIdx]?.roles?.[rIdx];
        if (role && field && role[field] !== val) {
          pushUndoSnapshot();
          role[field] = val;
          syncStateToEngine();
        }
      });
    });

    // Bullet inline edit + contextual micro-toolbar activation
    canvas.querySelectorAll("[data-edit-bullet]").forEach((el) => {
      el.addEventListener("focus", () => {
        const bid = el.getAttribute("data-edit-bullet");
        if (bid && activeBulletId !== bid) {
          activeBulletId = bid;
          // Show toolbar without disrupting focus
          canvas.querySelectorAll(".bullet-refine-bar").forEach((bar) => bar.remove());
          const wrap = el.closest("[data-bullet-wrap]");
          const loc = findBulletLocation(bid);
          if (wrap && loc) {
            const b = loc.list[loc.index];
            const bar = document.createElement("div");
            bar.className = "bullet-refine-bar";
            bar.innerHTML = `
              <button type="button" class="seg-mini-btn" data-bact="shorten" data-bid="${escapeHtml(b.id)}">Shorten</button>
              <button type="button" class="seg-mini-btn" data-bact="plain_english" data-bid="${escapeHtml(b.id)}">Plain-English</button>
              <button type="button" class="seg-mini-btn" data-bact="add_below" data-bid="${escapeHtml(b.id)}">+ Bullet</button>
              ${
                b.originalText
                  ? `<button type="button" class="seg-mini-btn" data-bact="revert" data-bid="${escapeHtml(b.id)}">Revert</button>`
                  : ""
              }
              <button type="button" class="seg-mini-btn" data-bact="delete" data-bid="${escapeHtml(b.id)}">Remove</button>
            `;
            wrap.appendChild(bar);
            bar.querySelectorAll("[data-bact]").forEach((btn) => {
              btn.addEventListener("mousedown", (e) => e.preventDefault());
              btn.addEventListener("click", () =>
                handleBulletAction(btn.getAttribute("data-bid"), btn.getAttribute("data-bact"), btn)
              );
            });
          }
        }
      });

      el.addEventListener("blur", () => {
        const bid = el.getAttribute("data-edit-bullet");
        const loc = findBulletLocation(bid);
        if (!loc) return;
        // Strip source pill text if Truth Diff was active during edit
        const clone = el.cloneNode(true);
        clone.querySelectorAll(".preflight-pill").forEach((p) => p.remove());
        const newText = clone.textContent.trim();
        if (newText && loc.list[loc.index].text !== newText) {
          pushUndoSnapshot();
          if (!loc.list[loc.index].originalText) {
            loc.list[loc.index].originalText = loc.list[loc.index].text;
          }
          loc.list[loc.index].text = newText;
          loc.list[loc.index].isModified = true;
          syncStateToEngine();
        }
      });
    });

    // Active bullet toolbar buttons (if already rendered)
    canvas.querySelectorAll("[data-bact]").forEach((btn) => {
      btn.addEventListener("mousedown", (e) => e.preventDefault());
      btn.addEventListener("click", () =>
        handleBulletAction(btn.getAttribute("data-bid"), btn.getAttribute("data-bact"), btn)
      );
    });

    // Copy by Segment buttons
    canvas.querySelector("[data-copy-header]")?.addEventListener("click", (e) => {
      copyTextWithFeedback(formatHeaderPlain(activeResume.header), e.currentTarget);
    });

    canvas.querySelector("[data-copy-summary]")?.addEventListener("click", (e) => {
      copyTextWithFeedback(activeResume.summary, e.currentTarget);
    });

    canvas.querySelectorAll("[data-copy-sec]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.getAttribute("data-copy-sec"));
        const sec = activeResume?.sections?.[idx];
        if (sec) copyTextWithFeedback(formatSectionPlain(sec), btn);
      });
    });

    canvas.querySelectorAll("[data-copy-role]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const [sIdx, rIdx] = btn.getAttribute("data-copy-role").split(":").map(Number);
        const role = activeResume?.sections?.[sIdx]?.roles?.[rIdx];
        if (role) copyTextWithFeedback(formatRolePlain(role), btn, "Copy Role");
      });
    });

    // Section reorder buttons
    canvas.querySelectorAll("[data-move-sec]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const [idx, delta] = btn.getAttribute("data-move-sec").split(":").map(Number);
        moveSection(idx, delta);
      });
    });
  }

  /* ---------------------------------------------------------
     7. Editorial Decisions Banner & Pocket Interview Defense Shield
     --------------------------------------------------------- */
  function renderEditorialAndDefense(resume) {
    const banner = document.getElementById("studioEditorialBanner");
    const defenseDrawer = document.getElementById("defenseSheetDrawer");

    if (banner) {
      const ed = resume.editorialDecisions || {};
      const ha = resume.humanAudit || {};
      const humanBadge = ha.humanScore
        ? `<span class="preflight-pill">Human Voice: ${ha.humanScore}/100</span>`
        : "";
      const psychBadge = ha.psychology?.psychologicalImpactScore
        ? `<span class="preflight-pill">Psychological Impact: ${ha.psychology.psychologicalImpactScore}/100</span>`
        : "";

      banner.innerHTML = `
        <div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px; margin-bottom:6px;">
          <strong style="color:var(--text);">Editorial Strategy · ${escapeHtml(
            ed.layoutArchetype || "Human Narrative"
          )} (~${ed.estimatedPages || 1} ${ed.estimatedPages === 1 ? "Page" : "Pages"})</strong>
          <div style="display:flex; flex-wrap:wrap; gap:6px;">
            ${humanBadge}
            ${psychBadge}
          </div>
        </div>
        <p style="margin:0 0 8px; line-height:1.5;">${escapeHtml(ed.writerMonologue || "")}</p>
        <details style="font-size:0.78rem; color:var(--text-muted);">
          <summary style="cursor:pointer; font-weight:700; color:var(--text-secondary);">Inspect Structural Writer Decisions (Tap any line on paper to edit)</summary>
          <ul style="margin:6px 0 0; padding-left:18px;">
            <li><strong>Skills &amp; Tools:</strong> ${escapeHtml(ed.skillsToolsDecision || "")}</li>
            <li><strong>Metrics Spotlight:</strong> ${escapeHtml(ed.metricsSpotlightDecision || "")}</li>
            <li><strong>Activities &amp; Endurance:</strong> ${escapeHtml(ed.hobbiesDecision || "")}</li>
          </ul>
        </details>
      `;
    }

    if (defenseDrawer) {
      const items = Array.isArray(resume.defenseSheet) ? resume.defenseSheet : [];
      if (items.length === 0) {
        defenseDrawer.innerHTML = `<p style="margin:0; font-size:0.85rem; color:var(--text-muted);">Every line is directly anchored to your verified resume facts.</p>`;
      } else {
        defenseDrawer.innerHTML = `
          <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:10px;">
            <strong style="font-size:0.95rem;">Pocket Interview Defense Shield (${items.length} Talking Points)</strong>
            <button type="button" id="copyDefenseSheetBtn" class="seg-mini-btn">Copy Defense Notes</button>
          </div>
          ${items
            .map(
              (item, i) => `
              <div class="defense-item">
                <div style="font-weight:750; color:var(--text); margin-bottom:3px;">${i + 1}. "${escapeHtml(
                item.claimInResume
              )}"</div>
                <div style="font-size:0.76rem; color:var(--emerald); font-weight:700; margin-bottom:4px;">Verified Proof: ${escapeHtml(
                  item.verifiedSource
                )}</div>
                <div style="font-size:0.82rem; color:var(--crimson); margin-bottom:4px;"><strong>Likely Follow-Up:</strong> ${escapeHtml(
                  item.likelyInterviewerQuestion
                )}</div>
                <div style="font-size:0.83rem; color:var(--text-secondary);"><strong>Your Spoken Answer:</strong> ${escapeHtml(
                  item.winningOperatorAnswer
                )}</div>
              </div>
            `
            )
            .join("")}
        `;

        document.getElementById("copyDefenseSheetBtn")?.addEventListener("click", (e) => {
          const text = items
            .map(
              (it, idx) =>
                `${idx + 1}. CLAIM: ${it.claimInResume}\n   PROOF: ${it.verifiedSource}\n   QUESTION: ${it.likelyInterviewerQuestion}\n   ANSWER: ${it.winningOperatorAnswer}`
            )
            .join("\n\n");
          copyTextWithFeedback(text, e.currentTarget, "Copy Defense Notes");
        });
      }
    }
  }

  /* ---------------------------------------------------------
     8. Wire Studio Topbar Controls Once
     --------------------------------------------------------- */
  function wireStudioToolbarOnce() {
    const backBtn = document.getElementById("backToReportBtn");
    const copyAllBtn = document.getElementById("copyFullResumeBtn");
    const docxBtn = document.getElementById("downloadDocxBtn");
    const pdfBtn = document.getElementById("downloadPdfBtn");
    const diffBtn = document.getElementById("toggleTruthDiffBtn");
    const defenseBtn = document.getElementById("toggleDefenseSheetBtn");
    const regenBtn = document.getElementById("regenerateResumeBtn");
    const controlsBar = document.querySelector(".studio-controls-bar");

    // Inject Undo button neatly into Studio Controls Bar if not yet present
    if (controlsBar && !document.getElementById("studioUndoBtn")) {
      const undoBtn = document.createElement("button");
      undoBtn.type = "button";
      undoBtn.id = "studioUndoBtn";
      undoBtn.className = "pill-btn pill-muted";
      undoBtn.textContent = "Undo";
      undoBtn.disabled = true;
      undoBtn.addEventListener("click", () => {
        if (undoStack.length === 0) return;
        activeResume = undoStack.pop();
        updateUndoButtonState();
        syncStateToEngine();
        renderCanvasOnly();
      });
      controlsBar.appendChild(undoBtn);
    }

    if (backBtn && !backBtn.dataset.wired) {
      backBtn.dataset.wired = "1";
      backBtn.addEventListener("click", () => {
        document.getElementById("resumeStudioSection")?.classList.add("hidden");
        const rep = document.getElementById("reportSection");
        rep?.classList.remove("hidden");
        rep?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }

    if (copyAllBtn && !copyAllBtn.dataset.wired) {
      copyAllBtn.dataset.wired = "1";
      copyAllBtn.addEventListener("click", () => {
        if (!activeResume) return;
        copyTextWithFeedback(formatFullResumePlain(activeResume), copyAllBtn, "Copy All");
      });
    }

    if (docxBtn && !docxBtn.dataset.wired) {
      docxBtn.dataset.wired = "1";
      docxBtn.addEventListener("click", () => {
        if (!activeResume) return;
        const safeName = (activeResume.header?.fullName || "Candidate").replace(/[^a-zA-Z0-9_-]+/g, "_");
        const safeCompany = (activeContext?.companyName || "Role").replace(/[^a-zA-Z0-9_-]+/g, "_");
        const blob = generateDocxBlob(activeResume);
        triggerBlobDownload(blob, `${safeName}_${safeCompany}_Resume.docx`);
      });
    }

    if (pdfBtn && !pdfBtn.dataset.wired) {
      pdfBtn.dataset.wired = "1";
      pdfBtn.addEventListener("click", () => {
        if (!activeResume) return;
        const safeName = (activeResume.header?.fullName || "Candidate").replace(/[^a-zA-Z0-9_-]+/g, "_");
        const safeCompany = (activeContext?.companyName || "Role").replace(/[^a-zA-Z0-9_-]+/g, "_");
        const blob = generatePdfBlob(activeResume);
        triggerBlobDownload(blob, `${safeName}_${safeCompany}_Resume.pdf`);
      });
    }

    if (diffBtn && !diffBtn.dataset.wired) {
      diffBtn.dataset.wired = "1";
      diffBtn.addEventListener("click", () => {
        truthDiffEnabled = !truthDiffEnabled;
        diffBtn.textContent = truthDiffEnabled ? "Truth Diff: ON" : "Truth Diff: OFF";
        diffBtn.classList.toggle("pill-muted", !truthDiffEnabled);
        renderCanvasOnly();
      });
    }

    if (defenseBtn && !defenseBtn.dataset.wired) {
      defenseBtn.dataset.wired = "1";
      defenseBtn.addEventListener("click", () => {
        const drawer = document.getElementById("defenseSheetDrawer");
        if (!drawer) return;
        const willOpen = drawer.classList.contains("hidden");
        drawer.classList.toggle("hidden", !willOpen);
        if (willOpen) {
          drawer.scrollIntoView({ behavior: "smooth", block: "nearest" });
        }
      });
    }

    if (regenBtn && !regenBtn.dataset.wired) {
      regenBtn.dataset.wired = "1";
      regenBtn.addEventListener("click", async () => {
        if (!window.TalentOSAIEngine || typeof window.TalentOSAIEngine.buildAlignedResume !== "function") {
          return;
        }
        const orig = regenBtn.textContent;
        try {
          regenBtn.disabled = true;
          regenBtn.textContent = "Re-Synthesizing...";
          await window.TalentOSAIEngine.buildAlignedResume();
        } catch (_) {
        } finally {
          regenBtn.disabled = false;
          regenBtn.textContent = orig;
        }
      });
    }
  }

  /* ---------------------------------------------------------
     9. Main Entry Point Called After Synthesis
     --------------------------------------------------------- */
  function renderTalentOSStudio(builtResume, engineState = null) {
    if (!builtResume || typeof builtResume !== "object") return;

    activeResume = cloneState(builtResume);
    activeContext = engineState || {};
    undoStack = [];
    activeBulletId = null;

    const studioSection = document.getElementById("resumeStudioSection");
    const reportSection = document.getElementById("reportSection");
    const scorePill = document.getElementById("studioScorePill");

    if (!studioSection) return;

    const scoreNum =
      activeResume.scoreSummary?.reclaimedScore ??
      activeResume.scoreSummary?.initialScore ??
      100;
    if (scorePill) {
      scorePill.textContent = `${scoreNum}/100 Match`;
    }

    renderEditorialAndDefense(activeResume);
    renderCanvasOnly();
    wireStudioToolbarOnce();
    updateUndoButtonState();

    reportSection?.classList.add("hidden");
    studioSection.classList.remove("hidden");
    studioSection.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  window.renderTalentOSStudio = renderTalentOSStudio;
  window.TalentOSExporters = {
    generateDocxBlob,
    generatePdfBlob,
    formatFullResumePlain,
  };
})();
