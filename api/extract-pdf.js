/* =========================================================
   TalentOS V4.0 — Multi-Model Multimodal Vision PDF Extractor
   Endpoint: POST /api/extract-pdf
   Cascades across Gemini 4 & 3.8/3.5 Vision models to transcribe
   Canva, scanned, and custom-font PDFs verbatim.
   ========================================================= */

export const config = {
  maxDuration: 60,
};

const VISION_MODELS = [
  "gemini-4-hydrogen",
  "gemini-3.8-flash",
  "gemini-3.5-flash-lite",
];

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");

  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method not allowed." });
  }

  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ ok: false, error: "GEMINI_API_KEY is not configured." });
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    const rawBase64 = String(body.base64Data || body.pdfBase64 || "").trim();
    const cleanBase64 = rawBase64.replace(/^data:application\/pdf;base64,/i, "");

    if (!cleanBase64 || cleanBase64.length < 100) {
      return res.status(400).json({ ok: false, error: "Missing or invalid PDF base64 payload." });
    }

    const prompt = `Transcribe EVERY SINGLE WORD of this resume PDF verbatim in clean, logical reading order (top to bottom, left column then right column if multi-column).
Include:
- Full name, phone, email, location, LinkedIn/portfolio links
- Summary / profile
- Every job title, company name, location, dates, and every single bullet point
- Skills, tools, languages, certifications, education, projects, and hobbies/activities
Do NOT summarize, paraphrase, omit, or add commentary. Output ONLY the extracted plain text.`;

    let lastError = "PDF Vision extraction failed.";

    for (const model of VISION_MODELS) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 24000);

      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
          apiKey
        )}`;

        const response = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            contents: [
              {
                role: "user",
                parts: [
                  {
                    inlineData: {
                      mimeType: "application/pdf",
                      data: cleanBase64,
                    },
                  },
                  { text: prompt },
                ],
              },
            ],
            generationConfig: {
              maxOutputTokens: 8192,
            },
          }),
        });

        clearTimeout(timer);

        if (!response.ok) {
          const errTxt = await response.text().catch(() => "");
          lastError = `${model} (${response.status}): ${errTxt.slice(0, 140)}`;
          continue;
        }

        const payload = await response.json();
        const extractedText =
          payload?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";

        if (extractedText.length >= 60) {
          return res.status(200).json({
            ok: true,
            modelUsed: model,
            text: extractedText,
          });
        }
      } catch (err) {
        clearTimeout(timer);
        lastError = err?.message || lastError;
      }
    }

    return res.status(502).json({ ok: false, error: lastError });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err?.message || "Unexpected error during PDF Vision extraction.",
    });
  }
}
