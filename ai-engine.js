/* =========================================================
   TalentOS V2.0 — Segment 3: Client AI Adapter & Pipeline Runner
   Delegates all AI processing to authenticated /api/audit
   with zero API keys in browser code.
   ========================================================= */

(function initTalentOSAIEngine() {
  /* ---------------------------------------------------------
     1. Pure Pre-AI Text Hygiene (Fixes PDF Kerning & Dividers)
     --------------------------------------------------------- */
  function sanitizeExtractedText(rawText) {
    return String(rawText || "")
      .replace(/^[_\-=•·\s]{6,}$/gm, "")
      .replace(/\b([B-HJ-Z])\s+([a-z]{2,})\b/g, "$1$2")
      .replace(/\b([A-Za-z]{2,})\s+([a-z])\s+([a-z]{2,})\b/g, "$1$2$3")
      .replace(/\b([A-Za-z]{4,})\s+([a-z])\b/g, (match, left, single) => {
        if (single === "a" || single === "s") return match;
        return left + single;
      })
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  /* ---------------------------------------------------------
     2. Markdown Report Formatter
     --------------------------------------------------------- */
  function formatAsMarkdown(report) {
    const s = report.snapshot;
    const r = report.remote_audit;
    const lines = [
      `# Candidate Intelligence Report: ${s.full_name}`,
      `**Location:** ${s.location} | **Email:** ${s.email} | **Phone:** ${s.phone}`,
      `**Links:** ${s.linkedin_or_portfolio}`,
      `**Experience:** ${s.total_experience_years} | **Domain:** ${s.primary_domain}`,
      `**Best-Fit Remote Roles:** ${s.best_fit_remote_roles.join(", ")}`,
      `\n> **Positioning:** ${s.positioning_summary}\n`,
      "## 1. Verified Experience Breakdown",
    ];

    for (const exp of report.experience_breakdown) {
      lines.push(`### ${exp.role_title} — ${exp.company} (${exp.duration}) \`[${exp.tag}]\``);
      for (const item of exp.key_outcomes) {
        lines.push(`- ${item}`);
      }
      lines.push(`- **Audit Note:** ${exp.audit_note}\n`);
    }

    if ((report.education_and_credentials || []).length) {
      lines.push("## 2. Education, Certifications & Awards");
      for (const ed of report.education_and_credentials) {
        lines.push(
          `- **${ed.credential}** — ${ed.institution} (${ed.year_or_status}) | ${ed.score_or_detail}`
        );
      }
      lines.push("");
    }

    if ((report.languages || []).length) {
      lines.push(`**Languages:** ${report.languages.join(", ")}\n`);
    }

    lines.push(`## 3. Remote-Readiness Audit (Score: ${r.remote_readiness_score}/10)`);
    lines.push(`- **Hard Skills:** ${r.hard_skills.join(", ") || "None listed"}`);
    lines.push(`- **Tools & Platforms:** ${r.tools_and_platforms.join(", ") || "None listed"}`);
    lines.push(
      `- **Async / Remote Signals:** ${r.async_remote_signals.join(", ") || "None explicitly stated"}`
    );
    lines.push(
      `- **ATS Formatting Risks:** ${r.ats_formatting_risks.join("; ") || "Clean structure"}`
    );
    lines.push("\n**Top 3 Immediate Fixes:**");
    r.top_3_fixes.forEach((fix, i) => lines.push(`${i + 1}. ${fix}`));

    lines.push("\n## 4. Missing Deal-Breakers");
    if (report.missing_dealbreakers.length) {
      report.missing_dealbreakers.forEach((d) => lines.push(`- ${d}`));
    } else {
      lines.push("- All core remote deal-breakers verified.");
    }

    lines.push("\n## 5. Surgical Gap Questions for Candidate");
    if (report.surgical_gap_questions.length) {
      report.surgical_gap_questions.forEach((q, i) => lines.push(`${i + 1}. ${q}`));
    } else {
      lines.push("- No open gaps remaining — ready for Engine 2 Job-Fit Matching.");
    }

    return lines.join("\n");
  }

  /* ---------------------------------------------------------
     3. Server-Proxied AI Engine Interface
     --------------------------------------------------------- */
  window.TalentOSAIEngine = {
    sanitizeExtractedText,
    formatAsMarkdown,

    async auditExtractedPayload(extracted, intakePreferences = null) {
      const isVision = extracted.mode === "vision_pdf";
      const cleanedText = isVision ? extracted.rawText : sanitizeExtractedText(extracted.rawText);

      const payload = {
        action: "audit",
        mode: isVision ? "vision_pdf" : "text",
        rawText: isVision ? "" : cleanedText,
        base64Data: isVision ? extracted.base64Data : null,
        mimeType: isVision ? extracted.mimeType : null,
        atsStructuralWarnings: extracted.stats?.atsStructuralWarnings || [],
        intakePreferences,
      };

      const res = await fetch("/api/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.report) {
        throw new Error(data.error || `Server audit failed (${res.status}).`);
      }

      const report = data.report;

      if (extracted.stats?.atsStructuralWarnings?.length) {
        const existing = new Set(
          report.remote_audit.ats_formatting_risks.map((x) => x.toLowerCase())
        );
        for (const warn of extracted.stats.atsStructuralWarnings) {
          if (!existing.has(warn.toLowerCase())) {
            report.remote_audit.ats_formatting_risks.unshift(warn);
          }
        }
      }

      return {
        report,
        usedModel: data.usedModel || "gemini-3.5-flash",
        cleanedText,
        markdown: formatAsMarkdown(report),
        jsonString: JSON.stringify(report, null, 2),
      };
    },

    async calibrateWithAnswers(existingReport, candidateReplies) {
      if (!candidateReplies || candidateReplies.trim().length < 5) {
        throw new Error("Paste the candidate's replies before calibrating.");
      }

      const res = await fetch("/api/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          action: "calibrate",
          existingReport,
          candidateReplies: candidateReplies.trim(),
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.report) {
        throw new Error(data.error || `Calibration failed (${res.status}).`);
      }

      return {
        report: data.report,
        usedModel: data.usedModel || "gemini-3.5-flash",
        markdown: formatAsMarkdown(data.report),
        jsonString: JSON.stringify(data.report, null, 2),
      };
    },
  };

  /* ---------------------------------------------------------
     4. End-to-End Admin Pipeline Runner
     --------------------------------------------------------- */
  window.runTalentOSPipeline = async function () {
    const state = window.TalentOSState;
    const banner = document.getElementById("statusBanner");
    const pipeline = document.getElementById("pipelineSteps");
    const extractStep = pipeline?.querySelector('[data-step="extract"]');
    const auditStep = pipeline?.querySelector('[data-step="audit"]');
    const renderStep = pipeline?.querySelector('[data-step="render"]');
    const reportSection = document.getElementById("reportSection");
    const rawTextContent = document.getElementById("rawTextContent");
    const btn = document.getElementById("analyzeBtn");
    const spinner = document.getElementById("btnSpinner");
    const btnLabel = document.getElementById("btnLabel");

    let elapsedTimer = null;

    function stopElapsedTimer() {
      if (elapsedTimer) {
        clearInterval(elapsedTimer);
        elapsedTimer = null;
      }
    }

    function setAlert(msg, type) {
      banner.textContent = msg;
      banner.className = `alert-banner alert-${type}`;
    }

    try {
      btn.disabled = true;
      spinner.classList.remove("hidden");
      pipeline.classList.remove("hidden");
      extractStep.className = "pipe-step active";
      auditStep.className = "pipe-step";
      renderStep.className = "pipe-step";

      btnLabel.textContent = "1/3 Extracting Document...";
      const extracted = await window.TalentOSExtractor.extractAdminInput();
      state.extractionStats = extracted.stats;
      extractStep.className = "pipe-step done";

      auditStep.className = "pipe-step active";
      const startTime = Date.now();
      const modeTag = extracted.mode === "vision_pdf" ? "Vision OCR & Scrubbing" : "Deep Scrubbing";
      btnLabel.textContent = `2/3 ${modeTag} (1s)...`;

      elapsedTimer = setInterval(() => {
        const secs = Math.floor((Date.now() - startTime) / 1000);
        btnLabel.textContent = `2/3 ${modeTag} (${secs}s)...`;
      }, 1000);

      const aiResult = await window.TalentOSAIEngine.auditExtractedPayload(
        extracted,
        state.pendingIntakePreferences || null
      );

      stopElapsedTimer();
      const totalSecs = ((Date.now() - startTime) / 1000).toFixed(1);

      state.extractedText = aiResult.cleanedText;
      state.auditReport = aiResult.report;
      state.reportMarkdown = aiResult.markdown;
      state.reportJson = aiResult.jsonString;
      auditStep.className = "pipe-step done";

      renderStep.className = "pipe-step active";
      btnLabel.textContent = "3/3 Building Executive Briefing...";

      rawTextContent.textContent = aiResult.cleanedText;
      reportSection.classList.remove("hidden");

      if (typeof window.renderTalentOSReport === "function") {
        window.renderTalentOSReport(aiResult.report);
      }

      if (typeof window.persistTalentOSProfile === "function") {
        await window.persistTalentOSProfile(aiResult.report, state.activeIntakeRecordId || null);
        state.activeIntakeRecordId = null;
        state.pendingIntakePreferences = null;
      }

      renderStep.className = "pipe-step done";
      setAlert(
        `Forensic Audit Complete in ${totalSecs}s (${aiResult.usedModel}) — ${aiResult.report.snapshot.full_name} · Remote Score: ${aiResult.report.remote_audit.remote_readiness_score}/10.`,
        "success"
      );
    } catch (err) {
      stopElapsedTimer();
      setAlert(err.message || "Pipeline execution failed.", "error");
    } finally {
      stopElapsedTimer();
      if (typeof window.refreshTalentOSReadiness === "function") {
        window.refreshTalentOSReadiness();
      } else {
        btn.disabled = false;
      }
      spinner.classList.add("hidden");
      btnLabel.textContent = "Run Epistemic Resume Audit";
    }
  };
})();
