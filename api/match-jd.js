/* =========================================================
   TalentOS V3.1 — Stateless 100-Point Forensic JD-Match Engine
   Endpoint: POST /api/match-jd
   - Strict per-request isolation (zero shared state across users)
   - Company DNA & Latent Hiring-Pain Decoder
   - 3-Perspective Silent Rejection Autopsy
   - Zero-Sum 100-Point Mathematical Ledger (35 / 30 / 20 / 15)
   - Subconscious Talent Mining: 1 Job-Cracking Question per
     negative mark (up to 50 precision diagnostic questions)
   ========================================================= */

export const config = {
  maxDuration: 60,
};

const GEMINI_MODEL = "gemini-2.5-flash";

/* ---------------------------------------------------------
   1. Safe JSON Extraction & Repair
   --------------------------------------------------------- */
function parseGeminiJson(rawText) {
  const cleaned = String(rawText || "")
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch (_) {
    const firstBrace = cleaned.indexOf("{");
    const lastBrace = cleaned.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
    }
    throw new Error("AI response was not valid structured JSON.");
  }
}

/* ---------------------------------------------------------
   2. Zero-Sum Arithmetic Ledger Reconciler
      Guarantees:
      - Sum of pillar scores === initialScore
      - 100 - sum(deductions.pointsLost) === initialScore
      - Every deduction item has valid severity, question & hint
   --------------------------------------------------------- */
const PILLAR_CONFIG = {
  roleExecution: { max: 35, label: "Core Role Execution & KPIs" },
  skillsAndTools: { max: 30, label: "Hard Skills, Tools & Domain" },
  psychologyAndSeniority: { max: 20, label: "Psychological Posture & Seniority" },
  atsAndScannability: { max: 15, label: "ATS Health & 7-Sec Scannability" },
};

function normalizePillarKey(rawKey) {
  const k = String(rawKey || "").toLowerCase();
  if (k.includes("skill") || k.includes("tool") || k.includes("domain") || k.includes("tech")) {
    return "skillsAndTools";
  }
  if (k.includes("psych") || k.includes("senior") || k.includes("posture") || k.includes("culture")) {
    return "psychologyAndSeniority";
  }
  if (k.includes("ats") || k.includes("scan") || k.includes("format") || k.includes("structure")) {
    return "atsAndScannability";
  }
  return "roleExecution";
}

function reconcileScoreLedger(rawResult, psychometricInput = {}) {
  const rawDeductions = Array.isArray(rawResult?.deductions) ? rawResult.deductions : [];

  // Clean and bound up to 50 diagnostic deductions
  const deductions = rawDeductions
    .slice(0, 50)
    .map((item, idx) => {
      const pillarKey = normalizePillarKey(item?.pillarKey || item?.pillar);
      const pts = Math.max(1, Math.min(6, Math.round(Number(item?.pointsLost) || 2)));
      return {
        id: `q_${idx + 1}`,
        pointsLost: pts,
        pillarKey,
        pillar: PILLAR_CONFIG[pillarKey].label,
        gapTitle: String(item?.gapTitle || `Alignment Gap #${idx + 1}`).trim(),
        severity: ["critical", "major", "minor"].includes(String(item?.severity).toLowerCase())
          ? String(item.severity).toLowerCase()
          : pts >= 4
          ? "critical"
          : pts >= 2
          ? "major"
          : "minor",
        whyItHurts: String(
          item?.whyItHurts || "Reduces hiring manager confidence during initial screening."
        ).trim(),
        question: String(
          item?.question ||
            "Can you share a concrete example with numbers or tools from your past roles that proves this capability?"
        ).trim(),
        answerHint: String(
          item?.answerHint ||
            "Include the exact tool/process you used, volume/scale handled, and the measurable result."
        ).trim(),
        targetSection: String(item?.targetSection || "Experience").trim(),
      };
    })
    .filter((d) => d.question.length >= 10);

  // Sum deductions per pillar and cap each pillar's deductions at its max weight
  const pillarDeductionTotals = {
    roleExecution: 0,
    skillsAndTools: 0,
    psychologyAndSeniority: 0,
    atsAndScannability: 0,
  };

  const finalDeductions = [];
  for (const d of deductions) {
    const maxForPillar = PILLAR_CONFIG[d.pillarKey].max;
    const remainingRoom = maxForPillar - pillarDeductionTotals[d.pillarKey];
    if (remainingRoom <= 0) continue;

    const adjustedPts = Math.min(d.pointsLost, remainingRoom);
    pillarDeductionTotals[d.pillarKey] += adjustedPts;
    finalDeductions.push({
      ...d,
      id: `q_${finalDeductions.length + 1}`,
      pointsLost: adjustedPts,
    });
  }

  // Ensure at least 1 subtle refinement question even on near-perfect resumes
  if (finalDeductions.length === 0) {
    finalDeductions.push({
      id: "q_1",
      pointsLost: 2,
      pillarKey: "roleExecution",
      pillar: PILLAR_CONFIG.roleExecution.label,
      gapTitle: "Flagship Executive Proof Amplification",
      severity: "minor",
      whyItHurts: "Adding one signature before-and-after metric locks in top-1% interview priority.",
      question:
        "What is the single strongest measurable outcome you delivered in your most recent role that directly solves this team's core challenge?",
      answerHint: "State the starting baseline, your specific action, and the final percentage or revenue/time gain.",
      targetSection: "Experience",
    });
    pillarDeductionTotals.roleExecution = 2;
  }

  const pillars = {
    roleExecution: {
      score: PILLAR_CONFIG.roleExecution.max - pillarDeductionTotals.roleExecution,
      max: PILLAR_CONFIG.roleExecution.max,
      label: PILLAR_CONFIG.roleExecution.label,
    },
    skillsAndTools: {
      score: PILLAR_CONFIG.skillsAndTools.max - pillarDeductionTotals.skillsAndTools,
      max: PILLAR_CONFIG.skillsAndTools.max,
      label: PILLAR_CONFIG.skillsAndTools.label,
    },
    psychologyAndSeniority: {
      score:
        PILLAR_CONFIG.psychologyAndSeniority.max -
        pillarDeductionTotals.psychologyAndSeniority,
      max: PILLAR_CONFIG.psychologyAndSeniority.max,
      label: PILLAR_CONFIG.psychologyAndSeniority.label,
    },
    atsAndScannability: {
      score: PILLAR_CONFIG.atsAndScannability.max - pillarDeductionTotals.atsAndScannability,
      max: PILLAR_CONFIG.atsAndScannability.max,
      label: PILLAR_CONFIG.atsAndScannability.label,
    },
  };

  const totalDeducted = finalDeductions.reduce((sum, item) => sum + item.pointsLost, 0);
  const initialScore = Math.max(0, Math.min(100, 100 - totalDeducted));

  const strengths = (Array.isArray(rawResult?.strengths) ? rawResult.strengths : [])
    .slice(0, 12)
    .map((s) => ({
      requirement: String(s?.requirement || "").trim(),
      evidence: String(s?.evidence || "").trim(),
      tier: String(s?.tier || "Verified Evidence").trim(),
    }))
    .filter((s) => s.requirement && s.evidence);

  const companyDna = {
    archetype: String(
      rawResult?.companyDna?.archetype ||
        psychometricInput?.targetJdPosture?.label ||
        "Precision Scale Operator"
    ).trim(),
    hiringStage: String(rawResult?.companyDna?.hiringStage || "Growth & Execution").trim(),
    coreBusinessPain: String(
      rawResult?.companyDna?.coreBusinessPain ||
        "Needs an autonomous operator who can deliver measurable outcomes quickly."
    ).trim(),
    latentExpectations: Array.isArray(rawResult?.companyDna?.latentExpectations)
      ? rawResult.companyDna.latentExpectations.slice(0, 5).map((x) => String(x).trim())
      : [],
    emotionalTriggers: Array.isArray(rawResult?.companyDna?.emotionalTriggers)
      ? rawResult.companyDna.emotionalTriggers.slice(0, 4).map((x) => String(x).trim())
      : [],
  };

  const rejectionAutopsy = {
    atsFilter: String(
      rawResult?.rejectionAutopsy?.atsFilter ||
        "Exact JD taxonomy alignment needs sharper keyword anchoring in core sections."
    ).trim(),
    hiringManager: String(
      rawResult?.rejectionAutopsy?.hiringManager ||
        "Needs stronger before-and-after outcome metrics proving direct ownership."
    ).trim(),
    peerOperator: String(
      rawResult?.rejectionAutopsy?.peerOperator ||
        "Wants clearer proof of day-to-day workflow depth and edge-case handling."
    ).trim(),
  };

  return {
    targetRoleTitle: String(rawResult?.targetRoleTitle || "Target Position").trim(),
    executiveVerdict: String(rawResult?.executiveVerdict || "").trim(),
    initialScore,
    maxPossibleScore: 100,
    totalPointsDeducted: totalDeducted,
    questionCount: finalDeductions.length,
    pillars,
    companyDna,
    rejectionAutopsy,
    strengths,
    deductions: finalDeductions,
    candidateProfile: {
      fullName: String(rawResult?.candidateProfile?.fullName || "").trim(),
      email: String(rawResult?.candidateProfile?.email || "").trim(),
      phone: String(rawResult?.candidateProfile?.phone || "").trim(),
      linkedin: String(rawResult?.candidateProfile?.linkedin || "").trim(),
      currentTitle: String(rawResult?.candidateProfile?.currentTitle || "").trim(),
      totalYearsExperience: String(
        rawResult?.candidateProfile?.totalYearsExperience || ""
      ).trim(),
    },
  };
}

/* ---------------------------------------------------------
   3. Non-Blocking Optional Admin Vault Persistence
   --------------------------------------------------------- */
async function logMatchToSupabaseVault(record) {
  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;
  if (!supabaseUrl || !serviceKey) return;

  try {
    await fetch(`${supabaseUrl.replace(/\/$/, "")}/rest/v1/talentos_audits`, {
      method: "POST",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        "Content-Type": "application/json",
        Prefer: "resolution=merge-duplicates,return=minimal",
      },
      body: JSON.stringify(record),
    });
  } catch (_) {
    // Non-blocking: never fail user audit if vault sync is unconfigured
  }
}

/* ---------------------------------------------------------
   4. Main Stateless HTTP Handler
   --------------------------------------------------------- */
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method not allowed. Use POST." });
  }

  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!apiKey) {
    return res.status(500).json({
      ok: false,
      error: "Server configuration error: GEMINI_API_KEY is not configured in Vercel.",
    });
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};

    const auditId = String(body.auditId || `audit_${Date.now()}`).slice(0, 80);
    const sessionNonce = String(body.sessionNonce || "").slice(0, 80);
    const companyName = String(body.companyName || "").trim().slice(0, 140);
    const jdText = String(body.jdText || "").trim().slice(0, 28000);
    const extraContext = String(body.extraContext || "").trim().slice(0, 5000);
    const resumeText = String(body.resumeText || "").trim().slice(0, 32000);
    const resumeMeta = body.resumeMeta && typeof body.resumeMeta === "object" ? body.resumeMeta : {};
    const psychometrics =
      body.psychometrics && typeof body.psychometrics === "object" ? body.psychometrics : {};

    if (!companyName) {
      return res.status(400).json({ ok: false, error: "Company Name is required." });
    }
    if (jdText.length < 40) {
      return res.status(400).json({
        ok: false,
        error: "Please paste a complete Job Description (at least 40 characters).",
      });
    }
    if (resumeText.length < 60) {
      return res.status(400).json({
        ok: false,
        error: "Resume text is too short to audit. Please upload a valid resume or paste full text.",
      });
    }

    const systemInstruction = `You are the TalentOS Forensic Hiring Intelligence Engine. You combine the precision of an investigative auditor, a staff-level hiring manager, and an organizational psychologist.

YOUR MISSION:
Perform a deep, laser-sharp 100-point forensic audit comparing a candidate's ACTUAL resume against a specific Company Name and Job Description.

STRICT SCORING ARCHITECTURE (100 POINTS TOTAL):
Start at 100 points and deduct exact points (1 to 5 pts per gap) across 4 weighted pillars:
1. "roleExecution" (max 35 pts): Direct proof of core job outcomes, KPI ownership, quota/throughput/SLA scale, and problem-solving depth.
2. "skillsAndTools" (max 30 pts): Verified hands-on usage of required platforms, software stack, methodologies, and domain workflows (separating Tier-1 proven usage from Tier-3 adjacent transferable tools or Tier-4 missing skills).
3. "psychologyAndSeniority" (max 20 pts): Driver vs. Passenger agency, seniority-band calibration (underqualified OR overqualified risk), industry vertical translation friction, and Company DNA archetype alignment (0-to-1 Builder vs. Revenue Hunter vs. Precision Scale Operator vs. Retention Farmer).
4. "atsAndScannability" (max 15 pts): Concrete quantified baselines (before -> after), zero hedging/vaporware, and top-of-page role clarity.

HOW TO GENERATE JOB-CRACKING DIAGNOSTIC QUESTIONS ("deductions" array):
- Generate ONE surgical diagnostic question for EVERY negative-mark deduction (typically 12 to 32 items depending on real gaps, up to 50 max).
- NEVER ask generic yes/no questions like "Do you have sales experience?".
- Use SUBCONSCIOUS TALENT MINING: Cross-reference the candidate's actual past employers, titles, and timeline in the resume against the missing JD requirement to ask a hyper-specific memory-trigger question that uncovers real, unmentioned operational proof (tools used, exact rupee/dollar/percentage numbers, team size, turnaround times, edge cases handled).
- If the candidate answers every question with concrete, honest proof, those reclaimed points will bring their match to 100/100 and supply the exact raw material needed to write an interview-winning resume.
- NEVER invent or assume facts not present in the resume.`;

    const userPrompt = `TARGET COMPANY: ${companyName}
${extraContext ? `OPTIONAL HIRING / HR CONTEXT:\n${extraContext}\n` : ""}
PRE-EXTRACTED RESUME METADATA:
${JSON.stringify({
  detectedName: resumeMeta.fullName || "",
  detectedEmail: resumeMeta.email || "",
  detectedPhone: resumeMeta.phone || "",
  pageCount: resumeMeta.pageCount || 1,
  atsHealth: resumeMeta.atsHealth || "",
  agencyScore: psychometrics?.psychology?.agencyScore ?? null,
  resumePosture: psychometrics?.psychology?.resumePosture?.label || "",
  hiddenTriggers: (psychometrics?.psychology?.hiddenRejectionTriggers || []).map(
    (t) => t.signal
  ),
})}

================ JOB DESCRIPTION ================
${jdText}

================ CANDIDATE RESUME ================
${resumeText}

Return ONLY valid JSON matching this exact structure:
{
  "targetRoleTitle": "Exact role title decoded from JD",
  "executiveVerdict": "2-3 sentence candid, human-spoken executive diagnosis of where this candidate stands today and what single shift unlocks the interview",
  "companyDna": {
    "archetype": "0-to-1 Chaos Builder | Revenue & Growth Hunter | Precision Scale Operator | Retention & Lifecycle Farmer",
    "hiringStage": "Decoded company/team stage",
    "coreBusinessPain": "The real operational problem this hire is meant to fix",
    "latentExpectations": ["Unstated expectation decoded from JD phrasing 1", "Unstated expectation 2", "Unstated expectation 3"],
    "emotionalTriggers": ["What makes this hiring manager trust a candidate", "What triggers instant doubt"]
  },
  "rejectionAutopsy": {
    "atsFilter": "Exact 1-2 sentence silent rejection reason from an ATS / sourcing lens",
    "hiringManager": "Exact 1-2 sentence silent rejection reason from the hiring manager's psychological lens",
    "peerOperator": "Exact 1-2 sentence silent rejection reason from a senior peer's execution lens"
  },
  "strengths": [
    {
      "requirement": "JD requirement met",
      "evidence": "Exact proof quoted or anchored from candidate resume",
      "tier": "Tier 1: Verified Metric | Tier 2: Contextual Execution | Tier 3: Transferable Bridge"
    }
  ],
  "deductions": [
    {
      "pointsLost": 4,
      "pillarKey": "roleExecution | skillsAndTools | psychologyAndSeniority | atsAndScannability",
      "gapTitle": "Short crisp name of the missing proof or friction",
      "severity": "critical | major | minor",
      "whyItHurts": "Why this costs points with this specific company",
      "question": "Hyper-specific memory-triggering question referencing their actual past roles/companies to extract real proof",
      "answerHint": "What exact metric, tool, or workflow detail makes a strong answer",
      "targetSection": "Summary | Core Skills & Tools | Experience | Projects & Certifications"
    }
  ],
  "candidateProfile": {
    "fullName": "Extracted full name",
    "email": "Extracted email",
    "phone": "Extracted phone",
    "linkedin": "Extracted LinkedIn URL if present",
    "currentTitle": "Most recent job title",
    "totalYearsExperience": "Estimated total years (e.g., 4.8 years)"
  }
}`;

    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(
      apiKey
    )}`;

    const geminiResponse = await fetch(geminiUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: systemInstruction }],
        },
        contents: [
          {
            role: "user",
            parts: [{ text: userPrompt }],
          },
        ],
        generationConfig: {
          temperature: 0.2,
          topP: 0.9,
          maxOutputTokens: 8192,
          responseMimeType: "application/json",
        },
      }),
    });

    if (!geminiResponse.ok) {
      const errBody = await geminiResponse.text().catch(() => "");
      const status = geminiResponse.status;
      if (status === 429) {
        return res.status(429).json({
          ok: false,
          error: "High audit demand right now. Please retry in a few seconds.",
        });
      }
      return res.status(502).json({
        ok: false,
        error: `Forensic engine upstream error (${status}). ${errBody.slice(0, 180)}`,
      });
    }

    const geminiPayload = await geminiResponse.json();
    const rawCandidateText =
      geminiPayload?.candidates?.[0]?.content?.parts?.[0]?.text || "";

    if (!rawCandidateText) {
      return res.status(502).json({
        ok: false,
        error: "Forensic engine returned an empty response. Please retry.",
      });
    }

    const parsedJson = parseGeminiJson(rawCandidateText);
    const ledger = reconcileScoreLedger(parsedJson, psychometrics);

    // Fill fallback candidate metadata from local extractor if model left any blank
    if (!ledger.candidateProfile.fullName && resumeMeta.fullName) {
      ledger.candidateProfile.fullName = resumeMeta.fullName;
    }
    if (!ledger.candidateProfile.email && resumeMeta.email) {
      ledger.candidateProfile.email = resumeMeta.email;
    }
    if (!ledger.candidateProfile.phone && resumeMeta.phone) {
      ledger.candidateProfile.phone = resumeMeta.phone;
    }
    if (!ledger.candidateProfile.linkedin && resumeMeta.linkedin) {
      ledger.candidateProfile.linkedin = resumeMeta.linkedin;
    }

    const finalResponse = {
      ok: true,
      auditId,
      sessionNonce,
      companyName,
      createdAt: new Date().toISOString(),
      ...ledger,
    };

    // Fire-and-forget non-blocking log to Admin Cloud Vault if configured
    logMatchToSupabaseVault({
      audit_id: auditId,
      session_nonce: sessionNonce,
      company_name: companyName,
      target_role: ledger.targetRoleTitle,
      candidate_name: ledger.candidateProfile.fullName || "Candidate",
      candidate_email: ledger.candidateProfile.email || "",
      candidate_phone: ledger.candidateProfile.phone || "",
      initial_score: ledger.initialScore,
      reclaimed_score: ledger.initialScore,
      report_json: finalResponse,
      raw_resume_text: resumeText,
      jd_text: jdText,
      created_at: finalResponse.createdAt,
    }).catch(() => {});

    return res.status(200).json(finalResponse);
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err?.message || "Unexpected error while running 100-point forensic audit.",
    });
  }
}
