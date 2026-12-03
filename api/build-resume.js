/* =========================================================
   TalentOS V3.2 — Multi-Model Human-Mind Resume Synthesizer
   Endpoint: POST /api/build-resume
   - Runs gemini-3.6-flash + gemini-3.5-flash-lite in parallel
     and uses a Human-Authenticity Judge to select the most
     natural, zero-buzzword, evidence-locked resume draft
   - Elastic 1-to-4 Page Editorial Architect
   - Pocket Interview Defense Shield & 1-Tap Bullet Refiner
   ========================================================= */

export const config = {
  maxDuration: 60,
};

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

function normalizeBuiltResume(raw, fallbackProfile = {}, scoreInfo = {}, modelWinner = "gemini-3.6-flash") {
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
    synthesizerModel: modelWinner,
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

function scoreHumanDraftQuality(resumeObj) {
  const allBullets = [];
  for (const sec of resumeObj.sections || []) {
    if (Array.isArray(sec.bullets)) sec.bullets.forEach((b) => allBullets.push(b.text));
    if (Array.isArray(sec.roles)) {
      sec.roles.forEach((r) => (r.bullets || []).forEach((b) => allBullets.push(b.text)));
    }
  }
  const fullText = [resumeObj.summary, ...allBullets].join(" ");
  const numbersCount = (fullText.match(/\d+(?:[.,]\d+)?%?/g) || []).length;
  const buzzwordHits = (
    fullText.match(/\b(?:synergy|paradigm|tapestry|delve|testament|holistic|pivotal|realm|beacon)\b/gi) || []
  ).length;
  return allBullets.length * 4 + numbersCount * 3 - buzzwordHits * 15;
}

async function callGeminiBuilder({ apiKey, model, systemInstruction, userPrompt }) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
    apiKey
  )}`;

  const response = await fetch(url, {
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

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new Error(`${model} (${response.status}): ${errText.slice(0, 140)}`);
  }

  const payload = await response.json();
  const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text || "";
  if (!rawText) throw new Error(`${model} returned empty output.`);
  return { model, parsed: parseJsonSafe(rawText) };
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

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");

  if (req.method === "OPTIONS") return res.status(200).end();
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

      const out = await callGeminiBuilder({
        apiKey,
        model: "gemini-3.5-flash-lite",
        systemInstruction: "You are a human executive resume editor. Output strict JSON only.",
        userPrompt: `${instruction}\nTarget Role Context: ${jdContext}\nOriginal Bullet: ${bulletText}\nReturn ONLY valid JSON: {"refinedText": "..."}`,
      });

      const refined = scrubHumanLine(out.parsed?.refinedText || bulletText);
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
   - BANNED WORDS: Never use "spearheaded, orchestrated, synergized, leverage, delve, testament, tapestry, pivotal, holistic, seamless, results-driven, dynamic, proven track record, meticulously". Use plain operator verbs (built, closed, fixed, cut, grew, ran, audited, trained, moved, handled).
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

    // Run Best-of-2 Multi-Model Synthesizer in Parallel & Pick Highest Human-Voice Winner
    const candidates = await Promise.allSettled([
      callGeminiBuilder({ apiKey, model: "gemini-3.6-flash", systemInstruction, userPrompt }),
      callGeminiBuilder({ apiKey, model: "gemini-3.5-flash-lite", systemInstruction, userPrompt }),
    ]);

    const normalizedDrafts = candidates
      .filter((r) => r.status === "fulfilled" && r.value?.parsed)
      .map((r) => {
        const norm = normalizeBuiltResume(
          r.value.parsed,
          matchReport.candidateProfile || {},
          scoreInfo,
          r.value.model
        );
        return {
          model: r.value.model,
          resume: norm,
          qualityScore: scoreHumanDraftQuality(norm),
        };
      })
      .sort((a, b) => b.qualityScore - a.qualityScore);

    if (normalizedDrafts.length === 0) {
      const firstErr = candidates.find((r) => r.status === "rejected")?.reason;
      return res.status(502).json({
        ok: false,
        error: `Resume synthesizer upstream error: ${firstErr?.message || "Synthesis failed."}`,
      });
    }

    const winner = normalizedDrafts[0];
    updateVaultWithResume(auditId, winner.resume, scoreInfo.reclaimedScore).catch(() => {});

    return res.status(200).json({
      ok: true,
      auditId,
      sessionNonce,
      companyName,
      modelWinner: winner.model,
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
