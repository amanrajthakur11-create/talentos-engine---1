/* =========================================================
   TalentOS V2.0 — Server Endpoint: /api/intake
   Write-only public candidate submission endpoint.
   Enforces DPDP consent and blocks all public read queries.
   ========================================================= */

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

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const supabaseUrl = (process.env.SUPABASE_URL || "").trim().replace(/\/+$/, "");
  const supabaseKey = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    ""
  ).trim();

  if (!supabaseUrl || !supabaseKey) {
    return res.status(503).json({
      error: "Cloud intake database is not configured yet. Please contact the administrator.",
    });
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

  if (fullName.length < 2) {
    return res.status(400).json({ error: "Please enter your full name." });
  }
  if (contact.length < 5) {
    return res.status(400).json({ error: "Please enter your email and WhatsApp number." });
  }
  if (targetRoles.length < 2) {
    return res.status(400).json({ error: "Please enter at least one target remote role." });
  }
  if (!timezone || !noticePeriod || !compFloor) {
    return res.status(400).json({
      error: "Please select your timezone overlap, notice period, and minimum compensation floor.",
    });
  }
  if (!consentGiven) {
    return res.status(400).json({
      error: "Please check the data processing consent box before submitting.",
    });
  }

  const isVision = body.resumeMode === "vision_pdf" && body.base64Data;
  const rawText = cleanStr(body.rawText, 45000);

  if (!isVision && rawText.length < 80) {
    return res.status(400).json({
      error: "Resume content is missing or too short. Upload a valid PDF/DOCX or paste your full resume.",
    });
  }

  if (isVision && String(body.base64Data).length > 4600000) {
    return res.status(413).json({
      error: "Scanned PDF exceeds upload limit. Please compress under 3 MB or paste resume text.",
    });
  }

  // Extract email/phone heuristically for quick indexing
  const emailMatch = contact.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const email = emailMatch ? emailMatch[0] : "";

  const record = {
    full_name: fullName,
    email,
    phone: contact,
    primary_domain: targetRoles,
    remote_score: 0,
    status: "pending_intake",
    raw_resume_text: isVision
      ? "[Scanned / Canva Image PDF — awaiting Admin Vision Audit]"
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
      vision_base64: isVision ? String(body.base64Data) : null,
      vision_mime: isVision ? "application/pdf" : null,
      ats_warnings: Array.isArray(body.atsStructuralWarnings) ? body.atsStructuralWarnings : [],
      dpdp_consent: {
        granted: true,
        timestamp_utc: new Date().toISOString(),
      },
    },
    audit_report: null,
    updated_at: new Date().toISOString(),
  };

  try {
    const dbRes = await fetch(`${supabaseUrl}/rest/v1/candidate_profiles`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`,
        Prefer: "return=minimal",
      },
      body: JSON.stringify(record),
    });

    if (!dbRes.ok) {
      const errText = await dbRes.text().catch(() => "");
      return res.status(502).json({
        error: `Database write failed (${dbRes.status}). ${errText.slice(0, 140)}`,
      });
    }

    return res.status(201).json({
      submitted: true,
      message: "Profile received securely. Your Master Remote Profile is now queued for audit.",
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Unexpected intake submission error." });
  }
};
