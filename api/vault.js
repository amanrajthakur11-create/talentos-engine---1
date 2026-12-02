/* =========================================================
   TalentOS V2.0 — Server Endpoint: /api/vault
   Admin-authenticated CRUD endpoint for Supabase Cloud Vault
   and Pending Candidate Intake Queue.
   ========================================================= */

const crypto = require("crypto");

const COOKIE_NAME = "talentos_session";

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

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  if (!verifyAdminCookie(req)) {
    return res.status(401).json({ error: "Unauthorized. Sign in with your Admin Passcode." });
  }

  const supabaseUrl = (process.env.SUPABASE_URL || "").trim().replace(/\/+$/, "");
  const supabaseKey = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    ""
  ).trim();

  if (!supabaseUrl || !supabaseKey) {
    return res.status(200).json({ configured: false, profiles: [] });
  }

  const headers = {
    "Content-Type": "application/json",
    apikey: supabaseKey,
    Authorization: `Bearer ${supabaseKey}`,
  };

  try {
    // 1. LIST ALL PROFILES & PENDING INTAKES
    if (req.method === "GET") {
      const queryUrl = `${supabaseUrl}/rest/v1/candidate_profiles?select=id,full_name,email,phone,primary_domain,remote_score,status,intake_preferences,raw_resume_text,audit_report,updated_at&order=updated_at.desc&limit=50`;
      const dbRes = await fetch(queryUrl, { headers });
      if (!dbRes.ok) {
        const msg = await dbRes.text().catch(() => "");
        return res.status(502).json({ error: `Supabase read error (${dbRes.status}): ${msg}` });
      }
      const profiles = await dbRes.json();
      return res.status(200).json({ configured: true, profiles });
    }

    // 2. UPSERT AUDITED / CALIBRATED MASTER PROFILE
    if (req.method === "POST") {
      const body = parseBody(req);
      const report = body.report;
      if (!report?.snapshot?.full_name) {
        return res.status(400).json({ error: "Invalid audit report payload." });
      }

      const s = report.snapshot;
      const score = Number(report.remote_audit?.remote_readiness_score) || 0;
      const payload = {
        full_name: String(s.full_name).trim(),
        email: String(s.email || "").trim(),
        phone: String(s.phone || "").trim(),
        primary_domain: String(s.primary_domain || "").trim(),
        remote_score: score,
        status: "audited",
        raw_resume_text: String(body.rawResumeText || "").slice(0, 45000),
        audit_report: report,
        updated_at: new Date().toISOString(),
      };

      // Update existing record by ID if provided (e.g., converting pending intake -> audited)
      if (body.id) {
        const patchUrl = `${supabaseUrl}/rest/v1/candidate_profiles?id=eq.${encodeURIComponent(body.id)}`;
        const patchRes = await fetch(patchUrl, {
          method: "PATCH",
          headers: { ...headers, Prefer: "return=representation" },
          body: JSON.stringify(payload),
        });
        if (!patchRes.ok) {
          const msg = await patchRes.text().catch(() => "");
          return res.status(502).json({ error: `Supabase update failed: ${msg}` });
        }
        const updated = await patchRes.json();
        return res.status(200).json({ saved: true, profile: updated[0] || null });
      }

      // Check if candidate with same full_name already exists
      const checkUrl = `${supabaseUrl}/rest/v1/candidate_profiles?select=id&full_name=ilike.${encodeURIComponent(
        payload.full_name
      )}&limit=1`;
      const checkRes = await fetch(checkUrl, { headers });
      const existing = checkRes.ok ? await checkRes.json() : [];

      if (existing.length > 0 && existing[0].id) {
        const patchUrl = `${supabaseUrl}/rest/v1/candidate_profiles?id=eq.${encodeURIComponent(
          existing[0].id
        )}`;
        const patchRes = await fetch(patchUrl, {
          method: "PATCH",
          headers: { ...headers, Prefer: "return=representation" },
          body: JSON.stringify(payload),
        });
        const updated = patchRes.ok ? await patchRes.json() : [];
        return res.status(200).json({ saved: true, profile: updated[0] || null });
      }

      const insertRes = await fetch(`${supabaseUrl}/rest/v1/candidate_profiles`, {
        method: "POST",
        headers: { ...headers, Prefer: "return=representation" },
        body: JSON.stringify(payload),
      });

      if (!insertRes.ok) {
        const msg = await insertRes.text().catch(() => "");
        return res.status(502).json({ error: `Supabase insert failed: ${msg}` });
      }

      const inserted = await insertRes.json();
      return res.status(201).json({ saved: true, profile: inserted[0] || null });
    }

    // 3. DELETE CANDIDATE RECORD
    if (req.method === "DELETE") {
      const id = String(req.query?.id || "").trim();
      if (!id) {
        return res.status(400).json({ error: "Missing record ID." });
      }
      const delUrl = `${supabaseUrl}/rest/v1/candidate_profiles?id=eq.${encodeURIComponent(id)}`;
      const delRes = await fetch(delUrl, { method: "DELETE", headers });
      if (!delRes.ok) {
        return res.status(502).json({ error: "Failed to delete record from cloud vault." });
      }
      return res.status(200).json({ deleted: true });
    }

    res.setHeader("Allow", "GET, POST, DELETE");
    return res.status(405).json({ error: "Method not allowed" });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Cloud vault server error." });
  }
};
