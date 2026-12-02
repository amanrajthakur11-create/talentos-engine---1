     /* =========================================================
   TalentOS — Segment 3: Epistemic Intelligence Core
   Cleans extracted text, enforces 5-tag verification via
   Gemini 3.5 Structured Outputs, and auto-discovers models.
   ========================================================= */

(function initTalentOSAIEngine() {
  const MODEL_CANDIDATES = ["gemini-3.5-flash", "gemini-3.5-flash-lite"];
  const API_BASE = "https://generativelanguage.googleapis.com/v1beta/models";
  const REQUEST_TIMEOUT_MS = 35000;

  const SYSTEM_INSTRUCTION = `
You are an elite Reverse Recruiting Resume Intelligence Engine for Indian professionals targeting global remote roles.
Analyze the candidate's raw resume text strictly and output a simplified, high-signal, factual audit.

Strict Epistemic Rules:
1. NEVER invent, exaggerate, or assume unstated achievements. Every claim must map strictly to the resume text.
2. Tag every role in experience_breakdown using exactly one of these 5 epistemic tags:
   - "Verified": Explicitly stated with concrete metrics, tools, or verifiable outcomes.
   - "Derived": Logically calculated from stated facts (e.g., total years across roles).
   - "Inferred": Strongly implied by context or workflow, but not explicitly proven.
   - "Missing": Expected for global remote hiring, but absent (e.g., metrics, timezone overlap, notice period).
   - "Conflicting": Overlapping dates, inconsistent titles, or contradictory details.
3. Evaluate remote readiness honestly (1-10) based on distributed/async proof, global market alignment, measurable outcomes, and ATS cleanliness.
4. Generate 3 to 5 surgical_gap_questions targeting only missing deal-breakers (timezone overlap tolerance, notice period, compensation floor) and unquantified achievements.
5. Keep every sentence crisp, plain-English, and actionable. Zero corporate fluff.
`.trim();

  const RESPONSE_SCHEMA = {
    type: "OBJECT",
    properties: {
      snapshot: {
        type: "OBJECT",
        properties: {
          full_name: { type: "STRING" },
          location: { type: "STRING" },
          email: { type: "STRING" },
          phone: { type: "STRING" },
          linkedin_or_portfolio: { type: "STRING" },
          total_experience_years: { type: "STRING" },
          primary_domain: { type: "STRING" },
          best_fit_remote_roles: {
            type: "ARRAY",
            items: { type: "STRING" },
          },
          positioning_summary: { type: "STRING" },
        },
        required: [
          "full_name",
          "location",
          "email",
          "phone",
          "linkedin_or_portfolio",
          "total_experience_years",
          "primary_domain",
          "best_fit_remote_roles",
          "positioning_summary",
        ],
      },
      experience_breakdown: {
        type: "ARRAY",
        items: {
          type: "OBJECT",
          properties: {
            company: { type: "STRING" },
            role_title: { type: "STRING" },
            duration: { type: "STRING" },
            tag: {
              type: "STRING",
              enum: ["Verified", "Derived", "Inferred", "Missing", "Conflicting"],
            },
            key_outcomes: {
              type: "ARRAY",
              items: { type: "STRING" },
            },
            audit_note: { type: "STRING" },
          },
          required: ["company", "role_title", "duration", "tag", "key_outcomes", "audit_note"],
        },
      },
      remote_audit: {
        type: "OBJECT",
        properties: {
          hard_skills: { type: "ARRAY", items: { type: "STRING" } },
          tools_and_platforms: { type: "ARRAY", items: { type: "STRING" } },
          async_remote_signals: { type: "ARRAY", items: { type: "STRING" } },
          ats_formatting_risks: { type: "ARRAY", items: { type: "STRING" } },
          remote_readiness_score: { type: "INTEGER" },
          top_3_fixes: { type: "ARRAY", items: { type: "STRING" } },
        },
        required: [
          "hard_skills",
          "tools_and_platforms",
          "async_remote_signals",
          "ats_formatting_risks",
          "remote_readiness_score",
          "top_3_fixes",
        ],
      },
      missing_dealbreakers: {
        type: "ARRAY",
        items: { type: "STRING" },
      },
      surgical_gap_questions: {
        type: "ARRAY",
        items: { type: "STRING" },
      },
    },
    required: [
      "snapshot",
      "experience_breakdown",
      "remote_audit",
      "missing_dealbreakers",
      "surgical_gap_questions",
    ],
  };

  /* ---------------------------------------------------------
     1. Pre-AI Text Hygiene (Fixes PDF Kerning & Divider Clutter)
     --------------------------------------------------------- */
  function sanitizeExtractedText(rawText) {
    return rawText
      .replace(/^[_\-=•·\s]{6,}$/gm, "")
      .replace(/\b([B-HJ-Z])\s+([a-z]{2,})\b/g, "$1$2")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  /* ---------------------------------------------------------
     2. Human-Readable HTTP Error Translator
     --------------------------------------------------------- */
  function mapApiError(status, apiMessage) {
    if (status === 400) {
      return "Invalid API Key or request format. Verify your AIza... key from Google AI Studio.";
    }
    if (status === 403) {
      return "API Key access denied (403). Ensure Generative Language API is enabled on this key.";
    }
    if (status === 429) {
      return "Free-tier rate limit reached (429). Wait 30 seconds and tap Run again.";
    }
    if (status === 503 || status === 500) {
      return "Gemini servers are temporarily busy. Please retry in a few seconds.";
    }
    return `Gemini API Error (${status}): ${apiMessage || "Unknown response error"}`;
  }

  async function discoverActiveFlashModel(apiKey) {
    try {
      const res = await fetch(`${API_BASE}?key=${encodeURIComponent(apiKey)}`);
      if (!res.ok) return null;
      const data = await res.json();
      const models = (data.models || []).filter(
        (m) =>
          Array.isArray(m.supportedGenerationMethods) &&
          m.supportedGenerationMethods.includes("generateContent") &&
          /gemini.*flash/i.test(m.name)
      );
      if (!models.length) return null;
      models.sort((a, b) => b.name.localeCompare(a.name));
      return models[0].name.replace(/^models\//, "");
    } catch {
      return null;
    }
  }

  async function callGeminiModel(modelId, apiKey, promptText) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const url = `${API_BASE}/${modelId}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: SYSTEM_INSTRUCTION }],
          },
          contents: [
            {
              role: "user",
              parts: [{ text: promptText }],
            },
          ],
          generationConfig: {
            temperature: 0.1,
            responseMimeType: "application/json",
            responseSchema: RESPONSE_SCHEMA,
          },
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        const msg = data?.error?.message || "";
        const err = new Error(mapApiError(response.status, msg));
        err.status = response.status;
        throw err;
      }

      const candidateText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!candidateText) {
        throw new Error("Gemini returned an empty response. Please retry.");
      }

      return JSON.parse(candidateText);
    } catch (err) {
      if (err.name === "AbortError") {
        throw new Error("Request timed out after 35s. Check mobile data signal and retry.");
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  /* ---------------------------------------------------------
     3. Markdown & JSON Report Formatters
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

    lines.push(`## 2. Remote-Readiness Audit (Score: ${r.remote_readiness_score}/10)`);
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

    lines.push("\n## 3. Missing Deal-Breakers");
    report.missing_dealbreakers.forEach((d) => lines.push(`- ${d}`));

    lines.push("\n## 4. Surgical Gap Questions for Candidate");
    report.surgical_gap_questions.forEach((q, i) => lines.push(`${i + 1}. ${q}`));

    return lines.join("\n");
  }

  /* ---------------------------------------------------------
     4. Public AI Engine Interface
     --------------------------------------------------------- */
  window.TalentOSAIEngine = {
    sanitizeExtractedText,
    formatAsMarkdown,

    async auditResume(rawText, apiKey, extractionStats = null) {
      const cleanKey = (apiKey || "").trim();
      if (cleanKey.length < 30) {
        throw new Error("Missing or invalid Gemini API key.");
      }

      const cleanedText = sanitizeExtractedText(rawText);
      const structuralNotes = extractionStats?.atsStructuralWarnings?.length
        ? `\nAutomated Structural Checks:\n- ${extractionStats.atsStructuralWarnings.join("\n- ")}\n`
        : "";

      const prompt = `Audit this candidate resume and produce the structured intelligence report.\n${structuralNotes}\n---\n${cleanedText}\n---`;

      let report = null;
      let lastErr = null;

      for (const modelId of MODEL_CANDIDATES) {
        try {
          report = await callGeminiModel(modelId, cleanKey, prompt);
          break;
        } catch (err) {
          lastErr = err;
          if (err.status !== 404 && err.status !== 503) {
            throw err;
          }
        }
      }

      // Self-healing fallback: discover active Flash model if static names rotate
      if (!report) {
        const discoveredModel = await discoverActiveFlashModel(cleanKey);
        if (discoveredModel && !MODEL_CANDIDATES.includes(discoveredModel)) {
          report = await callGeminiModel(discoveredModel, cleanKey, prompt);
        } else {
          throw lastErr || new Error("No active Gemini Flash model available for this API key.");
        }
      }

      if (extractionStats?.atsStructuralWarnings?.length) {
        const existing = new Set(
          report.remote_audit.ats_formatting_risks.map((x) => x.toLowerCase())
        );
        for (const warn of extractionStats.atsStructuralWarnings) {
          if (!existing.has(warn.toLowerCase())) {
            report.remote_audit.ats_formatting_risks.unshift(warn);
          }
        }
      }

      return {
        report,
        cleanedText,
        markdown: formatAsMarkdown(report),
        jsonString: JSON.stringify(report, null, 2),
      };
    },
  };

  /* ---------------------------------------------------------
     5. End-to-End Pipeline Runner (Stages 1 + 2 Active)
     --------------------------------------------------------- */
  window.runTalentOSPipeline = async function () {
    const state = window.TalentOSState;
    const banner = document.getElementById("statusBanner");
    const pipeline = document.getElementById("pipelineSteps");
    const extractStep = pipeline?.querySelector('[data-step="extract"]');
    const auditStep = pipeline?.querySelector('[data-step="audit"]');
    const renderStep = pipeline?.querySelector('[data-step="render"]');
    const reportSection = document.getElementById("reportSection");
    const reportContent = document.getElementById("reportContent");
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
      pipeline.classList.remove("hidden");
      extractStep.className = "pipe-step active";
      auditStep.className = "pipe-step";
      renderStep.className = "pipe-step";

      // Stage 1: Document Extraction
      btnLabel.textContent = "1/3 Extracting Document...";
      const extracted = await window.TalentOSExtractor.extractFromFile(state.selectedFile);
      state.extractionStats = extracted.stats;
      extractStep.className = "pipe-step done";

      // Stage 2: Gemini 5-Tag Epistemic Verification
      auditStep.className = "pipe-step active";
      btnLabel.textContent = "2/3 Running Epistemic Audit...";
      const aiResult = await window.TalentOSAIEngine.auditResume(
        extracted.rawText,
        state.apiKey,
        extracted.stats
      );

      state.extractedText = aiResult.cleanedText;
      state.auditReport = aiResult.report;
      state.reportMarkdown = aiResult.markdown;
      state.reportJson = aiResult.jsonString;
      auditStep.className = "pipe-step done";

      // Stage 3: Render
      renderStep.className = "pipe-step active";
      btnLabel.textContent = "3/3 Building Briefing...";

      rawTextContent.textContent = aiResult.cleanedText;
      reportSection.classList.remove("hidden");

      if (typeof window.renderTalentOSReport === "function") {
        window.renderTalentOSReport(aiResult.report);
      } else {
        const pre = document.createElement("pre");
        pre.style.cssText =
          "background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:14px;white-space:pre-wrap;font-size:0.84rem;line-height:1.55;margin:0;";
        pre.textContent = aiResult.markdown;
        reportContent.innerHTML = "";
        reportContent.appendChild(pre);
        rawDrawer.open = false;
      }

      renderStep.className = "pipe-step done";
      setAlert(
        `Audit Complete for ${aiResult.report.snapshot.full_name} — Remote Score: ${aiResult.report.remote_audit.remote_readiness_score}/10.`,
        "success"
      );
    } catch (err) {
      setAlert(err.message || "Pipeline execution failed.", "error");
    } finally {
      btn.disabled = false;
      spinner.classList.add("hidden");
      btnLabel.textContent = "Run Epistemic Resume Audit";
    }
  };
})();
