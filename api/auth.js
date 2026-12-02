/* =========================================================
   TalentOS V2.0 — Server Endpoint: /api/auth
   Verifies ADMIN_PASSCODE via constant-time comparison and
   issues an HMAC-SHA256 signed HttpOnly session cookie.
   ========================================================= */

const crypto = require("crypto");

const COOKIE_NAME = "talentos_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24; // 24 hours

function getSigningSecret() {
  const pass = process.env.ADMIN_PASSCODE || "";
  const api = process.env.GEMINI_API_KEY || "talentos_fallback_salt";
  return crypto.createHash("sha256").update(`${pass}::${api}`).digest("hex");
}

function createSessionToken() {
  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  const payload = `admin.${expiresAt}`;
  const sig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(payload)
    .digest("hex");
  return `${payload}.${sig}`;
}

function verifySessionToken(token) {
  if (!token || typeof token !== "string") return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;

  const [role, expStr, sig] = parts;
  if (role !== "admin") return false;

  const expiresAt = Number(expStr);
  if (!Number.isFinite(expiresAt) || expiresAt <= Math.floor(Date.now() / 1000)) {
    return false;
  }

  const expectedSig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(`${role}.${expStr}`)
    .digest("hex");

  const sigBuf = Buffer.from(sig, "utf8");
  const expBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expBuf.length) return false;

  return crypto.timingSafeEqual(sigBuf, expBuf);
}

function parseCookies(cookieHeader) {
  const list = {};
  if (!cookieHeader) return list;
  cookieHeader.split(";").forEach((pair) => {
    const idx = pair.indexOf("=");
    if (idx > -1) {
      const key = pair.slice(0, idx).trim();
      const val = pair.slice(idx + 1).trim();
      list[key] = decodeURIComponent(val);
    }
  });
  return list;
}

function safeComparePasscode(input, actual) {
  const a = Buffer.from(String(input || ""), "utf8");
  const b = Buffer.from(String(actual || ""), "utf8");
  if (a.length === 0 || a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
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
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");

  const configuredPasscode = (process.env.ADMIN_PASSCODE || "").trim();
  if (!configuredPasscode) {
    return res.status(500).json({
      authenticated: false,
      error: "Server misconfiguration: ADMIN_PASSCODE is not set in Vercel Environment Variables.",
    });
  }

  const cookies = parseCookies(req.headers.cookie);
  const isAlreadyAuthed = verifySessionToken(cookies[COOKIE_NAME]);

  if (req.method === "GET") {
    return res.status(200).json({ authenticated: isAlreadyAuthed });
  }

  if (req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const body = parseBody(req);
  const action = body.action || "login";

  if (action === "logout") {
    res.setHeader(
      "Set-Cookie",
      `${COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`
    );
    return res.status(200).json({ authenticated: false });
  }

  const candidatePasscode = String(body.passcode || "").trim();
  if (!safeComparePasscode(candidatePasscode, configuredPasscode)) {
    return res.status(401).json({
      authenticated: false,
      error: "Invalid Admin Passcode. Check your Vercel ADMIN_PASSCODE and retry.",
    });
  }

  const token = createSessionToken();
  res.setHeader(
    "Set-Cookie",
    `${COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${SESSION_TTL_SECONDS}`
  );

  return res.status(200).json({ authenticated: true });
};
