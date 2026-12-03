/* =========================================================
   TalentOS V3.1 — 100-Point Forensic Report & Gap-Closure UI
   - Renders 100-Point Zero-Sum Score Hero & 4 Weighted Pillars
   - Renders Company DNA Archetype & 3-Perspective Rejection Autopsy
   - Renders Verified Strengths & Up-to-50 Negative-Mark Q&A Cards
   - Live Keystroke Score Reclamation (e.g., 64/100 -> 100/100)
     without re-rendering DOM or losing mobile keyboard focus
   - Single Export Toolbar (Copy, .MD, Share) + Step 2 Launch
   ========================================================= */

(function initTalentOSRenderer() {
  "use strict";

  let activeReport = null;
  let activeFilter = "all"; // "all" | "unanswered" | "critical" | "answered"

  /* ---------------------------------------------------------
     1. Security & Formatting Helpers
     --------------------------------------------------------- */
  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatSeverityLabel(sev) {
    const s = String(sev || "major").toLowerCase();
    if (s === "critical") return "Critical Gap";
    if (s === "minor") return "Polish";
    return "Major Gap";
  }

  function getSavedQaMap() {
    if (window.TalentOSAIEngine && typeof window.TalentOSAIEngine.getState === "function") {
      return window.TalentOSAIEngine.getState().qaAnswers || {};
    }
    return {};
  }

  function getCurrentSummary() {
    if (window.TalentOSAIEngine && typeof window.TalentOSAIEngine.getLiveScoreSummary === "function") {
      return window.TalentOSAIEngine.getLiveScoreSummary();
    }
    const init = Number(activeReport?.initialScore) || 0;
    return {
      initialScore: init,
      projectedScore: init,
      totalReclaimed: 0,
      answeredCount: 0,
      totalQuestions: Array.isArray(activeReport?.deductions) ? activeReport.deductions.length : 0,
      remainingGapPoints: Math.max(0, 100 - init),
    };
  }

  /* ---------------------------------------------------------
     2. Live Score & Card State Sync (Zero Focus Loss)
     --------------------------------------------------------- */
  function syncLiveScoreDisplays() {
    const summary = getCurrentSummary();

    const dialNumEl = document.getElementById("reportLiveProjectedNum");
    if (dialNumEl) {
      dialNumEl.innerHTML = `${summary.projectedScore}<span> / 100</span>`;
    }

    const reclaimPillEl = document.getElementById("reportReclaimBadge");
    if (reclaimPillEl) {
      if (summary.totalReclaimed > 0) {
        reclaimPillEl.textContent = `Initial ${summary.initialScore} → +${summary.totalReclaimed} pts reclaimed (${summary.answeredCount}/${summary.totalQuestions} answered)`;
      } else {
        reclaimPillEl.textContent = `Initial ${summary.initialScore}/100 · Answer questions below to reclaim up to +${summary.remainingGapPoints} pts`;
      }
    }

    const qaProgressEl = document.getElementById("qaProgressSummary");
    if (qaProgressEl) {
      qaProgressEl.textContent = `${summary.answeredCount} of ${summary.totalQuestions} answered · +${summary.totalReclaimed} pts reclaimed`;
    }

    const launchHeadlineEl = document.getElementById("reclaimedScoreHeadline");
    if (launchHeadlineEl) {
      launchHeadlineEl.textContent =
        summary.totalReclaimed > 0
          ? `Projected Match: ${summary.projectedScore} / 100 (+${summary.totalReclaimed} pts reclaimed)`
          : `Projected Match: ${summary.projectedScore} / 100 (Answer questions above to boost up to 100/100)`;
    }
  }

  function applyQuestionFilter(filterMode) {
    activeFilter = filterMode;
    const filterBtns = document.querySelectorAll("[data-qa-filter]");
    filterBtns.forEach((btn) => {
      const isMatch = btn.getAttribute("data-qa-filter") === filterMode;
      btn.classList.toggle("active", isMatch);
      btn.classList.toggle("pill-muted", !isMatch);
    });

    const cards = document.querySelectorAll(".qa-card[data-qid]");
    cards.forEach((card) => {
      const isAnswered = card.classList.contains("is-answered");
      const severity = card.getAttribute("data-severity") || "major";
      let visible = true;

      if (filterMode === "unanswered") visible = !isAnswered;
      else if (filterMode === "answered") visible = isAnswered;
      else if (filterMode === "critical") visible = severity === "critical";

      card.classList.toggle("hidden", !visible);
    });
  }

  /* ---------------------------------------------------------
     3. Build Plain-Text / Markdown Report for Copy, .MD & Share
     --------------------------------------------------------- */
  function buildMarkdownReport() {
    if (!activeReport) return "";
    const summary = getCurrentSummary();
    const qaMap = getSavedQaMap();
    const lines = [];

    lines.push(`# TalentOS 100-Point Forensic Compatibility Report`);
    lines.push(`- **Target Company:** ${activeReport.companyName}`);
    lines.push(`- **Target Role:** ${activeReport.targetRoleTitle}`);
    lines.push(`- **Candidate:** ${activeReport.candidateProfile?.fullName || "Candidate"}`);
    lines.push(
      `- **Compatibility Score:** ${summary.initialScore}/100 (Projected with Answers: ${summary.projectedScore}/100)`
    );
    lines.push("");

    if (activeReport.executiveVerdict) {
      lines.push(`## Executive Verdict`);
      lines.push(activeReport.executiveVerdict);
      lines.push("");
    }

    lines.push(`## 4-Pillar Score Breakdown`);
    const p = activeReport.pillars || {};
    for (const key of ["roleExecution", "skillsAndTools", "psychologyAndSeniority", "atsAndScannability"]) {
      if (p[key]) {
        lines.push(`- **${p[key].label}:** ${p[key].score} / ${p[key].max}`);
      }
    }
    lines.push("");

    if (activeReport.companyDna) {
      lines.push(`## Company DNA & Psychological Archetype`);
      lines.push(`- **Archetype:** ${activeReport.companyDna.archetype}`);
      lines.push(`- **Hiring Stage:** ${activeReport.companyDna.hiringStage}`);
      lines.push(`- **Core Business Pain:** ${activeReport.companyDna.coreBusinessPain}`);
      lines.push("");
    }

    if (activeReport.rejectionAutopsy) {
      lines.push(`## 3-Perspective Silent Rejection Autopsy`);
      lines.push(`- **ATS Filter:** ${activeReport.rejectionAutopsy.atsFilter}`);
      lines.push(`- **Hiring Manager:** ${activeReport.rejectionAutopsy.hiringManager}`);
      lines.push(`- **Peer Operator:** ${activeReport.rejectionAutopsy.peerOperator}`);
      lines.push("");
    }

    if (Array.isArray(activeReport.strengths) && activeReport.strengths.length > 0) {
      lines.push(`## Verified Strengths & Evidence`);
      activeReport.strengths.forEach((s) => {
        lines.push(`- **${s.requirement}** (${s.tier}): ${s.evidence}`);
      });
      lines.push("");
    }

    if (Array.isArray(activeReport.deductions) && activeReport.deductions.length > 0) {
      lines.push(`## Negative-Mark Deductions & Gap-Closure Questions`);
      activeReport.deductions.forEach((d, i) => {
        const ans = qaMap[d.id]?.answer ? `\n  - **Candidate Answer:** ${qaMap[d.id].answer}` : "";
        lines.push(
          `${i + 1}. **[-${d.pointsLost} pts · ${d.pillar}] ${d.gapTitle}**\n   - *Why it hurts:* ${d.whyItHurts}\n   - *Diagnostic Question:* ${d.question}${ans}`
        );
      });
    }

    return lines.join("\n");
  }

  /* ---------------------------------------------------------
     4. Wire Export Bar & Step 2 Resume Builder Trigger
     --------------------------------------------------------- */
  function wireReportToolbarOnce() {
    const copyBtn = document.getElementById("copyReportBtn");
    const mdBtn = document.getElementById("downloadReportMdBtn");
    const shareBtn = document.getElementById("shareReportBtn");
    const launchBtn = document.getElementById("launchBuilderBtn");

    if (copyBtn && !copyBtn.dataset.wired) {
      copyBtn.dataset.wired = "1";
      copyBtn.addEventListener("click", async () => {
        const md = buildMarkdownReport();
        if (!md) return;
        try {
          await navigator.clipboard.writeText(md);
          const orig = copyBtn.textContent;
          copyBtn.textContent = "Copied ✓";
          setTimeout(() => {
            copyBtn.textContent = orig;
          }, 1800);
        } catch (_) {}
      });
    }

    if (mdBtn && !mdBtn.dataset.wired) {
      mdBtn.dataset.wired = "1";
      mdBtn.addEventListener("click", () => {
        const md = buildMarkdownReport();
        if (!md) return;
        const summary = getCurrentSummary();
        const safeCompany = (activeReport?.companyName || "Target")
          .replace(/[^a-zA-Z0-9_-]+/g, "_")
          .slice(0, 32);
        const filename = `TalentOS_Audit_${safeCompany}_${summary.projectedScore}of100.md`;

        const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      });
    }

    if (shareBtn && !shareBtn.dataset.wired) {
      shareBtn.dataset.wired = "1";
      shareBtn.addEventListener("click", async () => {
        if (!activeReport) return;
        const summary = getCurrentSummary();
        const shareTitle = `TalentOS Match Report — ${activeReport.companyName} (${summary.projectedScore}/100)`;
        const shareText = `${shareTitle}\nRole: ${activeReport.targetRoleTitle}\n\n${buildMarkdownReport()}`;

        if (navigator.share) {
          try {
            await navigator.share({
              title: shareTitle,
              text: shareText.slice(0, 3500),
            });
            return;
          } catch (err) {
            if (err && err.name === "AbortError") return;
          }
        }

        try {
          await navigator.clipboard.writeText(shareText);
          const orig = shareBtn.textContent;
          shareBtn.textContent = "Copied to Share ✓";
          setTimeout(() => {
            shareBtn.textContent = orig;
          }, 2000);
        } catch (_) {}
      });
    }

    if (launchBtn && !launchBtn.dataset.wired) {
      launchBtn.dataset.wired = "1";
      launchBtn.addEventListener("click", async () => {
        if (!window.TalentOSAIEngine || typeof window.TalentOSAIEngine.buildAlignedResume !== "function") {
          return;
        }
        const spinner = document.getElementById("builderSpinner");
        const label = document.getElementById("builderBtnLabel");
        const origLabel = label ? label.textContent : "Build 100% JD-Aligned Resume →";

        try {
          launchBtn.disabled = true;
          spinner?.classList.remove("hidden");
          if (label) label.textContent = "Weaving Human-Written Resume...";

          await window.TalentOSAIEngine.buildAlignedResume({
            onStatusUpdate: (msg) => {
              if (label) label.textContent = msg;
            },
          });
        } catch (err) {
          const banner = document.getElementById("intakeBanner") || document.getElementById("statusBanner");
          if (banner) {
            banner.textContent = err?.message || "Unable to build tailored resume. Please retry.";
            banner.className = "alert-banner alert-error";
          } else {
            alert(err?.message || "Unable to build tailored resume. Please retry.");
          }
        } finally {
          launchBtn.disabled = false;
          spinner?.classList.add("hidden");
          if (label) label.textContent = origLabel;
        }
      });
    }
  }

  /* ---------------------------------------------------------
     5. Main Forensic Report Renderer
     --------------------------------------------------------- */
  function renderTalentOSReport(report, rawResumeText = "", resumeMeta = null) {
    if (!report || typeof report !== "object") return;
    activeReport = report;
    activeFilter = "all";

    const reportSection = document.getElementById("reportSection");
    const reportContent = document.getElementById("reportContent");
    const buildBanner = document.getElementById("buildResumeBanner");
    const rawTextEl = document.getElementById("rawTextContent");
    const studioSection = document.getElementById("resumeStudioSection");

    if (!reportSection || !reportContent) return;

    // Hide Resume Studio if user re-ran a fresh audit
    studioSection?.classList.add("hidden");

    const savedQa = getSavedQaMap();
    const summary = getCurrentSummary();
    const p = report.pillars || {};
    const dna = report.companyDna || {};
    const autopsy = report.rejectionAutopsy || {};
    const strengths = Array.isArray(report.strengths) ? report.strengths : [];
    const deductions = Array.isArray(report.deductions) ? report.deductions : [];

    const pillarKeys = [
      "roleExecution",
      "skillsAndTools",
      "psychologyAndSeniority",
      "atsAndScannability",
    ];

    const pillarsHtml = pillarKeys
      .map((key) => {
        const item = p[key] || { score: 0, max: 25, label: key };
        const pct = item.max > 0 ? Math.round((item.score / item.max) * 100) : 0;
        return `
          <div class="pillar-item">
            <div class="pillar-top">
              <span>${escapeHtml(item.label)}</span>
              <span>${item.score} / ${item.max}</span>
            </div>
            <div class="pillar-track">
              <div class="pillar-fill" style="width: ${pct}%"></div>
            </div>
          </div>
        `;
      })
      .join("");

    const latentListHtml =
      Array.isArray(dna.latentExpectations) && dna.latentExpectations.length > 0
        ? `<ul style="margin: 8px 0 0; padding-left: 18px; color: var(--text-secondary); font-size: 0.85rem;">
            ${dna.latentExpectations.map((x) => `<li style="margin-bottom:4px;">${escapeHtml(x)}</li>`).join("")}
           </ul>`
        : "";

    const strengthsHtml =
      strengths.length > 0
        ? strengths
            .map(
              (s) => `
              <div class="pillar-item" style="margin-bottom:8px;">
                <div class="pillar-top">
                  <span>${escapeHtml(s.requirement)}</span>
                  <span class="preflight-pill">${escapeHtml(s.tier)}</span>
                </div>
                <div style="font-size:0.84rem; color:var(--text-secondary);">${escapeHtml(s.evidence)}</div>
              </div>
            `
            )
            .join("")
        : `<p style="margin:0; font-size:0.85rem; color:var(--text-muted);">No direct strengths isolated yet—answer the diagnostic questions below to unlock full alignment.</p>`;

    const deductionsHtml = deductions
      .map((d, idx) => {
        const existing = savedQa[d.id] || {};
        const answerVal = existing.answer || "";
        const isAnswered = answerVal.trim().length > 0;
        const reclaimedPts = Number(existing.pointsReclaimed) || 0;
        const badgeText = isAnswered
          ? `+${reclaimedPts} / ${d.pointsLost} pts Reclaimed ✓`
          : `-${d.pointsLost} pts · ${formatSeverityLabel(d.severity)}`;
        const tipText = existing.coachingTip || d.answerHint || "";

        return `
          <article class="qa-card ${isAnswered ? "is-answered" : ""}" data-qid="${escapeHtml(
          d.id
        )}" data-severity="${escapeHtml(d.severity)}">
            <div class="qa-card-top">
              <span id="badge_${escapeHtml(d.id)}" class="deduction-pill">${escapeHtml(badgeText)}</span>
              <span class="qa-category-tag">${escapeHtml(d.pillar)} → ${escapeHtml(
          d.targetSection
        )}</span>
            </div>
            <div class="qa-gap-title">${idx + 1}. ${escapeHtml(d.gapTitle)}</div>
            <div style="font-size:0.8rem; color:var(--text-muted); margin-bottom:6px;">
              <strong>Silent Penalty:</strong> ${escapeHtml(d.whyItHurts)}
            </div>
            <p class="qa-question-text">${escapeHtml(d.question)}</p>
            <textarea
              id="input_${escapeHtml(d.id)}"
              class="qa-answer-input"
              data-qa-input="${escapeHtml(d.id)}"
              placeholder="Write your honest, real-world answer with tools, numbers, or workflow details..."
            >${escapeHtml(answerVal)}</textarea>
            <div id="tip_${escapeHtml(
              d.id
            )}" style="margin-top:6px; font-size:0.77rem; color:var(--text-secondary);">
              ${escapeHtml(tipText)}
            </div>
          </article>
        `;
      })
      .join("");

    reportContent.innerHTML = `
      <!-- 1. 100-Point Score Hero & 4-Pillar Breakdown -->
      <div class="score-hero-card">
        <div class="score-dial-box">
          <div style="font-size:0.72rem; font-weight:800; text-transform:uppercase; letter-spacing:0.05em; color:var(--text-muted); margin-bottom:6px;">
            COMPATIBILITY SCORE
          </div>
          <div id="reportLiveProjectedNum" class="score-big-num">
            ${summary.projectedScore}<span> / 100</span>
          </div>
          <div id="reportReclaimBadge" class="score-reclaim-pill">
            Initial ${summary.initialScore}/100 · Answer questions below to reclaim up to +${summary.remainingGapPoints} pts
          </div>
        </div>

        <div>
          <div class="dna-chip-row">
            <span class="dna-badge">${escapeHtml(report.companyName)}</span>
            <span class="dna-badge">${escapeHtml(report.targetRoleTitle)}</span>
            ${
              report.candidateProfile?.fullName
                ? `<span class="dna-badge">${escapeHtml(report.candidateProfile.fullName)}</span>`
                : ""
            }
          </div>
          <p style="margin:0 0 12px; font-size:0.9rem; color:var(--text); font-weight:500;">
            ${escapeHtml(report.executiveVerdict)}
          </p>
          <div class="pillar-grid">
            ${pillarsHtml}
          </div>
        </div>
      </div>

      <!-- 2. Company DNA & Latent Hiring-Pain Decoder -->
      <section class="card">
        <div class="card-header">
          <div class="step-title">
            <span class="step-badge">DNA</span>
            <h2>Company Psychological Archetype &amp; Latent Signals</h2>
          </div>
          <span class="format-tag">${escapeHtml(dna.archetype || "Operator")}</span>
        </div>
        <p style="margin:0 0 6px; font-size:0.88rem;">
          <strong>Core Business Pain to Solve:</strong> ${escapeHtml(dna.coreBusinessPain || "")}
        </p>
        <p style="margin:0; font-size:0.83rem; color:var(--text-muted);">
          <strong>Hiring Stage:</strong> ${escapeHtml(dna.hiringStage || "")}
        </p>
        ${latentListHtml}
      </section>

      <!-- 3. 3-Perspective Silent Rejection Autopsy -->
      <section class="card">
        <div class="card-header">
          <div class="step-title">
            <span class="step-badge">RISK</span>
            <h2>Silent Rejection Autopsy (Pre-Mortem Simulation)</h2>
          </div>
          <span class="format-tag">3 Screening Lenses</span>
        </div>
        <div class="autopsy-grid">
          <div class="autopsy-card">
            <div class="autopsy-role">01 · ATS &amp; Sourcing Filter</div>
            <p class="autopsy-quote">${escapeHtml(autopsy.atsFilter || "")}</p>
          </div>
          <div class="autopsy-card">
            <div class="autopsy-role">02 · Skeptical Hiring Manager</div>
            <p class="autopsy-quote">${escapeHtml(autopsy.hiringManager || "")}</p>
          </div>
          <div class="autopsy-card">
            <div class="autopsy-role">03 · Senior Peer Operator</div>
            <p class="autopsy-quote">${escapeHtml(autopsy.peerOperator || "")}</p>
          </div>
        </div>
      </section>

      <!-- 4. Verified Strengths -->
      <section class="card">
        <div class="card-header">
          <div class="step-title">
            <span class="step-badge">PROOF</span>
            <h2>Verified Resume Strengths (${strengths.length})</h2>
          </div>
          <span class="format-tag">Evidence-Locked</span>
        </div>
        ${strengthsHtml}
      </section>

      <!-- 5. Interactive Negative-Mark Diagnostic Questions (Up to 50) -->
      <section class="card">
        <div class="card-header qa-section-header">
          <div class="step-title">
            <span class="step-badge">Q&amp;A</span>
            <h2>Negative-Mark Gap Closure (${deductions.length} Questions)</h2>
          </div>
          <span id="qaProgressSummary" class="format-tag">
            ${summary.answeredCount} of ${summary.totalQuestions} answered · +${summary.totalReclaimed} pts reclaimed
          </span>
        </div>

        <p style="margin:0 0 12px; font-size:0.85rem; color:var(--text-secondary);">
          Every point deducted from 100 is mapped below. Answer with real tools, workflows, and numbers from your experience—your score updates live toward <strong>100/100</strong> and feeds directly into your customized resume.
        </p>

        <div class="studio-controls-bar" style="margin-bottom:14px;">
          <button type="button" class="pill-btn active" data-qa-filter="all">All (${deductions.length})</button>
          <button type="button" class="pill-btn pill-muted" data-qa-filter="unanswered">Unanswered</button>
          <button type="button" class="pill-btn pill-muted" data-qa-filter="critical">Critical (-4+ pts)</button>
          <button type="button" class="pill-btn pill-muted" data-qa-filter="answered">Answered</button>
        </div>

        <div style="display:flex; flex-direction:column; gap:12px;">
          ${deductionsHtml}
        </div>
      </section>
    `;

    // Wire filter buttons
    reportContent.querySelectorAll("[data-qa-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        applyQuestionFilter(btn.getAttribute("data-qa-filter") || "all");
      });
    });

    // Wire live keystroke Q&A evaluation without re-rendering DOM
    reportContent.querySelectorAll("textarea[data-qa-input]").forEach((textarea) => {
      textarea.addEventListener("input", () => {
        const qid = textarea.getAttribute("data-qa-input");
        if (!qid || !window.TalentOSAIEngine) return;

        const deduction = deductions.find((item) => item.id === qid);
        const result = window.TalentOSAIEngine.evaluateQaAnswer(qid, textarea.value);
        const qRes = result.questionResult || {};

        const cardEl = reportContent.querySelector(`.qa-card[data-qid="${qid}"]`);
        const badgeEl = document.getElementById(`badge_${qid}`);
        const tipEl = document.getElementById(`tip_${qid}`);

        const hasText = textarea.value.trim().length > 0;
        cardEl?.classList.toggle("is-answered", hasText);

        if (badgeEl && deduction) {
          badgeEl.textContent = hasText
            ? `+${qRes.pointsReclaimed || 0} / ${deduction.pointsLost} pts Reclaimed ✓`
            : `-${deduction.pointsLost} pts · ${formatSeverityLabel(deduction.severity)}`;
        }
        if (tipEl && deduction) {
          tipEl.textContent = hasText ? qRes.coachingTip || deduction.answerHint : deduction.answerHint;
        }

        syncLiveScoreDisplays();
      });
    });

    if (rawTextEl) {
      rawTextEl.textContent = rawResumeText || "";
    }

    buildBanner?.classList.remove("hidden");
    reportSection.classList.remove("hidden");
    wireReportToolbarOnce();
    syncLiveScoreDisplays();

    reportSection.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  window.renderTalentOSReport = renderTalentOSReport;
})();
