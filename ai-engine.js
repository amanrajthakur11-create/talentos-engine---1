/* =========================================================
   TalentOS V3.1 — Cognitive Orchestration & Reclamation Engine
   - Cryptographic session isolation (auditId + sessionNonce)
   - Pre-flight ground-problem & swapped-input diagnostics
   - Jittered exponential backoff & mobile tab-refresh recovery
   - Evidence-weighted Q&A proof scorer (live -> 100/100 meter)
   - Dual-pass Human-Scrubber verification & 1-tap bullet polish
   ========================================================= */

(function initTalentOSAIEngine() {
  "use strict";

  const SESSION_STORAGE_KEY = "talentos_active_session_v3";
  let activeAbortController = null;

  /* ---------------------------------------------------------
     1. Cryptographic Session & State Isolation
     --------------------------------------------------------- */
  function generateSecureId(prefix = "tos") {
    try {
      if (window.crypto && typeof window.crypto.getRandomValues === "function") {
        const arr = new Uint32Array(3);
        window.crypto.getRandomValues(arr);
        return `${prefix}_${Date.now().toString(36)}_${Array.from(arr)
          .map((n) => n.toString(36))
          .join("")}`;
      }
    } catch (_) {}
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  }

  function getOrCreateSessionNonce() {
    try {
      let nonce = sessionStorage.getItem("talentos_session_nonce_v3");
      if (!nonce) {
        nonce = generateSecureId("nonce");
        sessionStorage.setItem("talentos_session_nonce_v3", nonce);
      }
      return nonce;
    } catch (_) {
      return generateSecureId("nonce");
    }
  }

  const engineState = (window.TalentOSEngineState = {
    sessionNonce: getOrCreateSessionNonce(),
    auditId: "",
    companyName: "",
    jdText: "",
    extraContext: "",
    resumeText: "",
    resumeMeta: null,
    psychometrics: null,
    matchReport: null,
    qaAnswers: {}, // { [questionId]: { answer, pointsReclaimed, maxPoints, qualityTier, coachingTip } }
    builtResume: null,
    updatedAt: 0,
  });

  function persistSessionSnapshot() {
    try {
      engineState.updatedAt = Date.now();
      sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(engineState));
    } catch (_) {
      // Ignore quota limits on very large documents
    }
  }

  function restoreSavedSession() {
    try {
      const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
      if (!raw) return null;
      const saved = JSON.parse(raw);
      if (!saved || !saved.matchReport) return null;

      Object.assign(engineState, saved);
      return engineState;
    } catch (_) {
      return null;
    }
  }

  function clearSession() {
    engineState.auditId = "";
    engineState.companyName = "";
    engineState.jdText = "";
    engineState.extraContext = "";
    engineState.resumeText = "";
    engineState.resumeMeta = null;
    engineState.psychometrics = null;
    engineState.matchReport = null;
    engineState.qaAnswers = {};
    engineState.builtResume = null;
    try {
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
    } catch (_) {}
  }

  /* ---------------------------------------------------------
     2. Input Hygiene, Smart Truncation & Ground-Problem Checks
     --------------------------------------------------------- */
  function preserveHeadAndTail(text, maxChars) {
    const clean = String(text || "").trim();
    if (clean.length <= maxChars) return clean;
    const headLen = Math.floor(maxChars * 0.72);
    const tailLen = maxChars - headLen - 40;
    return `${clean.slice(0, headLen)}\n\n[...middle section condensed for length...]\n\n${clean.slice(
      -tailLen
    )}`;
  }

  function cleanJobDescription(rawJd) {
    let jd = String(rawJd || "").trim();
    // Strip standard trailing EEO / legal boilerplate paragraphs so signal stays concentrated
    jd = jd.replace(
      /\n+(?:equal opportunity employer|eeo statement|accommodation statement|privacy notice for applicants)[\s\S]{0,1200}$/i,
      ""
    );
    return preserveHeadAndTail(jd, 26000);
  }

  function computeTokenOverlap(textA, textB) {
    const toSet = (s) =>
      new Set(
        String(s || "")
          .toLowerCase()
          .replace(/[^a-z0-9\s]/g, " ")
          .split(/\s+/)
          .filter((w) => w.length > 4)
      );
    const setA = toSet(textA);
    const setB = toSet(textB);
    if (setA.size < 15 || setB.size < 15) return 0;

    let intersection = 0;
    for (const w of setA) {
      if (setB.has(w)) intersection++;
    }
    return intersection / Math.min(setA.size, setB.size);
  }

  function runPreflightDiagnostics(companyName, jdText, resumeText, resumeMeta) {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      throw new Error("You appear to be offline. Reconnect to the internet and retry.");
    }
    if (!companyName || companyName.trim().length < 2) {
      throw new Error("Please enter the target Company Name.");
    }
    if (!jdText || jdText.trim().split(/\s+/).length < 15) {
      throw new Error("Please paste a complete Job Description (at least 15 words).");
    }
    if (!resumeText || resumeText.trim().split(/\s+/).length < 25) {
      throw new Error("Resume text is too short. Upload a valid .pdf/.docx or paste full text.");
    }

    // Catch accidental duplicate paste (JD pasted into Resume box or vice versa)
    const overlap = computeTokenOverlap(jdText, resumeText);
    if (overlap > 0.78) {
      throw new Error(
        "The Job Description and Resume appear nearly identical. Please ensure your candidate resume is attached in Column 02."
      );
    }

    // Detect future-date typos (e.g., 2028, 2029)
    const currentYear = new Date().getFullYear();
    const years = resumeText.match(/\b20[2-9]\d\b/g) || [];
    const invalidFutureYear = years.find((y) => parseInt(y, 10) > currentYear + 1);
    const warnings = Array.isArray(resumeMeta?.warnings) ? [...resumeMeta.warnings] : [];
    if (invalidFutureYear) {
      warnings.push(`Future year typo detected in resume (${invalidFutureYear})`);
    }

    return { warnings };
  }

  /* ---------------------------------------------------------
     3. Progress Stage Controller & Jittered Retry Fetch
     --------------------------------------------------------- */
  function setAuditStage(stageName, state) {
    const card = document.getElementById("auditProgressCard");
    if (!card) return;
    card.classList.remove("hidden");
    const steps = card.querySelectorAll(".pipe-step");
    steps.forEach((step) => {
      if (step.dataset.stage === stageName) {
        step.classList.remove("active", "done");
        if (state) step.classList.add(state);
      }
    });
  }

  function resetAuditStages() {
    const card = document.getElementById("auditProgressCard");
    if (!card) return;
    card.classList.add("hidden");
    card.querySelectorAll(".pipe-step").forEach((s) => s.classList.remove("active", "done"));
  }

  async function fetchJsonWithRetry(url, payload, options = {}) {
    const maxRetries = options.maxRetries ?? 2;
    const onRetry = typeof options.onRetry === "function" ? options.onRetry : null;

    if (activeAbortController) {
      try {
        activeAbortController.abort();
      } catch (_) {}
    }
    activeAbortController = new AbortController();

    let attempt = 0;
    while (true) {
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(options.headers || {}),
          },
          body: JSON.stringify(payload),
          signal: activeAbortController.signal,
        });

        const data = await res.json().catch(() => ({}));

        if (res.ok && data && data.ok !== false) {
          return data;
        }

        const retryable = [429, 502, 503, 504].includes(res.status);
        if (retryable && attempt < maxRetries) {
          attempt += 1;
          const jitterMs = 900 * attempt + Math.floor(Math.random() * 600);
          if (onRetry) onRetry(attempt, maxRetries);
          await new Promise((r) => setTimeout(r, jitterMs));
          continue;
        }

        throw new Error(
          data?.error || data?.message || `Server returned status ${res.status}. Please retry.`
        );
      } catch (err) {
        if (err?.name === "AbortError") {
          throw new Error("Previous request cancelled.");
        }
        const isNetworkError =
          err instanceof TypeError || /network|failed to fetch|load failed/i.test(err?.message || "");
        if (isNetworkError && attempt < maxRetries) {
          attempt += 1;
          const jitterMs = 1000 * attempt + Math.floor(Math.random() * 500);
          if (onRetry) onRetry(attempt, maxRetries);
          await new Promise((r) => setTimeout(r, jitterMs));
          continue;
        }
        throw err;
      }
    }
  }

  /* ---------------------------------------------------------
     4. Step 1: 100-Point Forensic Match Execution
     --------------------------------------------------------- */
  async function runForensicMatch({
    companyName,
    jdText,
    extraContext = "",
    resumeText,
    resumeMeta = null,
    onStatusUpdate = null,
  }) {
    const cleanCompany = String(companyName || "").trim();
    const cleanJd = cleanJobDescription(jdText);
    const cleanResume = preserveHeadAndTail(resumeText, 30000);

    const extractedMeta =
      resumeMeta ||
      (window.TalentOSExtractor
        ? window.TalentOSExtractor.extractMetadata(cleanResume)
        : { fullName: "Candidate", wordCount: cleanResume.split(/\s+/).length });

    const preflight = runPreflightDiagnostics(
      cleanCompany,
      cleanJd,
      cleanResume,
      extractedMeta
    );
    extractedMeta.warnings = preflight.warnings;

    // Run local stylometric & psychometric profiling before calling backend
    setAuditStage("parse", "active");
    const psychometrics = window.TalentOSHumanScrubber
      ? window.TalentOSHumanScrubber.analyzeText(cleanResume, { jdText: cleanJd })
      : null;
    setAuditStage("parse", "done");

    setAuditStage("decode", "active");
    const stageTimer1 = setTimeout(() => {
      setAuditStage("decode", "done");
      setAuditStage("autopsy", "active");
    }, 2400);

    const stageTimer2 = setTimeout(() => {
      setAuditStage("autopsy", "done");
      setAuditStage("questions", "active");
    }, 5200);

    const auditId = generateSecureId("audit");

    try {
      const report = await fetchJsonWithRetry(
        "/api/match-jd",
        {
          auditId,
          sessionNonce: engineState.sessionNonce,
          companyName: cleanCompany,
          jdText: cleanJd,
          extraContext: String(extraContext || "").trim(),
          resumeText: cleanResume,
          resumeMeta: extractedMeta,
          psychometrics,
        },
        {
          maxRetries: 2,
          onRetry: (attempt, max) => {
            if (typeof onStatusUpdate === "function") {
              onStatusUpdate(`High demand — stabilizing forensic slot (retry ${attempt}/${max})...`);
            }
          },
        }
      );

      clearTimeout(stageTimer1);
      clearTimeout(stageTimer2);
      setAuditStage("decode", "done");
      setAuditStage("autopsy", "done");
      setAuditStage("questions", "done");

      // Hydrate fresh engine state
      engineState.auditId = report.auditId || auditId;
      engineState.companyName = cleanCompany;
      engineState.jdText = cleanJd;
      engineState.extraContext = String(extraContext || "").trim();
      engineState.resumeText = cleanResume;
      engineState.resumeMeta = extractedMeta;
      engineState.psychometrics = psychometrics;
      engineState.matchReport = report;
      engineState.qaAnswers = {};
      engineState.builtResume = null;
      persistSessionSnapshot();

      if (typeof window.renderTalentOSReport === "function") {
        window.renderTalentOSReport(report, cleanResume, extractedMeta);
      }

      return report;
    } catch (err) {
      clearTimeout(stageTimer1);
      clearTimeout(stageTimer2);
      resetAuditStages();
      throw err;
    }
  }

  /* ---------------------------------------------------------
     5. Live Evidence-Weighted Q&A Proof Scorer (-> 100/100)
     --------------------------------------------------------- */
  function scoreOperationalProof(answerText, maxPoints) {
    const clean = String(answerText || "").trim();
    if (!clean) {
      return {
        pointsReclaimed: 0,
        qualityTier: "unanswered",
        coachingTip: "",
      };
    }

    const words = clean.split(/\s+/).filter(Boolean);
    if (words.length < 3) {
      return {
        pointsReclaimed: 0,
        qualityTier: "too_short",
        coachingTip: "Add a specific example, tool, or number so the builder can weave it in.",
      };
    }

    const hasMetric = /(?:[$₹€£]?\d+(?:[.,]\d+)?%?|\b\d+\s*(?:clients|accounts|users|reps|engineers|days|hours|weeks|months|years|lpa|cr|k|m|deals|tickets|leads)\b)/i.test(
      clean
    );
    const hasToolOrWorkflow =
      /\b(?:crm|ats|sql|python|excel|hubspot|salesforce|zoho|jira|sap|aws|gcp|api|sla|sop|kpi|pipeline|outbound|onboarding|escalation|forecasting|automation|dashboard|lean|agile|scrum)\b/i.test(
        clean
      ) || /\b[A-Z][a-zA-Z0-9.+#-]{2,}\b/.test(clean);
    const hasActionVerb =
      /\b(?:built|closed|managed|led|fixed|cut|reduced|grew|increased|launched|resolved|trained|audited|migrated|negotiated|handled|designed|ran|created|improved|delivered)\b/i.test(
        clean
      );

    // Full 100% reclamation when answer supplies real metric + workflow/action proof
    if (hasMetric && (hasToolOrWorkflow || hasActionVerb || words.length >= 8)) {
      return {
        pointsReclaimed: maxPoints,
        qualityTier: "verified_strong",
        coachingTip: `Full +${maxPoints} pts reclaimed — strong concrete proof ready for your resume.`,
      };
    }

    // 75% reclamation when answer describes real workflow/tool/action without numbers
    if ((hasToolOrWorkflow || hasActionVerb) && words.length >= 6) {
      const partial = Math.max(1, Math.round(maxPoints * 0.75));
      const missingPts = maxPoints - partial;
      return {
        pointsReclaimed: partial,
        qualityTier: "contextual_good",
        coachingTip:
          missingPts > 0
            ? `+${partial}/${maxPoints} pts reclaimed — add a rough number, %, or team/deal scale to unlock the final +${missingPts} pt.`
            : `Full +${maxPoints} pts reclaimed.`,
      };
    }

    // 35% reclamation for brief/vague statements
    const minimal = Math.max(1, Math.floor(maxPoints * 0.35));
    return {
      pointsReclaimed: minimal,
      qualityTier: "needs_detail",
      coachingTip: `+${minimal}/${maxPoints} pts reclaimed — mention the exact tool used and what changed in numbers to claim all ${maxPoints} pts.`,
    };
  }

  function evaluateQaAnswer(questionId, answerText) {
    const report = engineState.matchReport;
    if (!report || !Array.isArray(report.deductions)) {
      return getLiveScoreSummary();
    }

    const deduction = report.deductions.find((d) => d.id === questionId);
    if (!deduction) {
      return getLiveScoreSummary();
    }

    const trimmed = String(answerText || "").trim();
    if (!trimmed) {
      delete engineState.qaAnswers[questionId];
    } else {
      const evaluation = scoreOperationalProof(trimmed, deduction.pointsLost);
      engineState.qaAnswers[questionId] = {
        id: questionId,
        gapTitle: deduction.gapTitle,
        targetSection: deduction.targetSection,
        question: deduction.question,
        answer: trimmed,
        maxPoints: deduction.pointsLost,
        ...evaluation,
      };
    }

    persistSessionSnapshot();
    const summary = getLiveScoreSummary();
    return {
      ...summary,
      questionResult: engineState.qaAnswers[questionId] || {
        pointsReclaimed: 0,
        maxPoints: deduction.pointsLost,
        qualityTier: "unanswered",
        coachingTip: "",
      },
    };
  }

  function getLiveScoreSummary() {
    const report = engineState.matchReport;
    if (!report) {
      return {
        initialScore: 0,
        projectedScore: 0,
        totalReclaimed: 0,
        answeredCount: 0,
        totalQuestions: 0,
        remainingGapPoints: 0,
      };
    }

    const totalQuestions = Array.isArray(report.deductions) ? report.deductions.length : 0;
    let totalReclaimed = 0;
    let answeredCount = 0;

    for (const entry of Object.values(engineState.qaAnswers || {})) {
      if (entry && entry.answer && entry.answer.trim().length > 0) {
        answeredCount += 1;
        totalReclaimed += Number(entry.pointsReclaimed) || 0;
      }
    }

    const initialScore = Number(report.initialScore) || 0;
    const projectedScore = Math.min(100, initialScore + totalReclaimed);
    const remainingGapPoints = Math.max(0, 100 - projectedScore);

    return {
      initialScore,
      projectedScore,
      totalReclaimed,
      answeredCount,
      totalQuestions,
      remainingGapPoints,
    };
  }

  /* ---------------------------------------------------------
     6. Step 2: Human-Mind Resume Synthesis + Dual Scrubber Pass
     --------------------------------------------------------- */
  async function buildAlignedResume(options = {}) {
    if (!engineState.matchReport || !engineState.resumeText) {
      throw new Error("Please run the 100-Point Forensic Match first.");
    }

    const scoreSummary = getLiveScoreSummary();
    const qaResponses = Object.values(engineState.qaAnswers || {}).filter(
      (item) => item && item.answer && item.answer.trim().length > 0
    );

    const response = await fetchJsonWithRetry(
      "/api/build-resume",
      {
        mode: "full_build",
        auditId: engineState.auditId,
        sessionNonce: engineState.sessionNonce,
        companyName: engineState.companyName,
        jdText: engineState.jdText,
        extraContext: engineState.extraContext,
        resumeText: engineState.resumeText,
        matchReport: engineState.matchReport,
        qaResponses,
        initialScore: scoreSummary.initialScore,
        reclaimedScore: scoreSummary.projectedScore,
      },
      {
        maxRetries: 2,
        onRetry: (attempt, max) => {
          if (typeof options.onStatusUpdate === "function") {
            options.onStatusUpdate(`Polishing human narrative (retry ${attempt}/${max})...`);
          }
        },
      }
    );

    let finalResume = response.resume;

    // Second deterministic client-side anti-buzzword & stylometry pass
    if (window.TalentOSHumanScrubber && finalResume) {
      const scrubbed = window.TalentOSHumanScrubber.auditAndScrubResume(finalResume, {
        jdText: engineState.jdText,
      });
      finalResume = scrubbed.resume;
      finalResume.humanAudit = scrubbed.report;
    }

    finalResume.scoreSummary = {
      initialScore: scoreSummary.initialScore,
      reclaimedScore: scoreSummary.projectedScore,
    };

    engineState.builtResume = finalResume;
    persistSessionSnapshot();

    if (typeof window.renderTalentOSStudio === "function") {
      window.renderTalentOSStudio(finalResume, engineState);
    }

    return finalResume;
  }

  /* ---------------------------------------------------------
     7. One-Tap Single-Bullet Micro-Refiner (Shorten / Plain)
     --------------------------------------------------------- */
  async function refineSingleBullet(bulletText, action = "plain_english") {
    const clean = String(bulletText || "").trim();
    if (!clean) throw new Error("Empty bullet cannot be refined.");

    const data = await fetchJsonWithRetry(
      "/api/build-resume",
      {
        mode: "refine_bullet",
        bulletText: clean,
        action,
        jdContext: `${engineState.companyName} — ${
          engineState.matchReport?.targetRoleTitle || ""
        }`,
      },
      { maxRetries: 1 }
    );

    let refined = data.refinedText || clean;
    if (window.TalentOSHumanScrubber) {
      refined = window.TalentOSHumanScrubber.scrubAndHumanizeText(refined);
    }
    return refined;
  }

  /* ---------------------------------------------------------
     8. Admin Direct Forensic Audit Bridge
     --------------------------------------------------------- */
  async function runAdminDirectAudit({ rawJdAndCompany = "", resumeText, resumeMeta = null }) {
    const cleanResume = preserveHeadAndTail(resumeText, 30000);
    const trimmedJd = String(rawJdAndCompany || "").trim();

    let companyName = "Admin Direct Benchmark";
    let jdText =
      "Target Role: High-Ownership Remote & Enterprise Operator. Requires proven KPI execution, clean CRM/workflow hygiene, autonomous escalation handling, and clear quantified impact.";

    if (trimmedJd.length >= 30) {
      const firstLine = trimmedJd.split(/\r?\n/)[0].trim();
      companyName = firstLine.length <= 60 ? firstLine : "Target Organization";
      jdText = trimmedJd;
    }

    return await runForensicMatch({
      companyName,
      jdText,
      extraContext: "Initiated via Authenticated Admin Intelligence Workbench",
      resumeText: cleanResume,
      resumeMeta,
    });
  }

  window.TalentOSAIEngine = {
    runForensicMatch,
    evaluateQaAnswer,
    getLiveScoreSummary,
    buildAlignedResume,
    refineSingleBullet,
    runAdminDirectAudit,
    restoreSavedSession,
    clearSession,
    getState: () => engineState,
  };
})();
