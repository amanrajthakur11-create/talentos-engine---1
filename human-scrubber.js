/* =========================================================
   TalentOS V3.0 — Stylometric Anti-AI & Human Authenticity Engine
   1. Mathematical Burstiness & Cadence Variance ($CV = \sigma/\mu$)
   2. Syntactic Skeleton & Trailing "-ing" Cliché Fingerprinting
   3. JD Mirror-Prompting (N-Gram Parroting) Detector
   4. Evidence-Anchor Density (Concrete Facts vs. Vaporware)
   5. Self-Rebuilding 24-Hour Market Trend Lexicon Sync
   ========================================================= */

(function initTalentOSHumanScrubber() {
  "use strict";

  const STORAGE_KEY = "talentos_dynamic_lexicon_v1";
  const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24-hour daily rebuild cycle

  /* ---------------------------------------------------------
     1. Core Operator Verb Replacement Map (AI Cliché -> Human)
     --------------------------------------------------------- */
  const CORE_VERB_REPLACEMENTS = [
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
    [/\benvisioned\b/gi, "planned"],
    [/\bconceptualized\b/gi, "designed"],
    [/\brevolutionized\b/gi, "rebuilt"],
    [/\btransformed\b/gi, "overhauled"],
    [/\bsupercharged\b/gi, "accelerated"],
    [/\bbolstered\b/gi, "strengthened"],
    [/\bfostered\b/gi, "built"],
    [/\bfostering\b/gi, "building"],
    [/\bcultivated\b/gi, "grew"],
    [/\bnavigated\b/gi, "handled"],
    [/\bstreamlined\b/gi, "simplified"],
    [/\boptimized\b/gi, "improved"],
    [/\bfacilitated\b/gi, "ran"],
    [/\bexecuted\b/gi, "delivered"],
    [/\bendeavored to\b/gi, "worked to"],
    [/\btasked with\b/gi, "responsible for"],
    [/\bplayed a pivotal role in\b/gi, "helped lead"],
    [/\bplayed a key role in\b/gi, "contributed directly to"],
    [/\bserved as a liaison between\b/gi, "connected"],
    [/\bacted as a bridge between\b/gi, "connected"],
  ];

  /* ---------------------------------------------------------
     2. Hollow Buzzwords, Nouns & Corporate Filler Phrases
     --------------------------------------------------------- */
  const CORE_BANNED_PHRASES = [
    "results-driven",
    "results oriented",
    "detail-oriented",
    "self-starter",
    "team player",
    "thought leader",
    "change agent",
    "go-getter",
    "hardworking professional",
    "dynamic professional",
    "seasoned professional",
    "motivated individual",
    "proven track record",
    "demonstrated ability",
    "extensive experience in",
    "adept at",
    "well-versed in",
    "passionate about",
    "synergy",
    "synergies",
    "paradigm shift",
    "best-in-class",
    "world-class",
    "cutting-edge",
    "state-of-the-art",
    "next-generation",
    "game-changer",
    "game-changing",
    "value-add",
    "value proposition",
    "low-hanging fruit",
    "move the needle",
    "circle back",
    "deep dive",
    "holistic approach",
    "seamless integration",
    "seamlessly",
    "meticulously",
    "tirelessly",
    "relentlessly",
    "pivotal",
    "paramount",
    "testament to",
    "tapestry of",
    "landscape of",
    "realm of",
    "beacon of",
    "delve into",
    "delving into",
    "underscore",
    "underscoring",
    "in order to",
    "with a focus on",
    "at the end of the day",
    "fast-paced environment",
    "cross-functional synergy",
    "operational excellence",
    "strategic vision",
    "actionable insights",
    "end-to-end ownership",
    "stakeholder buy-in",
  ];

  /* ---------------------------------------------------------
     3. Syntactic AI Crutch Patterns (Grammar-Level Detection)
     --------------------------------------------------------- */
  const SYNTACTIC_TRAPS = [
    {
      id: "trailing_ing_fluff",
      label: "Trailing '-ing' AI result clause",
      regex: /,\s*(?:thereby\s+)?(?:resulting in|driving|ensuring|fostering|enabling|enhancing|maximizing|optimizing|delivering|culminating in)\s+(?:improved|enhanced|seamless|greater|stronger|optimal|significant|sustainable)[^.;]*/gi,
      strip: true,
    },
    {
      id: "passive_opener",
      label: "Passive 'Responsible for' opener",
      regex: /^(?:Responsible for|Accountable for|In charge of|Duties included)\s+/i,
      strip: true,
    },
    {
      id: "tricolon_cliche",
      label: "AI Rule-of-Three abstract list",
      regex: /\b(?:streamlining|enhancing|optimizing|driving|fostering|improving)\s+[a-z\s]+,\s+(?:streamlining|enhancing|optimizing|driving|fostering|improving)\s+[a-z\s]+,\s+and\s+(?:streamlining|enhancing|optimizing|driving|fostering|improving)\s+[a-z\s]+/gi,
      strip: false,
    },
    {
      id: "throat_clearing",
      label: "Robotic introductory filler",
      regex: /^(?:Successfully|Effectively|Proactively|Strategically|Diligently|Consistently)\s+/i,
      strip: true,
    },
  ];

  /* ---------------------------------------------------------
     4. Dynamic State & 24-Hour Daily Trend Lexicon Sync
     --------------------------------------------------------- */
  const runtimeLexicon = {
    version: "core-3.0",
    updatedAt: 0,
    extraPhrases: [],
    extraReplacements: [],
  };

  function loadCachedLexicon() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.extraPhrases)) {
        runtimeLexicon.version = parsed.version || "cached";
        runtimeLexicon.updatedAt = parsed.updatedAt || 0;
        runtimeLexicon.extraPhrases = parsed.extraPhrases;
        runtimeLexicon.extraReplacements = Array.isArray(parsed.extraReplacements)
          ? parsed.extraReplacements
          : [];
      }
    } catch (_) {}
  }

  async function syncDailyTrends(force = false) {
    loadCachedLexicon();
    const isFresh = Date.now() - runtimeLexicon.updatedAt < CACHE_TTL_MS;
    if (!force && isFresh && runtimeLexicon.updatedAt > 0) {
      return runtimeLexicon;
    }

    try {
      const res = await fetch("/api/vault?action=lexicon", {
        method: "GET",
        headers: { Accept: "application/json" },
      });
      if (!res.ok) return runtimeLexicon;

      const data = await res.json().catch(() => null);
      if (data && Array.isArray(data.bannedPhrases)) {
        runtimeLexicon.version = data.version || new Date().toISOString().slice(0, 10);
        runtimeLexicon.updatedAt = Date.now();
        runtimeLexicon.extraPhrases = data.bannedPhrases.filter(Boolean);
        runtimeLexicon.extraReplacements = Array.isArray(data.replacements)
          ? data.replacements
          : [];

        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(runtimeLexicon));
        } catch (_) {}
      }
    } catch (_) {
      // Offline or endpoint not yet deployed — core engine continues seamlessly
    }

    return runtimeLexicon;
  }

  function getActivePhraseList() {
    const merged = new Set([
      ...CORE_BANNED_PHRASES.map((p) => p.toLowerCase()),
      ...runtimeLexicon.extraPhrases.map((p) => String(p).toLowerCase().trim()),
    ]);
    return Array.from(merged).filter(Boolean);
  }

  /* ---------------------------------------------------------
     5. Stylometric Analysis Engine (How AI Writes)
     --------------------------------------------------------- */
  function splitBulletsOrSentences(text) {
    return String(text || "")
      .split(/\r?\n|(?<=[.!?])\s+/)
      .map((s) => s.replace(/^[\s•\-*▪]+/, "").trim())
      .filter((s) => s.length >= 12);
  }

  function computeBurstinessCV(segments) {
    if (!segments || segments.length < 3) return 0.35; // Too short to penalize
    const lengths = segments.map((s) => s.split(/\s+/).filter(Boolean).length);
    const mean = lengths.reduce((a, b) => a + b, 0) / lengths.length;
    if (mean === 0) return 0;
    const variance =
      lengths.reduce((acc, len) => acc + Math.pow(len - mean, 2), 0) / lengths.length;
    const stdDev = Math.sqrt(variance);
    return Number((stdDev / mean).toFixed(3));
  }

  function computeAnchorDensity(text) {
    const words = String(text || "").split(/\s+/).filter(Boolean);
    if (words.length === 0) return 0;

    // Concrete anchors: numbers, currencies, %, capitalized tools/orgs, timeframes
    const numberMatches = text.match(/(?:[$₹€£]?\d+(?:[.,]\d+)?%?(?:\+|k|m|b|lpa|cr)?)/gi) || [];
    const properToolMatches = text.match(/\b[A-Z][a-zA-Z0-9.+#-]{2,}\b/g) || [];
    const anchorCount = numberMatches.length + Math.floor(properToolMatches.length * 0.5);

    return Number(Math.min(1, anchorCount / Math.max(8, words.length / 6)).toFixed(3));
  }

  function computeJdMirrorRate(resumeText, jdText) {
    if (!resumeText || !jdText) return { rate: 0, mirroredPhrases: [] };

    const normalizeWords = (str) =>
      String(str || "")
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, " ")
        .split(/\s+/)
        .filter((w) => w.length > 2);

    const jdWords = normalizeWords(jdText);
    const resWords = normalizeWords(resumeText);
    if (jdWords.length < 10 || resWords.length < 10) {
      return { rate: 0, mirroredPhrases: [] };
    }

    const jdFourGrams = new Set();
    for (let i = 0; i <= jdWords.length - 4; i++) {
      jdFourGrams.add(jdWords.slice(i, i + 4).join(" "));
    }

    const mirrored = new Set();
    let hits = 0;
    const totalWindows = Math.max(1, resWords.length - 3);

    for (let i = 0; i <= resWords.length - 4; i++) {
      const gram = resWords.slice(i, i + 4).join(" ");
      if (jdFourGrams.has(gram)) {
        hits++;
        if (mirrored.size < 6) mirrored.add(gram);
      }
    }

    return {
      rate: Number((hits / totalWindows).toFixed(3)),
      mirroredPhrases: Array.from(mirrored),
    };
  }

  function analyzeText(text, options = {}) {
    const cleanText = String(text || "").trim();
    if (!cleanText) {
      return {
        humanScore: 100,
        verdict: "Empty input",
        flags: [],
        metrics: {
          burstinessCV: 0.35,
          anchorDensity: 0,
          jdMirrorRate: 0,
          buzzwordHits: 0,
          syntacticHits: 0,
        },
      };
    }

    const lower = cleanText.toLowerCase();
    const flags = [];
    let penalty = 0;

    // 1. Lexical Buzzword Check
    const phrases = getActivePhraseList();
    const matchedBuzzwords = [];
    for (const phrase of phrases) {
      if (lower.includes(phrase)) {
        matchedBuzzwords.push(phrase);
      }
    }
    if (matchedBuzzwords.length > 0) {
      const p = Math.min(35, matchedBuzzwords.length * 4);
      penalty += p;
      flags.push({
        type: "buzzword",
        severity: matchedBuzzwords.length >= 3 ? "high" : "medium",
        message: `AI cliché terms detected (${matchedBuzzwords.slice(0, 4).join(", ")})`,
        matches: matchedBuzzwords,
      });
    }

    // 2. Syntactic AI Skeleton Check
    let syntacticHits = 0;
    for (const trap of SYNTACTIC_TRAPS) {
      const found = cleanText.match(trap.regex);
      if (found && found.length > 0) {
        syntacticHits += found.length;
        penalty += Math.min(20, found.length * 5);
        flags.push({
          type: "syntax",
          severity: "medium",
          message: `${trap.label} (${found.length}x)`,
          matches: found.slice(0, 2),
        });
      }
    }

    // 3. Burstiness / Robotic Metronome Cadence Check
    const segments = splitBulletsOrSentences(cleanText);
    const burstinessCV = computeBurstinessCV(segments);
    if (segments.length >= 4 && burstinessCV < 0.22) {
      penalty += 14;
      flags.push({
        type: "cadence",
        severity: "medium",
        message: `Uniform sentence rhythm detected (CV ${burstinessCV} — reads like AI cadence)`,
      });
    }

    // 4. Evidence Anchor Density Check
    const anchorDensity = computeAnchorDensity(cleanText);
    if (segments.length >= 3 && anchorDensity < 0.22) {
      penalty += 12;
      flags.push({
        type: "vaporware",
        severity: "medium",
        message: "Low concrete metric/tool density — needs sharper operational proof",
      });
    }

    // 5. JD Mirror-Prompting Check
    const mirror = computeJdMirrorRate(cleanText, options.jdText || "");
    if (mirror.rate > 0.045) {
      penalty += 15;
      flags.push({
        type: "mirror",
        severity: "high",
        message: `Verbatim JD phrase copying detected ("${mirror.mirroredPhrases[0]}")`,
        matches: mirror.mirroredPhrases,
      });
    }

    const humanScore = Math.max(0, Math.min(100, Math.round(100 - penalty)));
    const verdict =
      humanScore >= 88
        ? "Authentic Human Operator Voice"
        : humanScore >= 70
        ? "Mostly Natural (Minor Polish Recommended)"
        : "High AI Footprint Detected";

    return {
      humanScore,
      verdict,
      flags,
      metrics: {
        burstinessCV,
        anchorDensity,
        jdMirrorRate: mirror.rate,
        buzzwordHits: matchedBuzzwords.length,
        syntacticHits,
      },
    };
  }

  /* ---------------------------------------------------------
     6. Deterministic Humanizer & Buzzword Scrubber
     --------------------------------------------------------- */
  function capitalizeFirst(str) {
    if (!str) return "";
    return str.charAt(0).toUpperCase() + str.slice(1);
  }

  function scrubAndHumanizeText(rawText) {
    let text = String(rawText || "");
    if (!text.trim()) return text;

    // 1. Replace AI verbs with plain operator verbs
    for (const [pattern, replacement] of CORE_VERB_REPLACEMENTS) {
      text = text.replace(pattern, (match) => {
        const isCap = match[0] === match[0].toUpperCase();
        return isCap ? capitalizeFirst(replacement) : replacement;
      });
    }

    // 2. Apply any dynamically synced daily replacements
    for (const pair of runtimeLexicon.extraReplacements) {
      if (pair && pair.find && typeof pair.replace === "string") {
        try {
          const rx = new RegExp(`\\b${pair.find.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "gi");
          text = text.replace(rx, pair.replace);
        } catch (_) {}
      }
    }

    // 3. Strip hollow syntactic AI crutches line by line
    const lines = text.split(/\r?\n/).map((line) => {
      let cleaned = line;
      const bulletPrefixMatch = cleaned.match(/^(\s*[•\-*▪]\s*)/);
      const prefix = bulletPrefixMatch ? bulletPrefixMatch[1] : "";
      let body = prefix ? cleaned.slice(prefix.length) : cleaned;

      for (const trap of SYNTACTIC_TRAPS) {
        if (trap.strip) {
          body = body.replace(trap.regex, "");
        }
      }

      // Remove empty hollow modifiers
      body = body
        .replace(/\b(?:seamlessly|meticulously|tirelessly|relentlessly|proactively|strategically)\s+/gi, "")
        .replace(/\b(?:results-driven|detail-oriented|dynamic|seasoned)\s+(?=(?:professional|leader|specialist|manager|executive))/gi, "")
        .replace(/\s{2,}/g, " ")
        .replace(/\s+([,.;])/g, "$1")
        .trim();

      if (body && /^[a-z]/.test(body)) {
        body = capitalizeFirst(body);
      }

      return prefix + body;
    });

    return lines.join("\n").trim();
  }

  /* ---------------------------------------------------------
     7. Full Structured Resume Scrubber & Source-Lock Audit
     --------------------------------------------------------- */
  function auditAndScrubResume(resumeObj, options = {}) {
    if (!resumeObj || typeof resumeObj !== "object") {
      return { resume: resumeObj, report: analyzeText("") };
    }

    const cloned = JSON.parse(JSON.stringify(resumeObj));
    const collectedText = [];

    if (typeof cloned.summary === "string") {
      cloned.summary = scrubAndHumanizeText(cloned.summary);
      collectedText.push(cloned.summary);
    }

    if (Array.isArray(cloned.sections)) {
      for (const sec of cloned.sections) {
        if (typeof sec.content === "string") {
          sec.content = scrubAndHumanizeText(sec.content);
          collectedText.push(sec.content);
        }
        if (Array.isArray(sec.bullets)) {
          sec.bullets = sec.bullets.map((b) => {
            if (typeof b === "string") {
              const cleanB = scrubAndHumanizeText(b);
              collectedText.push(cleanB);
              return cleanB;
            }
            if (b && typeof b.text === "string") {
              b.text = scrubAndHumanizeText(b.text);
              collectedText.push(b.text);
            }
            return b;
          });
        }
        if (Array.isArray(sec.roles)) {
          for (const role of sec.roles) {
            if (Array.isArray(role.bullets)) {
              role.bullets = role.bullets.map((b) => {
                if (typeof b === "string") {
                  const cleanB = scrubAndHumanizeText(b);
                  collectedText.push(cleanB);
                  return cleanB;
                }
                if (b && typeof b.text === "string") {
                  b.text = scrubAndHumanizeText(b.text);
                  collectedText.push(b.text);
                }
                return b;
              });
            }
          }
        }
      }
    }

    const fullText = collectedText.join("\n");
    const report = analyzeText(fullText, { jdText: options.jdText || "" });

    return {
      resume: cloned,
      report,
      lexiconVersion: runtimeLexicon.version,
    };
  }

  // Hydrate cached trends immediately & schedule non-blocking daily sync
  loadCachedLexicon();
  setTimeout(() => {
    syncDailyTrends(false).catch(() => {});
  }, 1500);

  window.TalentOSHumanScrubber = {
    analyzeText,
    scrubAndHumanizeText,
    auditAndScrubResume,
    syncDailyTrends,
    getLexiconInfo: () => ({
      version: runtimeLexicon.version,
      totalBannedPhrases: getActivePhraseList().length,
      lastSynced: runtimeLexicon.updatedAt,
    }),
  };
})();
