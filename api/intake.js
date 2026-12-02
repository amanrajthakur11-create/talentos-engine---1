/* =========================================================
   TalentOS V2.1 — Server Endpoint: /api/intake
   1. Validates public candidate submission & DPDP consent
   2. Runs real-time Gemini 3.5 Remote-Fit Audit on server
   3. Saves profile + full audit report to Supabase Cloud
   4. Fires instant phone notification (Telegram / Email)
   ========================================================= */

const MODEL_CANDIDATES = ["gemini-3.5-flash", "gemini-3.5-pro", "gemini-3.5-flash-lite"];
const API_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

const SYSTEM_INSTRUCTION = `
You are an elite Reverse Recruiting Forensic Resume Intelligence Engine for professionals targeting global remote roles.
Analyze the candidate's resume and remote preferences strictly and output a crisp, high-signal, factual audit.

Strict Epistemic Rules:
1. NEVER invent, embellish, or assume unstated facts. Every extracted claim must map strictly to the provided resume and candidate preferences.
2. Extract EVERY role, internship, freelance stint, and major project in experience_breakdown in reverse-chronological order, preserving concrete metrics and tools.
3. Extract ALL degrees, certifications, bootcamps, and leadership awards into education_and_credentials, and ALL languages into languages.
4. Tag each experience entry with: "Verified", "Derived", "Inferred", "Missing", or "Conflicting".
5. Evaluate remote_readiness_score honestly (1-10) based on distributed/async proof, measurable outcomes, global market clarity, and ATS cleanliness.
6. Generate 3 to 5 surgical_gap_questions targeting any remaining unquantified metrics or missing remote details.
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
        best_fit_remote_roles: { type: "ARRAY", items: { type: "STRING" } },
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
          key_outcomes: { type: "ARRAY", items: { type: "STRING" } },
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
    languages: { type: "ARRAY", items: { type: "STRING" } },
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
    missing_dealbreakers: { type: "ARRAY", items: { type: "STRING" } },
    surgical_gap_questions: { type: "ARRAY", items: { type: "STRING" } },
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

function parseBody(req) {
  if (!req.body) return {};
  if (typeof req.body === "object") return req.body;
  try {
    return JSON.parse(req.body);
  } catch {
    return {};
  }
}

function cleanStr(val, maxLen = 500) {
  return String(val || "").trim().slice(0, maxLen);
}

function getLiveDateBanner() {
  const todayStr = new Date().toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
  return `System Reference Date: ${todayStr}. Any employment or education dates on or before ${todayStr} are historical/current, NOT future dates.`;
}

async function discoverActiveModel(apiKey) {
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
    models.sort((a, b) => b.name.localeCompare(a.name));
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
      systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
      contents: [{ role: "user", parts: userParts }],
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
    const err = new Error(data?.error?.message || `Gemini API Error (${response.status})`);
    err.status = response.status;
    throw err;
  }

  const rawJson = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawJson) throw new Error("Empty AI response.");
  return JSON.parse(rawJson);
}

/* ---------------------------------------------------------
   Instant Phone Notifications (Telegram &/or Email via Resend)
   --------------------------------------------------------- */
async function dispatchAdminNotifications(summary) {
  const tasks = [];

  // 1. Instant Telegram Push Notification (if configured in Vercel)
  const tgToken = (process.env.TELEGRAM_BOT_TOKEN || "").trim();
  const tgChatId = (process.env.TELEGRAM_CHAT_ID || "").trim();
  if (tgToken && tgChatId) {
    const text = [
      `🚀 *New TalentOS Candidate Audit*`,
      `*Name:* ${summary.fullName}`,
      `*Contact:* ${summary.contact}`,
      `*Target Roles:* ${summary.targetRoles}`,
      `*Remote Score:* ${summary.remoteScore}/10`,
      `*Shift Overlap:* ${summary.timezone}`,
      `*Notice Period:* ${summary.noticePeriod}`,
      `*Pay Floor:* ${summary.compFloor}`,
      summary.appUrl ? `\nReview in Workbench: ${summary.appUrl}?admin=1` : "",
    ]
      .filter(Boolean)
      .join("\n");

    tasks.push(
      fetch(`https://api.telegram.org/bot${tgToken}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: tgChatId,
          text,
          parse_mode: "Markdown",
        }),
      }).catch(() => {})
    );
  }

  // 2. Instant Email Notification via Resend (if configured in Vercel)
  const resendKey = (process.env.RESEND_API_KEY || "").trim();
  const adminEmail = (process.env.ADMIN_EMAIL || "").trim();
  if (resendKey && adminEmail) {
    tasks.push(
      fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${resendKey}`,
        },
        body: JSON.stringify({
          from: "TalentOS Alerts <onboarding@resend.dev>",
          to: [adminEmail],
          subject: `New Candidate Audit: ${summary.fullName} (Score ${summary.remoteScore}/10)`,
          text: [
            `New candidate completed a live Remote-Fit Audit on TalentOS:`,
            ``,
            `Name: ${summary.fullName}`,
            `Contact: ${summary.contact}`,
            `Target Roles: ${summary.targetRoles}`,
            `Remote Readiness Score: ${summary.remoteScore}/10`,
            `Timezone Overlap: ${summary.timezone}`,
            `Notice Period: ${summary.noticePeriod}`,
            `Minimum Pay Floor: ${summary.compFloor}`,
            summary.appUrl ? `\nOpen Admin Workbench: ${summary.appUrl}?admin=1` : "",
          ].join("\n"),
        }),
      }).catch(() => {})
    );
  }

  if (tasks.length > 0) {
    await Promise.allSettled(tasks);
  }
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const geminiKey = (process.env.GEMINI_API_KEY || "").trim();
  const supabaseUrl = (process.env.SUPABASE_URL || "").trim().replace(/\/+$/, "");
  const supabaseKey = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    ""
  ).trim();

  if (!geminiKey) {
    return res.status(500).json({ error: "Server configuration incomplete (AI key missing)." });
  }

  const body = parseBody(req);
  const fullName = cleanStr(body.fullName, 120);
  const contact = cleanStr(body.contact, 160);
  const targetRoles = cleanStr(body.targetRoles, 200);
  const timezone = cleanStr(body.timezone, 100);
  const noticePeriod = cleanStr(body.noticePeriod, 80);
  const compFloor = cleanStr(body.compFloor, 100);
  const extraNotes = cleanStr(body.extraNotes, 2000);
  const consentGiven = body.consentGiven === true;

  if (fullName.length < 2 || contact.length < 5 || targetRoles.length < 2) {
    return res.status(400).json({
      error: "Please enter your Full Name, Email & WhatsApp, and Target Remote Role(s).",
    });
  }
  if (!timezone || !noticePeriod || !compFloor) {
    return res.status(400).json({
      error: "Please select your Timezone Overlap, Notice Period, and Compensation Floor.",
    });
  }
  if (!consentGiven) {
    return res.status(400).json({
      error: "Please check the data processing consent box before running your audit.",
    });
  }

  const isVision = body.resumeMode === "vision_pdf" && body.base64Data;
  const rawText = cleanStr(body.rawText, 45000);

  if (!isVision && rawText.length < 80) {
    return res.status(400).json({
      error: "Resume content is too short. Upload a valid PDF/DOCX or paste your full resume text.",
    });
  }
  if (isVision && String(body.base64Data).length > 4600000) {
    return res.status(413).json({
      error: "Scanned PDF exceeds 3.2 MB limit. Compress it under 3 MB or paste your resume text.",
    });
  }

  // 1. Run Real-Time Gemini 3.5 Forensic Audit
  const warnings = Array.isArray(body.atsStructuralWarnings) ? body.atsStructuralWarnings : [];
  const structuralBlock = warnings.length
    ? `\nAutomated Structural Checks:\n- ${warnings.join("\n- ")}\n`
    : "";

  const verifiedContext = [
    `Candidate Stated Preferences & Deal-Breakers:`,
    `- Name: ${fullName}`,
    `- Contact: ${contact}`,
    `- Target Remote Roles: ${targetRoles}`,
    `- Timezone Overlap: ${timezone}`,
    `- Notice Period: ${noticePeriod}`,
    `- Minimum Compensation Floor: ${compFloor}`,
    extraNotes ? `- Additional Metrics/Tools Provided: ${extraNotes}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const userParts = [];
  if (isVision) {
    userParts.push({
      text: `${getLiveDateBanner()}\n\nVisually inspect every page of this image-based/Canva PDF resume and perform an exhaustive forensic Remote-Fit Compatibility Audit.\n${structuralBlock}\n${verifiedContext}`,
    });
    userParts.push({
      inlineData: {
        mimeType: "application/pdf",
        data: String(body.base64Data),
      },
    });
  } else {
    userParts.push({
      text: `${getLiveDateBanner()}\n\nPerform an exhaustive, line-by-line forensic Remote-Fit Compatibility Audit of this candidate resume.\n${structuralBlock}\n${verifiedContext}\n\n---\n${rawText}\n---`,
    });
  }

  let report = null;
  let usedModel = null;
  let lastErr = null;

  for (const modelId of MODEL_CANDIDATES) {
    try {
      report = await callGemini(modelId, geminiKey, userParts);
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
    const discovered = await discoverActiveModel(geminiKey);
    if (discovered && !MODEL_CANDIDATES.includes(discovered)) {
      try {
        report = await callGemini(discovered, geminiKey, userParts);
        usedModel = discovered;
      } catch (err) {
        return res.status(err.status || 500).json({ error: err.message });
      }
    } else {
      return res
        .status(lastErr?.status || 500)
        .json({ error: lastErr?.message || "AI service temporarily unavailable." });
    }
  }

  const remoteScore = Number(report?.remote_audit?.remote_readiness_score) || 0;
  const emailMatch = contact.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const email = emailMatch ? emailMatch[0] : report?.snapshot?.email || "";

  // 2. Save Full Profile + Audit Report to Supabase Cloud Vault
  if (supabaseUrl && supabaseKey) {
    const record = {
      full_name: fullName,
      email,
      phone: contact,
      primary_domain: report?.snapshot?.primary_domain || targetRoles,
      remote_score: remoteScore,
      status: "pending_intake",
      raw_resume_text: isVision
        ? "[Scanned / Canva Image PDF — Audited via Gemini Vision]"
        : rawText,
      intake_preferences: {
        contact,
        target_roles: targetRoles,
        timezone_overlap: timezone,
        notice_period: noticePeriod,
        compensation_floor: compFloor,
        additional_metrics_and_tools: extraNotes,
        file_name: cleanStr(body.fileName, 160),
        resume_mode: isVision ? "vision_pdf" : "text",
        dpdp_consent: {
          granted: true,
          timestamp_utc: new Date().toISOString(),
        },
      },
      audit_report: report,
      updated_at: new Date().toISOString(),
    };

    await fetch(`${supabaseUrl}/rest/v1/candidate_profiles`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`,
        Prefer: "return=minimal",
      },
      body: JSON.stringify(record),
    }).catch(() => {});
  }

  // 3. Fire Instant Admin Phone Notification
  const host = req.headers.host ? `https://${req.headers.host}` : "";
  await dispatchAdminNotifications({
    fullName,
    contact,
    targetRoles,
    remoteScore,
    timezone,
    noticePeriod,
    compFloor,
    appUrl: host,
  });

  return res.status(200).json({
    submitted: true,
    report,
    usedModel,
  });
};
