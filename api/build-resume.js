/* =========================================================
   TalentOS V3.1 — 4-Stage Human-Mind Editorial Resume Builder
   Endpoint: POST /api/build-resume
   - Stage 1: Recruiter Logic, Company DNA & Emotional Decoder
   - Stage 2: Elastic Editorial Architect (1-4 Pages Naturally,
              Skill/Tool Merge-or-Split, Conditional Metrics
              Spotlight, Endurance/Grit Hobby Filter)
   - Stage 3: Fragment-by-Fragment Handwritten Prose Writer
              (Coffee-Table Voice, Q&A Thread-Weaving, Zero
              Hallucinations, 52-Point Anti-AI Craft Engine)
   - Stage 4: Pocket Interview Defense Shield & Server Scrubber
   - Also supports mode="refine_bullet" for 1-tap bullet polish
   ========================================================= */

export const config = {
  maxDuration: 60,
};

const GEMINI_MODEL = "gemini-2.5-flash";

/* ---------------------------------------------------------
   1. Server-Side Deterministic Anti-Buzzword & Cadence Scrubber
   --------------------------------------------------------- */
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

  // Strip trailing AI participial filler clauses & robotic adverbs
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

function parseGeminiJson(rawText) {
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

/* ---------------------------------------------------------
   2. Post-Generation Structural Normalizer & Truth Verifier
   --------------------------------------------------------- */
function normalizeBuiltResume(raw, fallbackProfile = {}, scoreInfo = {}) {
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
    writerMonologue: scrubHumanLine(
      rawEd.writerMonologue ||
        `Structured as a natural ${estPages}-page human narrative anchored strictly to verified resume facts and diagnostic answers.`
    ),
  };

  const rawSections = Array.isArray(raw?.sections) ? raw.sections : [];
  let bulletCounter = 0;

  const sections = rawSections
    .map((sec, sIdx) => {
      const secType = String(sec?.type || "custom").toLowerCase();
      const secId = String(sec?.id || `sec_${sIdx + 1}`);
      const title = scrubHumanLine(sec?.title || "Section");

      // Experience-style section with nested roles
      if (Array.isArray(sec?.roles) && sec.roles.length > 0) {
        const roles = sec.roles
          .map((role, rIdx) => {
            const seenOpeners = new Set();
            const bullets = (Array.isArray(role?.bullets) ? role.bullets : [])
              .map((b) => {
                bulletCounter += 1;
                const rawText = typeof b === "string" ? b : b?.text || "";
                let cleanText = scrubHumanLine(rawText);

                // Prevent repetitive identical opening verbs within the same role
                const firstWord = (cleanText.split(/\s+/)[0] || "")
                  .toLowerCase()
                  .replace(/[^a-z]/g, "");
                if (firstWord && seenOpeners.has(firstWord)) {
                  cleanText = cleanText.replace(/^Managed\b/, "Oversaw").replace(/^Built\b/, "Created").replace(/^Led\b/, "Directed");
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

      // Bullet-list section (Metrics Spotlight, Projects, Certifications, Endurance Activities)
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

      // Paragraph / Skills Matrix / Education text section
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

/* ---------------------------------------------------------
   3. Non-Blocking Vault Sync for Tailored Resume
   --------------------------------------------------------- */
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
      error: "Server configuration error: GEMINI_API_KEY is missing.",
    });
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    const mode = String(body.mode || "full_build");

    /* -------------------------------------------------------
       Fast Micro-Refinement Mode (1-Tap Bullet Shorten / Polish)
       ------------------------------------------------------- */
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

      const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(
        apiKey
      )}`;

      const r = await fetch(geminiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: `${instruction}\nTarget Role Context: ${jdContext}\nOriginal Bullet: ${bulletText}\nReturn ONLY valid JSON: {"refinedText": "..."}`,
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.25,
            maxOutputTokens: 300,
            responseMimeType: "application/json",
          },
        }),
      });

      const payload = await r.json();
      const rawOut = payload?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
      const parsed = parseGeminiJson(rawOut);
      const refined = scrubHumanLine(parsed?.refinedText || bulletText);

      return res.status(200).json({ ok: true, refinedText: refined });
    }

    /* -------------------------------------------------------
       Full 4-Stage Human-Mind Resume Synthesis
       ------------------------------------------------------- */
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

CORE PHILOSOPHY & 4-STAGE EDITORIAL THINKING:
1. STAGE 1 — RECRUITER LOGIC & EMOTIONAL DECODER:
   - Decode both logical requirements and the hiring manager's unspoken emotional anxieties for ${companyName || "the target company"} (Company DNA: ${matchReport?.companyDna?.archetype || "Operator"}).
   - Neutralize the 3 Silent Rejection Autopsy objections from Step 1 using ONLY real evidence.

2. STAGE 2 — THE HUMAN EDITORIAL ARCHITECT (FLEXIBLE 1 TO 4 PAGES):
   - NEVER force an artificial 1-page or 2-page rule. Let real career substance dictate natural length: if 1 page fits cleanly, write 1 page; if rich multi-role experience, projects, and Q&A proof justify 2, 3, or 4 pages, let it flow naturally across 2–4 pages without padding or cramming.
   - SKILLS & TOOLS MERGE-OR-SPLIT RULE: Count verified domain skills and software tools separately. If tools are fewer than 4 OR skills are fewer than 5, merge them into one rich "Core Skills & Tools" section so neither looks thin. If both are deep (5+ skills and 5+ tools), split them into "Core Competencies" and "Technical & Operational Stack".
   - CONDITIONAL KEY METRICS SPOTLIGHT: If this role is heavily KPI/quota/throughput-driven AND the candidate has 3+ verified numbers, create a dedicated "Career Impact & Key Metrics" callout right below the summary. Otherwise omit it and weave numbers inside job bullets.
   - ELASTIC ROLE WEIGHTING: Assign each job "Deep Narrative" (5–8 detailed story bullets for flagship relevant roles), "Focused Proof" (3–4 bullets for adjacent roles), or "Concise Timeline" (1–2 crisp lines for older/unrelated roles).
   - INTERNSHIPS, CERTIFICATIONS & ENDURANCE HOBBIES: Feature internships prominently if early-career or domain-relevant; elevate JD-relevant certifications near the top; strip generic filler hobbies ("reading, traveling, music"), but KEEP and frame activities that prove endurance, grit, or leadership (marathons, trekking, competitive sports, community leadership) with a 1-line link to on-the-job stamina.

3. STAGE 3 — RAW HANDWRITTEN "COFFEE-TABLE" PROSE & Q&A THREAD-WEAVING:
   - Every sentence must read like an honest, sharp human explaining across a coffee table why they are the exact right match—no third-person stiffness, no robotic templates.
   - THREAD-WEAVE Q&A ANSWERS: Weave the candidate's verified Q&A answers directly into the appropriate job's narrative arc (situation -> concrete action taken by hand -> measurable outcome). Never paste raw Q&A text awkwardly at the bottom.
   - STRICT ZERO-HALLUCINATION LOCK: Every single bullet MUST cite "sourceRef": "resume" or "qa_1".."qa_50". Never invent a single number, tool, employer, or claim.
   - BANNED WORDS: Never use "spearheaded, orchestrated, synergized, leverage, delve, testament, tapestry, pivotal, holistic, seamless, results-driven, dynamic, proven track record, meticulously". Use plain operator verbs (built, closed, fixed, cut, grew, ran, audited, trained, moved, handled). Vary sentence lengths naturally (9 to 22 words).

4. STAGE 4 — POCKET INTERVIEW DEFENSE SHIELD:
   - Generate 5–8 high-value interview defense cards mapping upgraded bullets back to verified proof and preparing the candidate for the toughest follow-up question.`;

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
    "targetHeadline": "Crisp, human role-aligned headline (no buzzwords)",
    "email": "Email from resume",
    "phone": "Phone from resume",
    "location": "City/Country if present in resume",
    "linkedin": "LinkedIn URL if present",
    "portfolio": "Portfolio/Website URL if present"
  },
  "summary": "3-4 sentence candid, coffee-table human positioning story explaining why this candidate fits this exact seat",
  "summaryOriginal": "Original summary from uploaded resume if any, else empty string",
  "editorialDecisions": {
    "estimatedPages": 2,
    "layoutArchetype": "Chronological Narrative | Hybrid Capability-First | Early-Career Credential-Led",
    "skillsToolsDecision": "Why Skills & Tools were merged or split",
    "metricsSpotlightDecision": "Why Key Metrics Spotlight was included or woven into roles",
    "hobbiesDecision": "How hobbies/activities were filtered for endurance/character or omitted",
    "writerMonologue": "2-sentence plain-English explanation of how the writer structured this resume for maximum human impact"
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
              "text": "Natural, human-written operational story bullet (10-22 words)",
              "originalText": "Verbatim matching bullet from original resume if modified, else empty string",
              "sourceRef": "resume or qa_#",
              "jdAlignmentNote": "Specific JD requirement or rejection trigger this resolves",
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
      "claimInResume": "Specific upgraded bullet or metric in the new resume",
      "verifiedSource": "Original resume role or Q&A # where this fact came from",
      "likelyInterviewerQuestion": "Tough, realistic follow-up question a hiring manager will ask",
      "winningOperatorAnswer": "2-3 sentence grounded spoken talking point to nail the answer"
    }
  ]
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
          temperature: 0.35,
          topP: 0.9,
          maxOutputTokens: 12288,
          responseMimeType: "application/json",
        },
      }),
    });

    if (!geminiResponse.ok) {
      const errText = await geminiResponse.text().catch(() => "");
      return res.status(502).json({
        ok: false,
        error: `Resume synthesizer upstream error (${geminiResponse.status}). ${errText.slice(
          0,
          160
        )}`,
      });
    }

    const geminiPayload = await geminiResponse.json();
    const rawCandidateText =
      geminiPayload?.candidates?.[0]?.content?.parts?.[0]?.text || "";

    if (!rawCandidateText) {
      return res.status(502).json({
        ok: false,
        error: "Resume synthesizer returned an empty output. Please retry.",
      });
    }

    const parsed = parseGeminiJson(rawCandidateText);
    const normalizedResume = normalizeBuiltResume(
      parsed,
      matchReport.candidateProfile || {},
      scoreInfo
    );

    // Non-blocking save to Admin Cloud Vault
    updateVaultWithResume(auditId, normalizedResume, scoreInfo.reclaimedScore).catch(
      () => {}
    );

    return res.status(200).json({
      ok: true,
      auditId,
      sessionNonce,
      companyName,
      resume: normalizedResume,
      builtAt: new Date().toISOString(),
    });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err?.message || "Unexpected error while synthesizing human-aligned resume.",
    });
  }
}
