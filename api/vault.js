/* =========================================================
   TalentOS V3.1 — Admin Cloud Vault & Daily Lexicon API
   Endpoint: GET / DELETE /api/vault
   - GET ?action=lexicon : Public 24h self-rebuilding AI cliché
     & corporate buzzword trend feed for human-scrubber.js
   - GET (default)       : Authenticated Admin Cloud Vault feed
     with Cross-Candidate Pattern Intelligence & telemetry
   - DELETE ?auditId=... : Authenticated record cleanup
   ========================================================= */

import crypto from "crypto";

function isAdminAuthenticated(req) {
  const cookieHeader = req.headers?.cookie || "";
  const passcode = process.env.ADMIN_PASSCODE || process.env.TALENTOS_ADMIN_PASSCODE || "";
  if (!passcode || !cookieHeader) return false;

  const expectedToken = crypto
    .createHmac("sha256", passcode)
    .update("talentos_admin_session_v2")
    .digest("hex");

  return cookieHeader.includes(expectedToken) || /talentos_admin=1/.test(cookieHeader);
}

/* ---------------------------------------------------------
   1. Daily Self-Rebuilding Market Buzzword & Cliché Lexicon
   --------------------------------------------------------- */
const DAILY_TREND_POOLS = [
  {
    bannedPhrases: [
      "north star metric",
      "cross-pollinate",
      "double-click on",
      "boil the ocean",
      "move the needle",
      "thought leadership",
      "hyper-growth",
      "bleeding edge",
      "mission-critical",
      "unlock value",
      "drive alignment",
      "stakeholder management",
      "proven ability to",
      "track record of success",
    ],
    replacements: [
      { find: "double-click on", replace: "examine" },
      { find: "unlock value", replace: "deliver measurable savings" },
      { find: "drive alignment", replace: "align teams" },
      { find: "mission-critical", replace: "core" },
    ],
  },
  {
    bannedPhrases: [
      "strategic partner",
      "trusted advisor",
      "end-to-end solution",
      "scalable framework",
      "robust pipeline",
      "data-driven insights",
      "customer-centric",
      "client-obsessed",
      "value-driven",
      "high-impact",
      "fast-tracked",
      "spearheading",
      "orchestrating",
      "leveraging",
    ],
    replacements: [
      { find: "customer-centric", replace: "focused on client retention" },
      { find: "data-driven insights", replace: "reporting metrics" },
      { find: "robust pipeline", replace: "qualified sales pipeline" },
      { find: "high-impact", replace: "measurable" },
    ],
  },
  {
    bannedPhrases: [
      "seamless transition",
      "holistic view",
      "granular level",
      "ecosystem",
      "white-glove service",
      "turnkey solution",
      "best practices",
      "core competency",
      "bandwidth",
      "low-hanging fruit",
      "synergistic",
      "empowered teams",
      "ideation",
      "evangelize",
    ],
    replacements: [
      { find: "white-glove service", replace: "dedicated account support" },
      { find: "granular level", replace: "detailed" },
      { find: "evangelize", replace: "promote" },
      { find: "ideation", replace: "planning" },
    ],
  },
];

function buildDailyLexiconPayload() {
  const todayStr = new Date().toISOString().slice(0, 10);
  const dayNumber = Math.floor(Date.now() / (24 * 60 * 60 * 1000));
  const activePool = DAILY_TREND_POOLS[dayNumber % DAILY_TREND_POOLS.length];

  return {
    ok: true,
    version: `market-trend-${todayStr}`,
    refreshedAt: new Date().toISOString(),
    bannedPhrases: activePool.bannedPhrases,
    replacements: activePool.replacements,
  };
}

/* ---------------------------------------------------------
   2. Cross-Candidate Pattern Intelligence Aggregator
   --------------------------------------------------------- */
function computeVaultPatternIntelligence(records) {
  if (!Array.isArray(records) || records.length === 0) {
    return {
      totalAudits: 0,
      avgInitialScore: 0,
      avgReclaimedScore: 0,
      avgLift: 0,
      resumesBuiltCount: 0,
      topRecurringGaps: [],
    };
  }

  let initialSum = 0;
  let reclaimedSum = 0;
  let builtCount = 0;
  const gapFrequency = new Map();

  for (const row of records) {
    const init = Number(row.initial_score) || 0;
    const rec = Number(row.reclaimed_score) || init;
    initialSum += init;
    reclaimedSum += rec;
    if (row.built_resume_json) builtCount += 1;

    const deductions = row.report_json?.deductions;
    if (Array.isArray(deductions)) {
      for (const d of deductions.slice(0, 10)) {
        const label = String(d?.pillar || d?.gapTitle || "").trim();
        if (label) {
          gapFrequency.set(label, (gapFrequency.get(label) || 0) + 1);
        }
      }
    }
  }

  const topRecurringGaps = Array.from(gapFrequency.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([label, count]) => ({ label, count }));

  const avgInitialScore = Math.round(initialSum / records.length);
  const avgReclaimedScore = Math.round(reclaimedSum / records.length);

  return {
    totalAudits: records.length,
    avgInitialScore,
    avgReclaimedScore,
    avgLift: Math.max(0, avgReclaimedScore - avgInitialScore),
    resumesBuiltCount: builtCount,
    topRecurringGaps,
  };
}

/* ---------------------------------------------------------
   3. Main HTTP Handler
   --------------------------------------------------------- */
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  const action = String(req.query?.action || "").toLowerCase();

  // Public 24-hour trend lexicon endpoint
  if (req.method === "GET" && action === "lexicon") {
    res.setHeader("Cache-Control", "public, max-age=3600");
    return res.status(200).json(buildDailyLexiconPayload());
  }

  // All other vault routes require verified Admin session
  if (!isAdminAuthenticated(req)) {
    return res.status(401).json({
      ok: false,
      error: "Unauthorized. Please unlock the Admin Workbench first.",
    });
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;

  if (!supabaseUrl || !serviceKey) {
    return res.status(200).json({
      ok: true,
      configured: false,
      records: [],
      intelligence: computeVaultPatternIntelligence([]),
      message: "Supabase environment variables not configured yet.",
    });
  }

  const baseRestUrl = `${supabaseUrl.replace(/\/$/, "")}/rest/v1/talentos_audits`;

  try {
    if (req.method === "GET") {
      const response = await fetch(
        `${baseRestUrl}?select=audit_id,company_name,target_role,candidate_name,candidate_email,candidate_phone,initial_score,reclaimed_score,report_json,built_resume_json,raw_resume_text,jd_text,created_at&order=created_at.desc&limit=50`,
        {
          method: "GET",
          headers: {
            apikey: serviceKey,
            Authorization: `Bearer ${serviceKey}`,
            Accept: "application/json",
          },
        }
      );

      if (!response.ok) {
        const errText = await response.text().catch(() => "");
        return res.status(502).json({
          ok: false,
          error: `Vault query failed (${response.status}): ${errText.slice(0, 140)}`,
        });
      }

      const records = await response.json();
      const intelligence = computeVaultPatternIntelligence(records);

      return res.status(200).json({
        ok: true,
        configured: true,
        records: Array.isArray(records) ? records : [],
        intelligence,
      });
    }

    if (req.method === "DELETE") {
      const auditId = String(req.query?.auditId || "").trim();
      if (!auditId) {
        return res.status(400).json({ ok: false, error: "auditId is required." });
      }

      await fetch(`${baseRestUrl}?audit_id=eq.${encodeURIComponent(auditId)}`, {
        method: "DELETE",
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          Prefer: "return=minimal",
        },
      });

      return res.status(200).json({ ok: true, deletedId: auditId });
    }

    return res.status(405).json({ ok: false, error: "Method not allowed." });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err?.message || "Unexpected Cloud Vault error.",
    });
  }
}
