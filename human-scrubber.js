/* =========================================================
   TalentOS V3.1 — Stylometric & Psychometric Forensic Engine
   1. Mathematical Burstiness & Cadence Variance (CV = σ / μ)
   2. Syntactic AI Skeleton & Trailing "-ing" Fingerprinting
   3. JD Mirror-Prompting (4-Gram Parroting) Detector
   4. Psychological Impact & Hidden-Rejection Engine:
      - Agency & Ownership Ratio (Driver vs. Passenger)
      - Psychological Posture Alignment (Builder/Hunter/Operator/Custodian)
      - Conviction vs. Hedging Confidence Index
      - Trust Calibration (Hype vs. Operational Proof)
      - 7-Second Cognitive Load & Opening-Verb Monotony
   5. Self-Rebuilding 24-Hour Market Trend Lexicon Sync
   ========================================================= */

(function initTalentOSHumanScrubber() {
  "use strict";

  const STORAGE_KEY = "talentos_dynamic_lexicon_v2";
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
     4. Psychometric Lexicons (Agency, Hedging, Hype, Postures)
     --------------------------------------------------------- */
  const HIGH_AGENCY_VERBS =
    /\b(?:built|closed|launched|resolved|fixed|cut|reduced|grew|increased|negotiated|audited|trained|migrated|designed|led|owned|shipped|recovered|restructured|scaled|automated|converted|retained|delivered|won|established|created|solved)\b/gi;

  const PASSENGER_PHRASES =
    /\b(?:assisted\s+(?:with|in)|helped\s+(?:with|to|in)?|participated\s+in|worked\s+on|involved\s+in|exposed\s+to|shadowed|observed|supported\s+the\s+team|contributed\s+to|was\s+part\s+of|assigned\s+to)\b/gi;

  const HEDGING_QUALIFIERS =
    /\b(?:various|multiple|etc\.?|familiar\s+with|basic\s+knowledge|some\s+experience|tried\s+to|aimed\s+to|attempted\s+to|fairly|somewhat|kind\s+of|sort\s+of|mostly|around\s+various)\b/gi;

  const UNGROUNDED_HYPE =
    /\b(?:world-class|exceptional|unmatched|unparalleled|extraordinary|phenomenal|massive|exponential|skyrocketed|guru|ninja|rockstar|visionary|perfectionist)\b/gi;

  const POSTURE_SIGNALS = {
    builder: {
      label: "0-to-1 Chaos Builder",
      regex: /\b(?:built|launched|from scratch|0-to-1|zero to one|mvp|prototype|founded|set up|setup|created|new market|first|playbook|initiated)\b/gi,
    },
    hunter: {
      label: "Revenue & Growth Hunter",
      regex: /\b(?:closed|quota|pipeline|outbound|cold|prospecting|arr|mrr|revenue|deal|upsell|win rate|acquisition|b2b|enterprise sales|negotiated)\b/gi,
    },
    operator: {
      label: "Precision Scale Operator",
      regex: /\b(?:sla|sop|kpi|dashboard|automated|migrated|audited|latency|throughput|workflow|process|efficiency|turnaround|compliance|forecasting|crm|ats)\b/gi,
    },
    custodian: {
      label: "Steady Custodian & Support",
      regex: /\b(?:maintained|documented|recorded|scheduled|coordinated|assisted|monitored|updated|filed|tracked|handled inquiries|administrative|routine)\b/gi,
    },
  };

  /* ---------------------------------------------------------
     5. Dynamic State & 24-Hour Daily Trend Lexicon Sync
     --------------------------------------------------------- */
  const runtimeLexicon = {
    version: "core-3.1",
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
      // Offline or endpoint pending — built-in engine continues seamlessly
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
     6. Stylometric & Psychometric Helpers
     --------------------------------------------------------- */
  function splitBulletsOrSentences(text) {
    return String(text || "")
      .split(/\r?\n|(?<=[.!?])\s+/)
      .map((s) => s.replace(/^[\s•\-*▪]+/, "").trim())
      .filter((s) => s.length >= 12);
  }

  function computeBurstinessCV(segments) {
    if (!segments || segments.length < 3) return 0.35;
    const lengths = segments.map((s) => s.split(/\s+/).filter(Boolean).length);
    const mean = lengths.reduce((a, b) => a + b, 0) / lengths.length;
    if (mean === 0) return 0;
    const variance =
      lengths.reduce((acc, len) => acc + Math.pow(len - mean, 2), 0) / lengths.length;
    return Number((Math.sqrt(variance) / mean).toFixed(3));
  }

  function computeAnchorDensity(text) {
    const words = String(text || "").split(/\s+/).filter(Boolean);
    if (words.length === 0) return 0;

    const numberMatches =
      text.match(/(?:[$₹€£]?\d+(?:[.,]\d+)?%?(?:\+|k|m|b|lpa|cr)?)/gi) || [];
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

  function detectPsychologicalPosture(text) {
    const clean = String(text || "");
    if (!clean.trim()) {
      return { key: "operator", label: "Precision Scale Operator", scores: {} };
    }

    const scores = {};
    let topKey = "operator";
    let topCount = -1;

    for (const [key, cfg] of Object.entries(POSTURE_SIGNALS)) {
      const matches = clean.match(cfg.regex) || [];
      scores[key] = matches.length;
      if (matches.length > topCount) {
        topCount = matches.length;
        topKey = key;
      }
    }

    return {
      key: topKey,
      label: POSTURE_SIGNALS[topKey].label,
      scores,
      signalStrength: topCount,
    };
  }

  function analyzePsychologicalImpact(cleanText, segments, jdText = "") {
    const hiddenRejectionTriggers = [];

    // 1. Agency & Ownership Ratio (Driver vs. Passenger)
    const driverHits = cleanText.match(HIGH_AGENCY_VERBS) || [];
    const passengerHits = cleanText.match(PASSENGER_PHRASES) || [];
    const totalAgencySignals = driverHits.length + passengerHits.length;
    const agencyScore =
      totalAgencySignals === 0
        ? 62
        : Math.round((driverHits.length / totalAgencySignals) * 100);

    const agencyLabel =
      agencyScore >= 78
        ? "High-Ownership Driver"
        : agencyScore >= 52
        ? "Mixed Contributor (Needs Stronger Ownership Framing)"
        : "Passenger Framing (High Silent-Rejection Risk)";

    if (passengerHits.length >= 2 && agencyScore < 72) {
      hiddenRejectionTriggers.push({
        id: "passenger_psychology",
        dimension: "Agency & Ownership",
        severity: agencyScore < 50 ? "high" : "medium",
        signal: `Passive phrasing detected (${Array.from(new Set(passengerHits.map((s) => s.toLowerCase()))).slice(0, 3).join(", ")})`,
        recruiterReaction:
          "Subconsciously signals a task-follower who waits for direction rather than owning outcomes.",
        fixStrategy:
          "Isolate the exact component you personally owned or delivered and lead with that concrete action.",
      });
    }

    // 2. Conviction vs. Hedging Confidence Index
    const hedgeHits = cleanText.match(HEDGING_QUALIFIERS) || [];
    const convictionScore = Math.max(20, Math.min(100, 100 - hedgeHits.length * 9));

    if (hedgeHits.length >= 2) {
      hiddenRejectionTriggers.push({
        id: "hedging_psychology",
        dimension: "Conviction & Authority",
        severity: hedgeHits.length >= 4 ? "high" : "medium",
        signal: `Self-minimizing qualifiers (${Array.from(new Set(hedgeHits.map((s) => s.toLowerCase()))).slice(0, 3).join(", ")})`,
        recruiterReaction:
          "Vague words like 'various', 'etc.', or 'familiar with' trigger doubt about real hands-on depth.",
        fixStrategy:
          "Replace 'various/etc.' with the exact 2–3 tools, channels, or customer segments you handled.",
      });
    }

    // 3. Trust Calibration (Hype vs. Grounded Proof)
    const hypeHits = cleanText.match(UNGROUNDED_HYPE) || [];
    const metricHits =
      cleanText.match(/(?:[$₹€£]?\d+(?:[.,]\d+)?%|\b\d+\s*(?:clients|accounts|reps|engineers|days|hours|months|lpa|cr|k|m)\b)/gi) || [];
    const trustCalibrationScore = Math.max(
      25,
      Math.min(100, 88 - hypeHits.length * 14 + Math.min(12, metricHits.length * 2))
    );

    if (hypeHits.length >= 1 && metricHits.length < 2) {
      hiddenRejectionTriggers.push({
        id: "trust_skepticism",
        dimension: "Credibility Calibration",
        severity: "high",
        signal: `High-hype adjectives (${hypeHits.slice(0, 2).join(", ")}) without numeric baselines`,
        recruiterReaction:
          "Triggers immediate interviewer skepticism—claims sound inflated without before/after numbers.",
        fixStrategy:
          "Strip the adjective and state the raw scale (e.g., team size, ticket volume, revenue, or SLA).",
      });
    }

    // 4. 7-Second Cognitive Friction & Opening-Verb Monotony
    const longBullets = segments.filter((s) => s.split(/\s+/).length > 28);
    const openers = segments
      .map((s) => (s.split(/\s+/)[0] || "").toLowerCase().replace(/[^a-z]/g, ""))
      .filter((w) => w.length > 2);
    const openerCounts = {};
    let repeatedOpeners = 0;
    for (const op of openers) {
      openerCounts[op] = (openerCounts[op] || 0) + 1;
      if (openerCounts[op] === 3) repeatedOpeners++;
    }

    const cognitiveFrictionScore = Math.max(
      25,
      Math.min(100, 100 - longBullets.length * 10 - repeatedOpeners * 12)
    );

    if (longBullets.length >= 2) {
      hiddenRejectionTriggers.push({
        id: "cognitive_fatigue",
        dimension: "7-Second Scannability",
        severity: "medium",
        signal: `${longBullets.length} dense wall-of-text bullets exceed 28 words`,
        recruiterReaction:
          "Causes eye fatigue during a 7-second screen; key wins get buried in long clauses.",
        fixStrategy:
          "Split dense paragraphs into crisp 12–20 word operator statements leading with the outcome.",
      });
    }

    if (repeatedOpeners >= 1) {
      hiddenRejectionTriggers.push({
        id: "stagnation_monotony",
        dimension: "Trajectory & Variety",
        severity: "low",
        signal: "Identical opening verbs repeated across multiple bullets",
        recruiterReaction:
          "Creates a 'Groundhog Day' impression of repetitive routine rather than growing scope.",
        fixStrategy:
          "Vary action verbs to highlight distinct dimensions (e.g., building, fixing, scaling, training).",
      });
    }

    // 5. Psychological Posture Alignment (Resume vs. Target JD)
    const resumePosture = detectPsychologicalPosture(cleanText);
    const targetJdPosture = jdText ? detectPsychologicalPosture(jdText) : null;
    let postureAlignment = "aligned";

    if (targetJdPosture && targetJdPosture.signalStrength >= 2) {
      const isMismatch =
        (resumePosture.key === "custodian" &&
          (targetJdPosture.key === "builder" || targetJdPosture.key === "hunter")) ||
        (resumePosture.key === "builder" && targetJdPosture.key === "operator" && resumePosture.scores.operator === 0);

      if (isMismatch) {
        postureAlignment = "mismatch";
        hiddenRejectionTriggers.push({
          id: "posture_mismatch",
          dimension: "Psychological Role Fit",
          severity: "high",
          signal: `Resume reads like a "${resumePosture.label}" while JD seeks a "${targetJdPosture.label}"`,
          recruiterReaction:
            "Hiring manager feels a subconscious temperament mismatch even when technical keywords overlap.",
          fixStrategy: `Reframe your verified experience to highlight ${targetJdPosture.label.toLowerCase()} traits (initiative, ownership, and measurable outcomes).`,
        });
      }
    }

    const psychologicalImpactScore = Math.round(
      agencyScore * 0.35 +
        convictionScore * 0.2 +
        trustCalibrationScore * 0.25 +
        cognitiveFrictionScore * 0.2 -
        (postureAlignment === "mismatch" ? 10 : 0)
    );

    return {
      psychologicalImpactScore: Math.max(0, Math.min(100, psychologicalImpactScore)),
      agencyScore,
      agencyLabel,
      convictionScore,
      trustCalibrationScore,
      cognitiveFrictionScore,
      resumePosture,
      targetJdPosture,
      postureAlignment,
      hiddenRejectionTriggers,
    };
  }

  /* ---------------------------------------------------------
     7. Unified Stylometric + Psychometric Text Analyzer
     --------------------------------------------------------- */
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
        psychology: analyzePsychologicalImpact("", [], ""),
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
      penalty += Math.min(35, matchedBuzzwords.length * 4);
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

    // 6. Deep Psychological Impact & Hidden Rejection Triggers
    const psychology = analyzePsychologicalImpact(
      cleanText,
      segments,
      options.jdText || ""
    );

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
      psychology,
    };
  }

  /* ---------------------------------------------------------
     8. Deterministic Humanizer & Buzzword Scrubber
        (Preserves Truth: Never Inflates "Assisted" to "Owned")
     --------------------------------------------------------- */
  function capitalizeFirst(str) {
    if (!str) return "";
    return str.charAt(0).toUpperCase() + str.slice(1);
  }

  function scrubAndHumanizeText(rawText) {
    let text = String(rawText || "");
    if (!text.trim()) return text;

    for (const [pattern, replacement] of CORE_VERB_REPLACEMENTS) {
      text = text.replace(pattern, (match) => {
        const isCap = match[0] === match[0].toUpperCase();
        return isCap ? capitalizeFirst(replacement) : replacement;
      });
    }

    for (const pair of runtimeLexicon.extraReplacements) {
      if (pair && pair.find && typeof pair.replace === "string") {
        try {
          const rx = new RegExp(
            `\\b${pair.find.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`,
            "gi"
          );
          text = text.replace(rx, pair.replace);
        } catch (_) {}
      }
    }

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

      body = body
        .replace(
          /\b(?:seamlessly|meticulously|tirelessly|relentlessly|proactively|strategically)\s+/gi,
          ""
        )
        .replace(
          /\b(?:results-driven|detail-oriented|dynamic|seasoned)\s+(?=(?:professional|leader|specialist|manager|executive))/gi,
          ""
        )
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
     9. Full Structured Resume Scrubber & Psychometric Audit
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
