/* =========================================================
   TalentOS V4.0 — Multi-Provider MoA Council & Consensus Judge
   Endpoint: POST /api/match-jd
   - Runs ALL available AI models independently in parallel:
     * Gemini Council: gemini-4-carbon, gemini-4-neon,
       gemini-4-hydrogen, gemini-3.8-flash, gemini-3.5-flash-lite
     * OpenAI Council (if OPENAI_API_KEY set): gpt-6.2-sol,
       gpt-6.1-terra, gpt-4.1
     * Anthropic Council (if ANTHROPIC_API_KEY set):
       claude-opus-5-5, claude-sonnet-5-5
     * Groq Council (if GROQ_API_KEY set): openai/gpt-oss-120b
     * OpenRouter Council (if OPENROUTER_API_KEY set):
       openrouter/auto, deepseek/deepseek-r1
   - Arbitrates all independent analyses into ONE zero-sum
     100-point forensic report with consensus-verified gaps.
   ========================================================= */

export const config = {
  maxDuration: 60,
};

const MODEL_TIMEOUT_MS = 26000;

const PILLAR_CONFIG = {
  roleExecution: { max: 35, label: "Core Role Execution & KPIs" },
  skillsAndTools: { max: 30, label: "Hard Skills, Tools & Domain" },
  psychologyAndSeniority: { max: 20, label: "Psychological Posture & Seniority" },
  atsAndScannability: { max: 15, label: "ATS Health & 7-Sec Scannability" },
};

function parseJsonSafe(rawText) {
  const cleaned = String(rawText || "")
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch (_) {
    const first = cleaned.indexOf("{");
    const last = cleaned.lastIndexOf("}");
    if (first !== -1 && last > first) {
      return JSON.parse(cleaned.slice(first, last + 1));
    }
    throw new Error("Invalid JSON output from evaluator.");
  }
}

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

async function fetchWithTimeout(url, options, timeoutMs = MODEL_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/* ---------------------------------------------------------
   1. Independent Provider Adapters (Isolated Execution)
   --------------------------------------------------------- */
async function runGeminiModel({ apiKey, model, priority, systemInstruction, userPrompt }) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
    apiKey
  )}`;

  const res = await fetchWithTimeout(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemInstruction }] },
      contents: [{ role: "user", parts: [{ text: userPrompt }] }],
      generationConfig: {
        maxOutputTokens: 8192,
        responseMimeType: "application/json",
      },
    }),
  });

  if (!res.ok) {
    const errBody = await res.text().catch(() => "");
    throw new Error(`${model} (${res.status}): ${errBody.slice(0, 120)}`);
  }

  const payload = await res.json();
  const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text || "";
  if (!rawText) throw new Error(`${model} returned empty output.`);

  return { provider: "Google", model, priority, parsed: parseJsonSafe(rawText) };
}

async function runOpenAICompatibleModel({
  endpoint,
  apiKey,
  provider,
  model,
  priority,
  extraHeaders = {},
  systemInstruction,
  userPrompt,
}) {
  // Note: GPT-6.2/6.1 models reject temperature/top_p, so we omit sampling params cleanly
  const res = await fetchWithTimeout(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
      ...extraHeaders,
    },
    body: JSON.stringify({
      model,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: systemInstruction },
        { role: "user", content: userPrompt },
      ],
    }),
  });

  if (!res.ok) {
    const errBody = await res.text().catch(() => "");
    throw new Error(`${model} (${res.status}): ${errBody.slice(0, 120)}`);
  }

  const payload = await res.json();
  const rawText = payload?.choices?.[0]?.message?.content || "";
  if (!rawText) throw new Error(`${model} returned empty output.`);

  return { provider, model, priority, parsed: parseJsonSafe(rawText) };
}

async function runAnthropicModel({ apiKey, model, priority, systemInstruction, userPrompt }) {
  const res = await fetchWithTimeout("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model,
      max_tokens: 8192,
      system: `${systemInstruction}\nReturn strictly valid raw JSON with no markdown fences.`,
      messages: [{ role: "user", content: userPrompt }],
    }),
  });

  if (!res.ok) {
    const errBody = await res.text().catch(() => "");
    throw new Error(`${model} (${res.status}): ${errBody.slice(0, 120)}`);
  }

  const payload = await res.json();
  const rawText = payload?.content?.[0]?.text || "";
  if (!rawText) throw new Error(`${model} returned empty output.`);

  return { provider: "Anthropic", model, priority, parsed: parseJsonSafe(rawText) };
}

/* ---------------------------------------------------------
   2. Supreme Consensus Arbitrator (Fuses All Model Outputs)
   --------------------------------------------------------- */
function similarityKey(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 3)
    .slice(0, 5)
    .sort()
    .join("_");
}

function scoreQuestionSharpness(item) {
  const q = String(item?.question || "");
  let score = Math.min(30, q.length / 4);
  if (/\?$/.test(q.trim())) score += 10;
  if (
    /\b(?:how many|what was|which|percentage|%|revenue|clients|accounts|sla|turnaround|team|tools?|crm|ats)\b/i.test(
      q
    )
  ) {
    score += 22;
  }
  if (/\b[A-Z][a-zA-Z0-9&.-]{2,}\b/.test(q)) score += 15;
  return score;
}

function arbitrateCouncilResults(successfulOutputs, psychometricInput = {}) {
  // Sort by frontier reasoning priority so top flagship model anchors narrative synthesis
  const sortedCouncil = [...successfulOutputs].sort((a, b) => b.priority - a.priority);
  const primary = sortedCouncil[0].parsed;
  const modelsUsed = sortedCouncil.map((c) => c.model);
  const providersUsed = Array.from(new Set(sortedCouncil.map((c) => c.provider)));

  // Merge verified strengths across all models
  const seenStrengths = new Set();
  const mergedStrengths = [];
  for (const entry of sortedCouncil) {
    const list = Array.isArray(entry.parsed?.strengths) ? entry.parsed.strengths : [];
    for (const s of list) {
      const req = String(s?.requirement || "").trim();
      const ev = String(s?.evidence || "").trim();
      const key = similarityKey(req);
      if (req && ev && !seenStrengths.has(key)) {
        seenStrengths.add(key);
        mergedStrengths.push({
          requirement: req,
          evidence: ev,
          tier: String(s?.tier || "Verified Evidence").trim(),
        });
      }
    }
  }

  // Cluster deductions across all models & select best question per cluster
  const gapBuckets = new Map();
  for (const entry of sortedCouncil) {
    const dList = Array.isArray(entry.parsed?.deductions) ? entry.parsed.deductions : [];
    for (const rawItem of dList) {
      const gapTitle = String(rawItem?.gapTitle || "").trim();
      const question = String(rawItem?.question || "").trim();
      if (!gapTitle || question.length < 10) continue;

      const bucketKey = similarityKey(gapTitle) || `gap_${gapBuckets.size + 1}`;
      const pts = Math.max(1, Math.min(6, Math.round(Number(rawItem?.pointsLost) || 2)));
      const sharpness = scoreQuestionSharpness(rawItem) + entry.priority * 0.15;

      if (!gapBuckets.has(bucketKey)) {
        gapBuckets.set(bucketKey, {
          item: rawItem,
          pointsList: [pts],
          bestSharpness: sharpness,
          voters: new Set([entry.model]),
        });
      } else {
        const bucket = gapBuckets.get(bucketKey);
        bucket.voters.add(entry.model);
        bucket.pointsList.push(pts);
        if (sharpness > bucket.bestSharpness) {
          bucket.item = rawItem;
          bucket.bestSharpness = sharpness;
        }
      }
    }
  }

  const rankedBuckets = Array.from(gapBuckets.values())
    .sort((a, b) => b.voters.size - a.voters.size || b.pointsList[0] - a.pointsList[0])
    .slice(0, 50);

  const pillarDeductionTotals = {
    roleExecution: 0,
    skillsAndTools: 0,
    psychologyAndSeniority: 0,
    atsAndScannability: 0,
  };

  const finalDeductions = [];
  for (const bucket of rankedBuckets) {
    const rawItem = bucket.item;
    const pillarKey = normalizePillarKey(rawItem?.pillarKey || rawItem?.pillar);
    const maxForPillar = PILLAR_CONFIG[pillarKey].max;
    const remainingRoom = maxForPillar - pillarDeductionTotals[pillarKey];
    if (remainingRoom <= 0) continue;

    const avgPts = Math.round(
      bucket.pointsList.reduce((a, b) => a + b, 0) / bucket.pointsList.length
    );
    const adjustedPts = Math.max(1, Math.min(remainingRoom, avgPts));
    pillarDeductionTotals[pillarKey] += adjustedPts;

    const voteCount = bucket.voters.size;
    const consensusBadge =
      voteCount > 1 && modelsUsed.length > 1 ? ` [${voteCount}/${modelsUsed.length} AI Consensus]` : "";

    finalDeductions.push({
      id: `q_${finalDeductions.length + 1}`,
      pointsLost: adjustedPts,
      pillarKey,
      pillar: PILLAR_CONFIG[pillarKey].label,
      gapTitle: `${String(rawItem.gapTitle).trim()}${consensusBadge}`,
      severity: adjustedPts >= 4 ? "critical" : adjustedPts >= 2 ? "major" : "minor",
      whyItHurts: String(
        rawItem?.whyItHurts || "Reduces hiring manager confidence during initial screening."
      ).trim(),
      question: String(rawItem.question).trim(),
      answerHint: String(
        rawItem?.answerHint ||
          "Include the exact tool/process used, volume/scale handled, and measurable result."
      ).trim(),
      targetSection: String(rawItem?.targetSection || "Experience").trim(),
      consensusVotes: voteCount,
    });
  }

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
      answerHint:
        "State the starting baseline, your specific action, and the final percentage or revenue/time gain.",
      targetSection: "Experience",
      consensusVotes: modelsUsed.length,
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

  const councilSummaryNote = `Evaluated independently by ${modelsUsed.length} AI models (${modelsUsed.join(
    ", "
  )}) across ${providersUsed.join(" + ")}.`;

  return {
    targetRoleTitle: String(primary?.targetRoleTitle || "Target Position").trim(),
    executiveVerdict: `${String(primary?.executiveVerdict || "").trim()} (${councilSummaryNote})`,
    initialScore,
    maxPossibleScore: 100,
    totalPointsDeducted: totalDeducted,
    questionCount: finalDeductions.length,
    councilMeta: {
      modelsUsed,
      providersUsed,
      councilSize: modelsUsed.length,
      arbitrationMode: "Parallel Independent Council + Supreme Consensus Arbitrator",
    },
    pillars,
    companyDna: {
      archetype: String(
        primary?.companyDna?.archetype ||
          psychometricInput?.targetJdPosture?.label ||
          "Precision Scale Operator"
      ).trim(),
      hiringStage: String(primary?.companyDna?.hiringStage || "Growth & Execution").trim(),
      coreBusinessPain: String(
        primary?.companyDna?.coreBusinessPain ||
          "Needs an autonomous operator who can deliver measurable outcomes quickly."
      ).trim(),
      latentExpectations: Array.isArray(primary?.companyDna?.latentExpectations)
        ? primary.companyDna.latentExpectations.slice(0, 5).map((x) => String(x).trim())
        : [],
      emotionalTriggers: Array.isArray(primary?.companyDna?.emotionalTriggers)
        ? primary.companyDna.emotionalTriggers.slice(0, 4).map((x) => String(x).trim())
        : [],
    },
    rejectionAutopsy: {
      atsFilter: String(
        primary?.rejectionAutopsy?.atsFilter ||
          "Exact JD taxonomy alignment needs sharper keyword anchoring in core sections."
      ).trim(),
      hiringManager: String(
        primary?.rejectionAutopsy?.hiringManager ||
          "Needs stronger before-and-after outcome metrics proving direct ownership."
      ).trim(),
      peerOperator: String(
        primary?.rejectionAutopsy?.peerOperator ||
          "Wants clearer proof of day-to-day workflow depth and edge-case handling."
      ).trim(),
    },
    strengths: mergedStrengths.slice(0, 14),
    deductions: finalDeductions,
    candidateProfile: {
      fullName: String(primary?.candidateProfile?.fullName || "").trim(),
      email: String(primary?.candidateProfile?.email || "").trim(),
      phone: String(primary?.candidateProfile?.phone || "").trim(),
      linkedin: String(primary?.candidateProfile?.linkedin || "").trim(),
      currentTitle: String(primary?.candidateProfile?.currentTitle || "").trim(),
      totalYearsExperience: String(
        primary?.candidateProfile?.totalYearsExperience || ""
      ).trim(),
    },
  };
}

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
  } catch (_) {}
}

/* ---------------------------------------------------------
   3. Main Stateless HTTP Handler
   --------------------------------------------------------- */
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");

  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method not allowed. Use POST." });
  }

  const geminiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "";
  const openAiKey = process.env.OPENAI_API_KEY || "";
  const anthropicKey = process.env.ANTHROPIC_API_KEY || "";
  const groqKey = process.env.GROQ_API_KEY || "";
  const openRouterKey = process.env.OPENROUTER_API_KEY || "";

  if (!geminiKey && !openAiKey && !anthropicKey && !groqKey && !openRouterKey) {
    return res.status(500).json({
      ok: false,
      error: "No AI provider keys configured. Add GEMINI_API_KEY in Vercel Environment Variables.",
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

    const systemInstruction = `You are an independent evaluator on the TalentOS Forensic Hiring Council. Perform a laser-sharp 100-point forensic audit comparing a candidate's ACTUAL resume against a specific Company Name and Job Description.

STRICT SCORING ARCHITECTURE (100 POINTS TOTAL):
Start at 100 points and deduct exact points (1 to 5 pts per gap) across 4 weighted pillars:
1. "roleExecution" (max 35 pts): Direct proof of core job outcomes, KPI ownership, quota/throughput/SLA scale, and problem-solving depth.
2. "skillsAndTools" (max 30 pts): Verified hands-on usage of required platforms, software stack, methodologies, and domain workflows.
3. "psychologyAndSeniority" (max 20 pts): Driver vs. Passenger agency, seniority-band calibration (underqualified OR overqualified risk), industry vertical translation friction, and Company DNA archetype alignment.
4. "atsAndScannability" (max 15 pts): Concrete quantified baselines (before -> after), zero hedging/vaporware, and top-of-page role clarity.

HOW TO GENERATE JOB-CRACKING DIAGNOSTIC QUESTIONS ("deductions" array):
- Generate ONE surgical diagnostic question for EVERY negative-mark deduction (typically 12 to 32 items depending on real gaps, up to 50 max).
- Use SUBCONSCIOUS TALENT MINING: Cross-reference the candidate's actual past employers, titles, and timeline in the resume against the missing JD requirement to ask a hyper-specific memory-trigger question that uncovers real, unmentioned operational proof (tools used, exact rupee/dollar/percentage numbers, team size, turnaround times, edge cases handled).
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
  hiddenTriggers: (psychometrics?.psychology?.hiddenRejectionTriggers || []).map((t) => t.signal),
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
    "latentExpectations": ["Unstated expectation 1", "Unstated expectation 2", "Unstated expectation 3"],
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
    "totalYearsExperience": "Estimated total years"
  }
}`;

    // Build Independent Parallel Model Tasks Across All Configured AI Providers
    const councilTasks = [];

    if (geminiKey) {
      const geminiModels = [
        { id: "gemini-4-carbon", priority: 100 },
        { id: "gemini-4-neon", priority: 95 },
        { id: "gemini-4-hydrogen", priority: 90 },
        { id: "gemini-3.8-flash", priority: 85 },
        { id: "gemini-3.5-flash-lite", priority: 80 },
      ];
      for (const gm of geminiModels) {
        councilTasks.push(
          runGeminiModel({
            apiKey: geminiKey,
            model: gm.id,
            priority: gm.priority,
            systemInstruction,
            userPrompt,
          })
        );
      }
    }

    if (openAiKey) {
      for (const om of [
        { id: "gpt-6.2-sol", priority: 98 },
        { id: "gpt-6.1-terra", priority: 91 },
        { id: "gpt-4.1", priority: 84 },
      ]) {
        councilTasks.push(
          runOpenAICompatibleModel({
            endpoint: "https://api.openai.com/v1/chat/completions",
            apiKey: openAiKey,
            provider: "OpenAI",
            model: om.id,
            priority: om.priority,
            systemInstruction,
            userPrompt,
          })
        );
      }
    }

    if (anthropicKey) {
      for (const am of [
        { id: "claude-opus-5-5", priority: 99 },
        { id: "claude-sonnet-5-5", priority: 92 },
      ]) {
        councilTasks.push(
          runAnthropicModel({
            apiKey: anthropicKey,
            model: am.id,
            priority: am.priority,
            systemInstruction,
            userPrompt,
          })
        );
      }
    }

    if (groqKey) {
      councilTasks.push(
        runOpenAICompatibleModel({
          endpoint: "https://api.groq.com/openai/v1/chat/completions",
          apiKey: groqKey,
          provider: "Groq",
          model: "openai/gpt-oss-120b",
          priority: 82,
          systemInstruction,
          userPrompt,
        })
      );
    }

    if (openRouterKey) {
      for (const orm of [
        { id: "openrouter/auto", priority: 89 },
        { id: "deepseek/deepseek-r1", priority: 87 },
      ]) {
        councilTasks.push(
          runOpenAICompatibleModel({
            endpoint: "https://openrouter.ai/api/v1/chat/completions",
            apiKey: openRouterKey,
            provider: "OpenRouter",
            model: orm.id,
            priority: orm.priority,
            extraHeaders: { "HTTP-Referer": "https://talentos-engine-1.vercel.app" },
            systemInstruction,
            userPrompt,
          })
        );
      }
    }

    const settled = await Promise.allSettled(councilTasks);
    const successfulOutputs = settled
      .filter((r) => r.status === "fulfilled" && r.value?.parsed)
      .map((r) => r.value);

    if (successfulOutputs.length === 0) {
      const firstReason = settled.find((r) => r.status === "rejected")?.reason;
      return res.status(502).json({
        ok: false,
        error: `Forensic council upstream error: ${firstReason?.message || "All models failed."}`,
      });
    }

    const ledger = arbitrateCouncilResults(successfulOutputs, psychometrics);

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
