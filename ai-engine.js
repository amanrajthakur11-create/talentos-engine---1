/* =========================================================
   TalentOS — Segment 3 (V1.1): Deep Forensic Core + Calibration
   - Pure raw text hygiene (fixes PDF kerning splits cleanly)
   - Extracts Education, Credentials & Languages
   - Merges candidate gap-question replies into Master Profile
   ========================================================= */

(function initTalentOSAIEngine() {
  const MODEL_CANDIDATES = ["gemini-3.5-flash", "gemini-3.5-pro", "gemini-3.5-flash-lite"];
  const MODEL_CACHE_KEY = "talentos_deep_model_id";
  const API_BASE = "https://generativelanguage.googleapis.com/v1beta/models";
  const REQUEST_TIMEOUT_MS = 120000;

  const SYSTEM_INSTRUCTION = `
You are an elite Reverse Recruiting Forensic Resume Intelligence Engine for Indian professionals targeting global remote roles.
Your #1 mandate is EXHAUSTIVE ACCURACY: scrub every line, header, bullet, date, credential, language, tool, and metric so ZERO details are missed.

Strict Forensic & Epistemic Rules:
1. NEVER invent, embellish, or assume unstated facts. Every extracted claim must map strictly to the provided resume text (and verified candidate replies, if supplied).
2. Extract EVERYTHING without truncation:
   - Extract EVERY role, internship, freelance stint, and major project in experience_breakdown in reverse-chronological order.
   - Preserve EVERY concrete number, percentage, currency figure, volume, team size, and deliverable in key_outcomes.
   - Extract EVERY hard skill, software tool, CRM, and platform mentioned anywhere in the resume.
   - Extract ALL degrees, diplomas, certifications, and GPAs in education_and_credentials, and ALL spoken/written languages in languages.
3. Apply epistemic verification rigorously to every experience entry:
   - "Verified": Explicitly stated with concrete metrics, tools, or verifiable deliverables.
   - "Derived": Logically calculated from stated facts (e.g., exact cumulative experience across roles).
   - "Inferred": Strongly implied by workflow or domain context, but lacks explicit proof.
   - "Missing": Expected for global remote hiring, but absent (e.g., unquantified duties, missing months, no timezone overlap).
   - "Conflicting": Overlapping employment dates, inconsistent role titles, or contradictory timelines.
4. Evaluate remote_readiness_score honestly (1-10) based on distributed/async evidence, measurable business impact, global market clarity, and ATS cleanliness.
5. Generate 4 to 6 surgical_gap_questions targeting missing remote deal-breakers (US/UK/EU timezone overlap tolerance, notice period, compensation floor) and specific unquantified achievements.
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
      education_and_credentials: {
        type: "ARRAY",
        items: {
          type: "OBJECT",
          properties: {
            credential: { type: "STRING" },
            institution: { type: "STRING" },
            year_or_status: { type: "STRING" },
            score_or_detail: { type: "STRING" },
          },
          required: ["credential", "institution", "year_or_status", "score_or_detail"],
        },
      },
      languages: {
        type: "ARRAY",
        items: { type: "STRING" },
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
      "education_and_credentials",
      "languages",
      "remote_audit",
      "missing_dealbreakers",
      "surgical_gap_questions",
    ],
  };

  /* ---------------------------------------------------------
     1. Pure Pre-AI Text Hygiene (Kerning + Divider Cleanup)
     --------------------------------------------------------- */
  function sanitizeExtractedText(rawText) {
    return rawText
      .replace(/^[_\-=•·\s]{6,}$/gm, "")
      // Fix capital-led PDF kerning split (e.g., "D igital" -> "Digital"), preserving "A " and "I "
      .replace(/\b([B-HJ-Z])\s+([a-z]{2,})\b/g, "$1$2")
      // Fix mid-word lowercase PDF kerning split (e.g., "Googl e" -> "Google", "Shi p ping" -> "Shipping")
      .replace(/\b([A-Za-z]{2,})\s+([a-z])\s+([a-z]{2,})\b/g, "$1$2$3")
      .replace(/\b([A-Za-z]{4,})\s+([a-z])\b/g, (match, left, single) => {
        if (single === "a" || single === "s") return match;
        return left + single;
      })
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  function getLiveDateBanner() {
    const todayStr = new Date().toLocaleDateString("en-US", {
      month: "long",
      day: "numeric",
      year: "numeric",
    });
    return `System Reference Date: ${todayStr}. Any employment or education dates on or before ${todayStr} are historical/current, NOT future dates.`;
  }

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

  async function discoverActiveDeepModel(apiKey) {
    try {
      const res = await fetch(`${API_BASE}?key=${encodeURIComponent(apiKey)}`);
      if (!res.ok) return null;
      const data = await res.json();
      const models = (data.models || []).filter(
        (m) =>
          Array.isArray(m.supportedGenerationMethods) &&
          m.supportedGenerationMethods.includes("generateContent") &&
          /gemini/i.test(m.name) &&
          !/embedding|imagen|veo|tts|audio|robotics/i.test(m.name)
      );
      if (!models.length) return null;
      models.sort((a, b) => {
        const aNonLite = /lite/i.test(a.name) ? 0 : 1;
        const bNonLite = /lite/i.test(b.name) ? 0 : 1;
        if (bNonLite !== aNonLite) return bNonLite - aNonLite;
        return b.name.localeCompare(a.name);
      });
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
            maxOutputTokens: 8192,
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
        throw new Error("Deep analysis exceeded 120s limit. Check mobile signal and retry.");
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  async function runWithModelFallback(cleanKey, prompt) {
    const cached = localStorage.getItem(MODEL_CACHE_KEY);
    const orderedModels = cached
      ? [cached, ...MODEL_CANDIDATES.filter((m) => m !== cached)]
      : [...MODEL_CANDIDATES];

    let report = null;
    let usedModel = null;
    let lastErr = null;

    for (const modelId of orderedModels) {
      try {
        report = await callGeminiModel(modelId, cleanKey, prompt);
        usedModel = modelId;
        break;
      } catch (err) {
        lastErr = err;
        if (err.status === 404 && cached === modelId) {
          localStorage.removeItem(MODEL_CACHE_KEY);
        }
        if (err.status !== 404 && err.status !== 503) {
          throw err;
        }
      }
    }

    if (!report) {
      const discoveredModel = await discoverActiveDeepModel(cleanKey);
      if (discoveredModel && !orderedModels.includes(discoveredModel)) {
        report = await callGeminiModel(discoveredModel, cleanKey, prompt);
        usedModel = discoveredModel;
      } else {
        throw lastErr || new Error("No active Gemini model available for this API key.");
      }
    }

    if (usedModel) {
      localStorage.setItem(MODEL_CACHE_KEY, usedModel);
    }

    return { report, usedModel };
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
      lines.push("## 2. Education & Credentials");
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
     3. Public AI Engine Interface (Audit + Calibration)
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

      const prompt = `${getLiveDateBanner()}\n\nPerform an exhaustive, line-by-line forensic audit of this candidate resume. Extract every role, degree, certification, language, skill, tool, date, and metric.\n${structuralNotes}\n---\n${cleanedText}\n---`;

      const { report, usedModel } = await runWithModelFallback(cleanKey, prompt);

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
        usedModel,
        cleanedText,
        markdown: formatAsMarkdown(report),
        jsonString: JSON.stringify(report, null, 2),
      };
    },

    async calibrateWithAnswers(existingReport, candidateReplies, apiKey) {
      const cleanKey = (apiKey || "").trim();
      if (cleanKey.length < 30) {
        throw new Error("Missing or invalid Gemini API key.");
      }
      if (!candidateReplies || candidateReplies.trim().length < 5) {
        throw new Error("Paste the candidate's replies before calibrating.");
      }

      const prompt = [
        getLiveDateBanner(),
        "",
        "You are calibrating an existing Candidate Intelligence Report with verified answers supplied directly by the candidate.",
        "Rules:",
        "1. Merge every confirmed fact, metric, tool name, shift overlap window, notice period, and compensation floor from CANDIDATE REPLIES into the JSON report.",
        "2. Upgrade experience tags from 'Missing' or 'Inferred' to 'Verified' wherever the candidate supplied concrete facts/metrics, and update audit_note accordingly.",
        "3. Remove resolved items from missing_dealbreakers and surgical_gap_questions (keep only genuinely unanswered items, or return empty arrays if all gaps are closed).",
        "4. Recalculate remote_readiness_score accurately based on the newly verified profile.",
        "",
        "EXISTING REPORT JSON:",
        JSON.stringify(existingReport, null, 2),
        "",
        "CANDIDATE REPLIES:",
        candidateReplies.trim(),
      ].join("\n");

      const { report, usedModel } = await runWithModelFallback(cleanKey, prompt);

      return {
        report,
        usedModel,
        markdown: formatAsMarkdown(report),
        jsonString: JSON.stringify(report, null, 2),
      };
    },
  };

  /* ---------------------------------------------------------
     4. End-to-End Pipeline Runner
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

      btnLabel.textContent = "1/3 Extracting All Text & Tables...";
      const extracted = await window.TalentOSExtractor.extractFromFile(state.selectedFile);
      state.extractionStats = extracted.stats;
      extractStep.className = "pipe-step done";

      auditStep.className = "pipe-step active";
      const startTime = Date.now();
      btnLabel.textContent = "2/3 Deep Scrubbing Roles & Dates (1s)...";
      elapsedTimer = setInterval(() => {
        const secs = Math.floor((Date.now() - startTime) / 1000);
        let phase = "Scrubbing Roles & Dates";
        if (secs >= 25) phase = "Verifying Metrics & ATS Risks";
        else if (secs >= 12) phase = "Auditing Outcomes & Credentials";
        btnLabel.textContent = `2/3 ${phase} (${secs}s)...`;
      }, 1000);

      const aiResult = await window.TalentOSAIEngine.auditResume(
        extracted.rawText,
        state.apiKey,
        extracted.stats
      );

      stopElapsedTimer();
      const totalSecs = ((Date.now() - startTime) / 1000).toFixed(1);

      state.extractedText = aiResult.cleanedText;
      state.auditReport = aiResult.report;
      state.reportMarkdown = aiResult.markdown;
      state.reportJson = aiResult.jsonString;
      auditStep.className = "pipe-step done";

      renderStep.className = "pipe-step active";
      btnLabel.textContent = "3/3 Building Executive Cards...";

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
        `Deep Audit Complete in ${totalSecs}s (${aiResult.usedModel}) — ${aiResult.report.snapshot.full_name} · Remote Score: ${aiResult.report.remote_audit.remote_readiness_score}/10.`,
        "success"
      );
    } catch (err) {
      stopElapsedTimer();
      setAlert(err.message || "Pipeline execution failed.", "error");
    } finally {
      stopElapsedTimer();
      btn.disabled = false;
      spinner.classList.add("hidden");
      btnLabel.textContent = "Run Epistemic Resume Audit";
    }
  };
})();
