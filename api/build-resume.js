/* =========================================================
   TalentOS V4.0 — Multi-Provider Human-Mind Resume Synthesizer
   Endpoint: POST /api/build-resume
   - Runs ALL available AI models independently in parallel:
     * Gemini Council (4-Carbon, 4-Neon, 4-Hydrogen, 3.8-Flash,
       3.5-Flash-Lite)
     * OpenAI Council (gpt-6.2-sol, gpt-6.1-terra, gpt-4.1)
     * Anthropic Council (claude-opus-5-5, claude-sonnet-5-5)
     * Groq & OpenRouter Councils (when configured)
   - Evaluates every independent draft on Human Cadence,
     Zero-Buzzword Authenticity & Verified Metric Density,
     then selects & refines ONE cohesive human resume.
   ========================================================= */

export const config = {
  maxDuration: 60,
};

const MODEL_TIMEOUT_MS = 28000;

const SERVER_VERB_MAP = [
  [/\bspearheaded\b/gi, "led"],
  [/\borchestrated\b/gi, "coordinated"],
  [/\bsynergized\b/gi, "aligned"],
  [/\bleveraged\b/gi, "used"],
  [/\bleveraging\b/gi, "using"],
  [/\butilized\b/gi, "used"],
  [/\butilizing\b/gi, "using"],
  [/\bpioneered\b/gi, "built"],
  [/\bchampioned\b/gi, "backed"],
  [/\bcatalyzed\b/gi, "sparked"],
  [/\barchitected\b/gi, "designed"],
  [/\bconceptualized\b/gi, "designed"],
  [/\brevolutionized\b/gi, "rebuilt"],
  [/\bsupercharged\b/gi, "accelerated"],
  [/\bbolstered\b/gi, "strengthened"],
  [/\bfostered\b/gi, "built"],
  [/\bfostering\b/gi, "building"],
  [/\bcultivated\b/gi, "grew"],
  [/\bnavigated\b/gi, "handled"],
  [/\bstreamlined\b/gi, "simplified"],
  [/\bfacilitated\b/gi, "ran"],
  [/\bendeavored to\b/gi, "worked to"],
  [/\bplayed a pivotal role in\b/gi, "helped lead"],
  [/\bplayed a key role in\b/gi, "contributed directly to"],
  [/\bserved as a liaison between\b/gi, "connected"],
];

function capFirst(str) {
  if (!str) return "";
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function scrubHumanLine(raw) {
  let text = String(raw || "").trim();
  if (!text) return "";

  for (const [rx, rep] of SERVER_VERB_MAP) {
    text = text.replace(rx, (m) => (m[0] === m[0].toUpperCase() ? capFirst(rep) : rep));
  }

  text = text
    .replace(
      /,\s*(?:thereby\s+)?(?:resulting in|driving|ensuring|fostering|enabling|enhancing|maximizing|optimizing|delivering)\s+(?:improved|enhanced|seamless|greater|stronger|optimal|significant|sustainable)[^.;]*/gi,
      ""
    )
    .replace(/^(?:Successfully|Effectively|Proactively|Strategically|Diligently|Consistently)\s+/i, "")
    .replace(/\b(?:seamlessly|meticulously|tirelessly|relentlessly|proactively|strategically)\s+/gi, "")
    .replace(
      /\b(?:results-driven|detail-oriented|dynamic|seasoned)\s+(?=(?:professional|leader|specialist|manager|executive))/gi,
      ""
    )
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([,.;])/g, "$1")
    .trim();

  if (text && /^[a-z]/.test(text)) {
    text = capFirst(text);
  }
  return text;
}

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
    throw new Error("Resume synthesizer returned malformed JSON.");
  }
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
   1. Independent Provider Draft Builders
   --------------------------------------------------------- */
async function buildWithGemini({ apiKey, model, priority, systemInstruction, userPrompt }) {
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
        maxOutputTokens: 12288,
        responseMimeType: "application/json",
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`${model} (${res.status}): ${errText.slice(0, 120)}`);
  }

  const payload = await res.json();
  const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text || "";
  if (!rawText) throw new Error(`${model} returned empty output.`);
  return { provider: "Google", model, priority, parsed: parseJsonSafe(rawText) };
}

async function buildWithOpenAICompatible({
  endpoint,
  apiKey,
  provider,
  model,
  priority,
  extraHeaders = {},
  systemInstruction,
  userPrompt,
}) {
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
    const errText = await res.text().catch(() => "");
    throw new Error(`${model} (${res.status}): ${errText.slice(0, 120)}`);
  }

  const payload = await res.json();
  const rawText = payload?.choices?.[0]?.message?.content || "";
  if (!rawText) throw new Error(`${model} returned empty output.`);
  return { provider, model, priority, parsed: parseJsonSafe(rawText) };
}

async function buildWithAnthropic({ apiKey, model, priority, systemInstruction, userPrompt }) {
  const res = await fetchWithTimeout("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model,
      max_tokens: 12288,
      system: `${systemInstruction}\nReturn strictly valid raw JSON with no markdown fences.`,
      messages: [{ role: "user", content: userPrompt }],
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`${model} (${res.status}): ${errText.slice(0, 120)}`);
  }

  const payload = await res.json();
  const rawText = payload?.content?.[0]?.text || "";
  if (!rawText) throw new Error(`${model} returned empty output.`);
  return { provider: "Anthropic", model, priority, parsed: parseJsonSafe(rawText) };
}

/* ---------------------------------------------------------
   2. Post-Generation Structural Normalizer & Human-Voice Judge
   --------------------------------------------------------- */
function normalizeBuiltResume(raw, fallbackProfile = {}, scoreInfo = {}, metaInfo = {}) {
  const header = {
    fullName: scrubHumanLine(raw?.header?.fullName || fallbackProfile.fullName || "Candidate"),
    targetHeadline: scrubHumanLine(
      raw?.header?.targetHeadline || fallbackProfile.currentTitle || "Operations & Growth Leader"
    ),
    email: String(raw?.header?.email || fallbackProfile.email || "").trim(),
    phone: String(raw?.header?.phone || fallbackProfile.phone || "").trim(),
    location: scrubHumanLine(raw?.header?.location || ""),
    linkedin: String(raw?.header?.linkedin || fallbackProfile.linkedin || "").trim(),
    portfolio: String(raw?.header?.portfolio || fallbackProfile.portfolio || "").trim(),
  };

  const summary = scrubHumanLine(raw?.summary || "");
  const summaryOriginal = String(raw?.summaryOriginal || "").trim();

  const rawEd = raw?.editorialDecisions || {};
  const estPages = Math.max(1, Math.min(4, Math.round(Number(rawEd.estimatedPages) || 1)));
  const councilNote =
    metaInfo.councilModels && metaInfo.councilModels.length > 1
      ? ` Synthesized across ${metaInfo.councilModels.length} independent AI models (${metaInfo.councilModels.join(
          ", "
        )}) with ${metaInfo.winnerModel} selected as lead voice.`
      : "";

  const editorialDecisions = {
    estimatedPages: estPages,
    layoutArchetype: scrubHumanLine(rawEd.layoutArchetype || "Reverse-Chronological Narrative"),
    skillsToolsDecision: scrubHumanLine(
      rawEd.skillsToolsDecision || "Balanced capabilities and tools for rapid recruiter scanning."
    ),
    metricsSpotlightDecision: scrubHumanLine(
      rawEd.metricsSpotlightDecision || "Metrics woven directly inside operational bullets."
    ),
    hobbiesDecision: scrubHumanLine(
      rawEd.hobbiesDecision || "Included only high-endurance and leadership-signaling activities."
    ),
    writerMonologue: `${scrubHumanLine(
      rawEd.writerMonologue ||
        `Structured as a natural ${estPages}-page human narrative anchored strictly to verified resume facts and diagnostic answers.`
    )}${councilNote}`,
    synthesizerModel: metaInfo.winnerModel || "gemini-3.5-flash-lite",
    councilModels: metaInfo.councilModels || [],
  };

  const rawSections = Array.isArray(raw?.sections) ? raw.sections : [];
  let bulletCounter = 0;

  const sections = rawSections
    .map((sec, sIdx) => {
      const secType = String(sec?.type || "custom").toLowerCase();
      const secId = String(sec?.id || `sec_${sIdx + 1}`);
      const title = scrubHumanLine(sec?.title || "Section");

      if (Array.isArray(sec?.roles) && sec.roles.length > 0) {
        const roles = sec.roles
          .map((role, rIdx) => {
            const seenOpeners = new Set();
            const bullets = (Array.isArray(role?.bullets) ? role.bullets : [])
              .map((b) => {
                bulletCounter += 1;
                const rawText = typeof b === "string" ? b : b?.text || "";
                let cleanText = scrubHumanLine(rawText);

                const firstWord = (cleanText.split(/\s+/)[0] || "")
                  .toLowerCase()
                  .replace(/[^a-z]/g, "");
                if (firstWord && seenOpeners.has(firstWord)) {
                  cleanText = cleanText
                    .replace(/^Managed\b/, "Oversaw")
                    .replace(/^Built\b/, "Created")
                    .replace(/^Led\b/, "Directed");
                }
                if (firstWord) seenOpeners.add(firstWord);

                const orig = typeof b === "object" ? String(b?.originalText || "").trim() : "";
                const sourceRef =
                  typeof b === "object" && b?.sourceRef ? String(b.sourceRef).trim() : "resume";
                const jdNote =
                  typeof b === "object" && b?.jdAlignmentNote
                    ? scrubHumanLine(b.jdAlignmentNote)
                    : "";
                const isModified =
                  typeof b === "object" && typeof b?.isModified === "boolean"
                    ? b.isModified
                    : Boolean(sourceRef !== "resume" || (orig && orig !== cleanText));

                return {
                  id: `b_${bulletCounter}`,
                  text: cleanText,
                  originalText: orig,
                  sourceRef,
                  jdAlignmentNote: jdNote,
                  isModified,
                };
              })
              .filter((b) => b.text.length >= 8);

            return {
              id: `role_${sIdx + 1}_${rIdx + 1}`,
              title: scrubHumanLine(role?.title || ""),
              company: scrubHumanLine(role?.company || ""),
              location: scrubHumanLine(role?.location || ""),
              dates: scrubHumanLine(role?.dates || ""),
              depthTier: String(role?.depthTier || "Focused Proof").trim(),
              bullets,
            };
          })
          .filter((r) => r.title || r.company);

        return {
          id: secId,
          type: "experience",
          title,
          roles,
        };
      }

      if (Array.isArray(sec?.bullets) && sec.bullets.length > 0) {
        const bullets = sec.bullets
          .map((b) => {
            bulletCounter += 1;
            const rawText = typeof b === "string" ? b : b?.text || "";
            const cleanText = scrubHumanLine(rawText);
            const orig = typeof b === "object" ? String(b?.originalText || "").trim() : "";
            const sourceRef =
              typeof b === "object" && b?.sourceRef ? String(b.sourceRef).trim() : "resume";
            const jdNote =
              typeof b === "object" && b?.jdAlignmentNote
                ? scrubHumanLine(b.jdAlignmentNote)
                : "";
            const isModified =
              typeof b === "object" && typeof b?.isModified === "boolean"
                ? b.isModified
                : Boolean(sourceRef !== "resume" || (orig && orig !== cleanText));

            return {
              id: `b_${bulletCounter}`,
              text: cleanText,
              originalText: orig,
              sourceRef,
              jdAlignmentNote: jdNote,
              isModified,
            };
          })
          .filter((b) => b.text.length >= 4);

        return {
          id: secId,
          type: secType,
          title,
          bullets,
        };
      }

      const content = scrubHumanLine(sec?.content || "");
      return {
        id: secId,
        type: secType,
        title,
        content,
        isModified: Boolean(sec?.isModified),
      };
    })
    .filter(
      (s) =>
        (Array.isArray(s.roles) && s.roles.length > 0) ||
        (Array.isArray(s.bullets) && s.bullets.length > 0) ||
        (typeof s.content === "string" && s.content.length > 0)
    );

  const defenseSheet = (Array.isArray(raw?.defenseSheet) ? raw.defenseSheet : [])
    .slice(0, 12)
    .map((item) => ({
      claimInResume: scrubHumanLine(item?.claimInResume || ""),
      verifiedSource: scrubHumanLine(item?.verifiedSource || "Verified Resume + Q&A"),
      likelyInterviewerQuestion: scrubHumanLine(item?.likelyInterviewerQuestion || ""),
      winningOperatorAnswer: scrubHumanLine(item?.winningOperatorAnswer || ""),
    }))
    .filter((d) => d.claimInResume && d.winningOperatorAnswer);

  return {
    header,
    summary,
    summaryMeta: {
      originalText: summaryOriginal,
      isModified: true,
      sourceRef: "resume+qa",
    },
    editorialDecisions,
    sections,
    defenseSheet,
    scoreSummary: {
      initialScore: Number(scoreInfo.initialScore) || 0,
      reclaimedScore: Number(scoreInfo.reclaimedScore) || Number(scoreInfo.initialScore) || 0,
    },
  };
}

function scoreHumanDraftQuality(resumeObj, priorityBoost = 0) {
  const allBullets = [];
  for (const sec of resumeObj.sections || []) {
    if (Array.isArray(sec.bullets)) sec.bullets.forEach((b) => allBullets.push(b.text));
    if (Array.isArray(sec.roles)) {
      sec.roles.forEach((r) => (r.bullets || []).forEach((b) => allBullets.push(b.text)));
    }
  }
  const fullText = [resumeObj.summary, ...allBullets].join(" ");
  const numbersCount = (fullText.match(/\d+(?:[.,]\d+)?%?/g) || []).length;
  const qaLinkedCount = allBullets.filter((t) => t.length >= 25).length;
  const buzzwordHits = (
    fullText.match(
      /\b(?:synergy|paradigm|tapestry|delve|testament|holistic|pivotal|realm|beacon|spearheaded|orchestrated|leveraged)\b/gi
    ) || []
  ).length;

  // Reward burstiness (natural sentence length variation)
  const lengths = allBullets.map((b) => b.split(/\s+/).length);
  const mean = lengths.length ? lengths.reduce((a, b) => a + b, 0) / lengths.length : 15;
  const variance = lengths.length
    ? lengths.reduce((acc, l) => acc + Math.pow(l - mean, 2), 0) / lengths.length
    : 0;
  const burstinessBonus = Math.min(20, Math.round(Math.sqrt(variance) * 3));

  return (
    qaLinkedCount * 4 +
    numbersCount * 3 +
    burstinessBonus +
    Math.round(priorityBoost * 0.25) -
    buzzwordHits * 18
  );
}

async function updateVaultWithResume(auditId, builtResume, reclaimedScore) {
  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;
  if (!supabaseUrl || !serviceKey || !auditId) return;

  try {
    await fetch(
      `${supabaseUrl.replace(/\/$/, "")}/rest/v1/talentos_audits?audit_id=eq.${encodeURIComponent(
        auditId
      )}`,
      {
        method: "PATCH",
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          "Content-Type": "application/json",
          Prefer: "return=minimal",
        },
        body: JSON.stringify({
          reclaimed_score: reclaimedScore,
          built_resume_json: builtResume,
          updated_at: new Date().toISOString(),
        }),
      }
    );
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
      error: "No AI provider keys configured. Add GEMINI_API_KEY in Vercel.",
    });
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    const mode = String(body.mode || "full_build");

    if (mode === "refine_bullet") {
      const bulletText = String(body.bulletText || "").trim().slice(0, 1200);
      const action = String(body.action || "plain_english");
      const jdContext = String(body.jdContext || "").trim().slice(0, 1500);

      if (!bulletText) {
        return res.status(400).json({ ok: false, error: "No bullet text provided." });
      }

      const instruction =
        action === "shorten"
          ? "Compress this resume bullet into one razor-sharp 11-to-15 word line. Keep every real number, tool, and outcome. Zero AI buzzwords."
          : "Rewrite this resume bullet in raw, plain-spoken human operator English—like an experienced practitioner explaining what they actually did across a coffee table. Keep all exact facts and numbers. Zero corporate buzzwords.";

      const polishTasks = [];
      if (geminiKey) {
        polishTasks.push(
          buildWithGemini({
            apiKey: geminiKey,
            model: "gemini-3.5-flash-lite",
            priority: 85,
            systemInstruction: "You are a human executive resume editor. Output strict JSON only.",
            userPrompt: `${instruction}\nTarget Role Context: ${jdContext}\nOriginal Bullet: ${bulletText}\nReturn ONLY valid JSON: {"refinedText": "..."}`,
          })
        );
      }
      if (openAiKey) {
        polishTasks.push(
          buildWithOpenAICompatible({
            endpoint: "https://api.openai.com/v1/chat/completions",
            apiKey: openAiKey,
            provider: "OpenAI",
            model: "gpt-6.2-sol",
            priority: 95,
            systemInstruction: "You are a human executive resume editor. Output strict JSON only.",
            userPrompt: `${instruction}\nTarget Role Context: ${jdContext}\nOriginal Bullet: ${bulletText}\nReturn ONLY valid JSON: {"refinedText": "..."}`,
          })
        );
      }

      const settledPolish = await Promise.allSettled(polishTasks);
      const bestPolish = settledPolish.find((r) => r.status === "fulfilled" && r.value?.parsed);
      const refined = scrubHumanLine(bestPolish?.value?.parsed?.refinedText || bulletText);

      return res.status(200).json({ ok: true, refinedText: refined });
    }

    const auditId = String(body.auditId || `build_${Date.now()}`).slice(0, 80);
    const sessionNonce = String(body.sessionNonce || "").slice(0, 80);
    const companyName = String(body.companyName || "").trim().slice(0, 140);
    const jdText = String(body.jdText || "").trim().slice(0, 26000);
    const extraContext = String(body.extraContext || "").trim().slice(0, 4000);
    const resumeText = String(body.resumeText || "").trim().slice(0, 32000);
    const matchReport =
      body.matchReport && typeof body.matchReport === "object" ? body.matchReport : {};
    const qaResponses = Array.isArray(body.qaResponses) ? body.qaResponses : [];
    const scoreInfo = {
      initialScore: matchReport.initialScore ?? body.initialScore ?? 0,
      reclaimedScore: body.reclaimedScore ?? matchReport.initialScore ?? 0,
    };

    if (!resumeText || !jdText) {
      return res.status(400).json({
        ok: false,
        error: "Both the original resume text and target job description are required.",
      });
    }

    const answeredQa = qaResponses
      .filter((q) => q && String(q.answer || "").trim().length >= 3)
      .map((q) => ({
        id: q.id,
        gapTitle: q.gapTitle,
        targetSection: q.targetSection,
        question: q.question,
        candidateVerifiedAnswer: String(q.answer).trim(),
      }));

    const systemInstruction = `You are a master human career writer and executive biographer. You write resumes with a pen-and-paper mindset—candid, grounded, emotionally intelligent, and 100% free of corporate AI clichés.

4-STAGE EDITORIAL THINKING:
1. RECRUITER LOGIC & EMOTIONAL DECODER: Decode both logical requirements and the hiring manager's unspoken emotional anxieties for ${companyName || "the target company"} (Company DNA: ${matchReport?.companyDna?.archetype || "Operator"}). Neutralize the 3 Silent Rejection Autopsy objections using ONLY real evidence.
2. HUMAN EDITORIAL ARCHITECT (FLEXIBLE 1 TO 4 PAGES):
   - NEVER force an artificial 1-page or 2-page rule. Let real career substance dictate natural length (1, 2, 3, or 4 pages) without padding or cramming.
   - SKILLS & TOOLS MERGE-OR-SPLIT: If tools < 4 OR skills < 5, merge into "Core Skills & Tools". If both are deep (5+ each), split into "Core Competencies" and "Technical & Operational Stack".
   - CONDITIONAL KEY METRICS SPOTLIGHT: If role is KPI/quota-driven AND candidate has 3+ verified numbers, add "Career Impact & Key Metrics" callout below summary; otherwise weave inside job bullets.
   - ELASTIC ROLE WEIGHTING: Deep Narrative (5–8 bullets) for flagship roles, Focused Proof (3–4) for adjacent roles, Concise Timeline (1–2 lines) for older roles.
   - INTERNSHIPS, CERTIFICATIONS & ENDURANCE HOBBIES: Strip generic filler hobbies ("reading, music"), but KEEP activities proving endurance/grit/leadership (marathons, trekking, competitive sports) with a 1-line link to work stamina.
3. RAW HANDWRITTEN "COFFEE-TABLE" PROSE & Q&A THREAD-WEAVING:
   - Weave verified Q&A answers directly into the matching job's narrative arc.
   - STRICT ZERO-HALLUCINATION LOCK: Every bullet MUST cite "sourceRef": "resume" or "qa_1".."qa_50". Never invent numbers, tools, or claims.
   - BANNED WORDS: Never use "spearheaded, orchestrated, synergized, leverage, delve, testament, tapestry, pivotal, holistic, seamless, results-driven, dynamic, proven track record, meticulously". Use plain operator verbs (built, closed, fixed, cut, grew, ran, audited, trained, moved, handled). Vary sentence lengths naturally (9 to 22 words).
4. POCKET INTERVIEW DEFENSE SHIELD: Generate 5–8 defense cards mapping upgraded bullets back to verified proof and likely interviewer follow-up questions.`;

    const userPrompt = `TARGET COMPANY: ${companyName}
DECODED TARGET ROLE: ${matchReport.targetRoleTitle || "Target Role"}
${extraContext ? `OPTIONAL HR / HIRING CONTEXT:\n${extraContext}\n` : ""}
COMPANY DNA & REJECTION AUTOPSY TO NEUTRALIZE:
${JSON.stringify({
  companyDna: matchReport.companyDna || {},
  rejectionAutopsy: matchReport.rejectionAutopsy || {},
})}

VERIFIED CANDIDATE Q&A ANSWERS (THREAD-WEAVE THESE NATURALLY):
${JSON.stringify(answeredQa, null, 2)}

================ JOB DESCRIPTION ================
${jdText}

================ ORIGINAL CANDIDATE RESUME ================
${resumeText}

Return ONLY valid JSON matching this exact schema:
{
  "header": {
    "fullName": "Candidate Full Name",
    "targetHeadline": "Crisp, human role-aligned headline",
    "email": "Email from resume",
    "phone": "Phone from resume",
    "location": "City/Country if present",
    "linkedin": "LinkedIn URL if present",
    "portfolio": "Portfolio URL if present"
  },
  "summary": "3-4 sentence candid coffee-table human positioning story",
  "summaryOriginal": "Original summary from uploaded resume if any",
  "editorialDecisions": {
    "estimatedPages": 2,
    "layoutArchetype": "Chronological Narrative | Hybrid Capability-First | Early-Career Credential-Led",
    "skillsToolsDecision": "Why Skills & Tools were merged or split",
    "metricsSpotlightDecision": "Why Key Metrics Spotlight was included or woven into roles",
    "hobbiesDecision": "How hobbies/activities were filtered for endurance/character or omitted",
    "writerMonologue": "2-sentence plain-English explanation of how the writer structured this resume"
  },
  "sections": [
    {
      "id": "sec_metrics",
      "type": "metrics",
      "title": "Career Impact & Key Metrics",
      "bullets": [
        {
          "text": "Quantified achievement line",
          "originalText": "",
          "sourceRef": "resume or qa_#",
          "jdAlignmentNote": "Which JD KPI this proves",
          "isModified": true
        }
      ]
    },
    {
      "id": "sec_skills",
      "type": "skills",
      "title": "Core Skills & Tools",
      "content": "Clean, scannable grouping of verified competencies and software tools"
    },
    {
      "id": "sec_experience",
      "type": "experience",
      "title": "Work Experience",
      "roles": [
        {
          "title": "Exact Job Title",
          "company": "Exact Company Name",
          "location": "Location if present",
          "dates": "Exact Dates",
          "depthTier": "Deep Narrative | Focused Proof | Concise Timeline",
          "bullets": [
            {
              "text": "Natural human-written operational story bullet (10-22 words)",
              "originalText": "Verbatim matching bullet from original resume if modified",
              "sourceRef": "resume or qa_#",
              "jdAlignmentNote": "Specific JD requirement resolved",
              "isModified": true
            }
          ]
        }
      ]
    },
    {
      "id": "sec_education",
      "type": "education",
      "title": "Education & Certifications",
      "content": "Degrees, institutions, years, and JD-relevant certifications"
    }
  ],
  "defenseSheet": [
    {
      "claimInResume": "Specific upgraded bullet or metric",
      "verifiedSource": "Original resume role or Q&A #",
      "likelyInterviewerQuestion": "Tough follow-up question a hiring manager will ask",
      "winningOperatorAnswer": "2-3 sentence grounded spoken talking point"
    }
  ]
}`;

    // Dispatch Independent Parallel Resume Synthesis Across All Configured AI Models
    const builderTasks = [];

    if (geminiKey) {
      for (const gm of [
        { id: "gemini-4-carbon", priority: 100 },
        { id: "gemini-4-neon", priority: 95 },
        { id: "gemini-4-hydrogen", priority: 90 },
        { id: "gemini-3.8-flash", priority: 85 },
        { id: "gemini-3.5-flash-lite", priority: 80 },
      ]) {
        builderTasks.push(
          buildWithGemini({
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
        { id: "gpt-6.1-terra", priority: 92 },
        { id: "gpt-4.1", priority: 84 },
      ]) {
        builderTasks.push(
          buildWithOpenAICompatible({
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
        { id: "claude-sonnet-5-5", priority: 94 },
      ]) {
        builderTasks.push(
          buildWithAnthropic({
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
      builderTasks.push(
        buildWithOpenAICompatible({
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
      builderTasks.push(
        buildWithOpenAICompatible({
          endpoint: "https://openrouter.ai/api/v1/chat/completions",
          apiKey: openRouterKey,
          provider: "OpenRouter",
          model: "openrouter/auto",
          priority: 89,
          extraHeaders: { "HTTP-Referer": "https://talentos-engine-1.vercel.app" },
          systemInstruction,
          userPrompt,
        })
      );
    }

    const settled = await Promise.allSettled(builderTasks);
    const successfulDrafts = settled
      .filter((r) => r.status === "fulfilled" && r.value?.parsed)
      .map((r) => r.value);

    if (successfulDrafts.length === 0) {
      const firstErr = settled.find((r) => r.status === "rejected")?.reason;
      return res.status(502).json({
        ok: false,
        error: `Resume synthesizer upstream error: ${firstErr?.message || "All models failed."}`,
      });
    }

    const councilModels = successfulDrafts.map((d) => d.model);

    // Evaluate all independent drafts and pick the most natural, evidence-dense human draft
    const rankedDrafts = successfulDrafts
      .map((d) => {
        const provisional = normalizeBuiltResume(
          d.parsed,
          matchReport.candidateProfile || {},
          scoreInfo,
          { winnerModel: d.model, councilModels }
        );
        return {
          model: d.model,
          resume: provisional,
          qualityScore: scoreHumanDraftQuality(provisional, d.priority),
        };
      })
      .sort((a, b) => b.qualityScore - a.qualityScore);

    const winner = rankedDrafts[0];
    updateVaultWithResume(auditId, winner.resume, scoreInfo.reclaimedScore).catch(() => {});

    return res.status(200).json({
      ok: true,
      auditId,
      sessionNonce,
      companyName,
      modelWinner: winner.model,
      councilModels,
      resume: winner.resume,
      builtAt: new Date().toISOString(),
    });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err?.message || "Unexpected error while synthesizing human-aligned resume.",
    });
  }
}
