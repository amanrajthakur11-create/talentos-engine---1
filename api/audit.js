/* =========================================================
   TalentOS V2.0 — Server Endpoint: /api/audit
   Authenticated server proxy for Gemini 3.5 Forensic Audits,
   Scanned/Canva PDF Vision OCR, and Profile Calibration.
   ========================================================= */

const crypto = require("crypto");

const COOKIE_NAME = "talentos_session";
const MODEL_CANDIDATES = ["gemini-3.5-flash", "gemini-3.5-pro", "gemini-3.5-flash-lite"];
const API_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

const SYSTEM_INSTRUCTION = `
You are an elite Reverse Recruiting Forensic Resume Intelligence Engine for Indian professionals targeting global remote roles.
Your #1 mandate is EXHAUSTIVE ACCURACY: scrub every single line, header, bullet, date, degree, certification, language, tool, and metric so ZERO details are missed.

Strict Forensic & Epistemic Rules:
1. NEVER invent, embellish, or assume unstated facts. Every extracted claim must map strictly to the provided resume (and verified candidate replies, if supplied).
2. Extract EVERYTHING without truncation:
   - Extract EVERY role, internship, freelance stint, and major project in experience_breakdown in reverse-chronological order.
   - Preserve EVERY concrete number, percentage, currency figure, volume, team size, and deliverable in key_outcomes.
   - Extract EVERY hard skill, software tool, CRM, and platform mentioned anywhere in the resume.
   - Extract ALL academic degrees, diplomas, standalone certifications (e.g., McKinsey Forward, workshops, bootcamps), and leadership awards into education_and_credentials.
   - Extract ALL spoken/written languages into languages.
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

function getSigningSecret() {
  const pass = process.env.ADMIN_PASSCODE || "";
  const api = process.env.GEMINI_API_KEY || "talentos_fallback_salt";
  return crypto.createHash("sha256").update(`${pass}::${api}`).digest("hex");
}

function parseCookies(cookieHeader) {
  const list = {};
  if (!cookieHeader) return list;
  cookieHeader.split(";").forEach((pair) => {
    const idx = pair.indexOf("=");
    if (idx > -1) {
      list[pair.slice(0, idx).trim()] = decodeURIComponent(pair.slice(idx + 1).trim());
    }
  });
  return list;
}

function verifyAdminCookie(req) {
  const token = parseCookies(req.headers.cookie)[COOKIE_NAME];
  if (!token || typeof token !== "string") return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const [role, expStr, sig] = parts;
  if (role !== "admin") return false;
  const expiresAt = Number(expStr);
  if (!Number.isFinite(expiresAt) || expiresAt <= Math.floor(Date.now() / 1000)) return false;

  const expectedSig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(`${role}.${expStr}`)
    .digest("hex");

  const sigBuf = Buffer.from(sig, "utf8");
  const expBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

function parseBody(req) {
  if (!req.body) return {};
  if (typeof req.body === "object") return req.body;
  try {
    return JSON.parse(req.body);
  } catch {
    return {};
  }
}

function getLiveDateBanner() {
  const todayStr = new Date().toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
  return `System Reference Date: ${todayStr}. Any employment or education dates on or before ${todayStr} are historical/current, NOT future dates.`;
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

async function callGemini(modelId, apiKey, userParts) {
  const url = `${API_BASE}/${modelId}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: SYSTEM_INSTRUCTION }],
      },
      contents: [
        {
          role: "user",
          parts: userParts,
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
    const msg = data?.error?.message || `Gemini API Error (${response.status})`;
    const err = new Error(msg);
    err.status = response.status;
    throw err;
  }

  const rawJson = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawJson) {
    throw new Error("Gemini returned an empty response. Please retry.");
  }

  return JSON.parse(rawJson);
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  if (!verifyAdminCookie(req)) {
    return res.status(401).json({
      error: "Session expired or unauthorized. Please sign in with your Admin Passcode.",
    });
  }

  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) {
    return res.status(500).json({
      error: "Server misconfiguration: GEMINI_API_KEY is missing in Vercel Environment Variables.",
    });
  }

  const body = parseBody(req);
  const action = body.action || "audit";
  const userParts = [];

  if (action === "calibrate") {
    if (!body.existingReport || !body.candidateReplies) {
      return res.status(400).json({ error: "Missing existing report or candidate replies." });
    }

    const calibratePrompt = [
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
      JSON.stringify(body.existingReport, null, 2),
      "",
      "CANDIDATE REPLIES:",
      String(body.candidateReplies).trim(),
    ].join("\n");

    userParts.push({ text: calibratePrompt });
  } else {
    // Standard Text Audit or Multimodal Vision PDF Audit
    const isVision = body.mode === "vision_pdf" && body.base64Data;
    const warnings = Array.isArray(body.atsStructuralWarnings) ? body.atsStructuralWarnings : [];
    const intakePrefs = body.intakePreferences ? JSON.stringify(body.intakePreferences, null, 2) : "";

    const structuralBlock = warnings.length
      ? `\nAutomated Structural Checks:\n- ${warnings.join("\n- ")}\n`
      : "";

    const intakeBlock = intakePrefs
      ? `\nVerified Candidate Intake Preferences (merge into profile & deal-breakers):\n${intakePrefs}\n`
      : "";

    if (isVision) {
      userParts.push({
        text: `${getLiveDateBanner()}\n\nThis resume was uploaded as an image-based or Canva PDF. Visually inspect every page carefully and perform an exhaustive forensic audit. Extract every role, degree, certification, award, language, skill, tool, date, and metric.\n${structuralBlock}${intakeBlock}`,
      });
      userParts.push({
        inlineData: {
          mimeType: body.mimeType || "application/pdf",
          data: body.base64Data,
        },
      });
    } else {
      const resumeText = String(body.rawText || "").trim();
      if (resumeText.length < 80) {
        return res.status(400).json({ error: "Resume text is too short to audit." });
      }
      userParts.push({
        text: `${getLiveDateBanner()}\n\nPerform an exhaustive, line-by-line forensic audit of this candidate resume. Extract every role, degree, certification, award, language, skill, tool, date, and metric.\n${structuralBlock}${intakeBlock}\n---\n${resumeText}\n---`,
      });
    }
  }

  let report = null;
  let usedModel = null;
  let lastErr = null;

  for (const modelId of MODEL_CANDIDATES) {
    try {
      report = await callGemini(modelId, apiKey, userParts);
      usedModel = modelId;
      break;
    } catch (err) {
      lastErr = err;
      if (err.status !== 404 && err.status !== 503) {
        return res.status(err.status || 500).json({ error: err.message });
      }
    }
  }

  if (!report) {
    const discovered = await discoverActiveDeepModel(apiKey);
    if (discovered && !MODEL_CANDIDATES.includes(discovered)) {
      try {
        report = await callGemini(discovered, apiKey, userParts);
        usedModel = discovered;
      } catch (err) {
        return res.status(err.status || 500).json({ error: err.message });
      }
    } else {
      return res
        .status(lastErr?.status || 500)
        .json({ error: lastErr?.message || "No active Gemini model available." });
    }
  }

  return res.status(200).json({ report, usedModel });
};
