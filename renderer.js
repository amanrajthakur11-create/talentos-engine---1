/* =========================================================
   TalentOS V2.0 — Segment 5: CSP-Safe Executive Briefing Renderer
   Zero inline <style> or style="" attributes (100% CSP compliant).
   Renders epistemic badges, credentials/awards, calibration merger,
   and sticky mobile bottom action dock.
   ========================================================= */

(function initTalentOSRenderer() {
  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function safeFilename(name, ext) {
    const clean =
      String(name || "Candidate")
        .trim()
        .replace(/[^a-zA-Z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "") || "Candidate";
    return `${clean}_TalentOS.${ext}`;
  }

  function triggerDownload(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1200);
  }

  async function copyToClipboard(text) {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return;
    }
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.className = "sr-only";
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    document.execCommand("copy");
    document.body.removeChild(ta);
  }

  function buildCandidateOutreachMessage(report) {
    const firstName = (report?.snapshot?.full_name || "there").trim().split(/\s+/)[0];
    const questions = report?.surgical_gap_questions || [];
    if (!questions.length) {
      return `Hi ${firstName}, your Master Remote Profile is 100% calibrated and ready for global remote job matching.`;
    }
    const numbered = questions.map((q, idx) => `${idx + 1}. ${q}`).join("\n");
    return [
      `Hi ${firstName}, I completed the initial audit of your resume for global remote roles.`,
      `Before I calibrate your target profile and start matching roles, please reply with quick answers to these ${questions.length} details:`,
      "",
      numbered,
    ].join("\n");
  }

  function handleCopyQuestions(triggerEl) {
    const report = window.TalentOSState?.auditReport;
    if (!report) return;
    copyToClipboard(buildCandidateOutreachMessage(report)).then(() => {
      if (!triggerEl) return;
      const original = triggerEl.textContent;
      triggerEl.textContent = "Copied ✓";
      setTimeout(() => {
        triggerEl.textContent = original;
      }, 1800);
    });
  }

  function handleDownloadMd() {
    const state = window.TalentOSState;
    if (!state?.reportMarkdown) return;
    triggerDownload(
      state.reportMarkdown,
      safeFilename(state.auditReport?.snapshot?.full_name, "md"),
      "text/markdown;charset=utf-8"
    );
  }

  function handleDownloadJson() {
    const state = window.TalentOSState;
    if (!state?.reportJson) return;
    triggerDownload(
      state.reportJson,
      safeFilename(state.auditReport?.snapshot?.full_name, "json"),
      "application/json;charset=utf-8"
    );
  }

  function ensureStickyDock() {
    if (document.getElementById("talentosStickyDock")) return;
    const dock = document.createElement("div");
    dock.id = "talentosStickyDock";
    dock.className = "sticky-dock";
    dock.innerHTML = `
      <button type="button" id="dockCopyBtn" class="dock-btn dock-btn-primary">Copy Gap Qs</button>
      <button type="button" id="dockMdBtn" class="dock-btn">.MD</button>
      <button type="button" id="dockJsonBtn" class="dock-btn">.JSON</button>
      <button type="button" id="dockTopBtn" class="dock-btn">↑ Top</button>
    `;
    document.body.appendChild(dock);

    document.getElementById("dockCopyBtn").addEventListener("click", function () {
      handleCopyQuestions(this);
    });
    document.getElementById("dockMdBtn").addEventListener("click", handleDownloadMd);
    document.getElementById("dockJsonBtn").addEventListener("click", handleDownloadJson);
    document.getElementById("dockTopBtn").addEventListener("click", () => {
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  function bindToolbarActions() {
    const copyBtn = document.getElementById("copyQuestionsBtn");
    const mdBtn = document.getElementById("downloadMdBtn");
    const jsonBtn = document.getElementById("downloadJsonBtn");

    if (copyBtn && !copyBtn.dataset.bound) {
      copyBtn.dataset.bound = "true";
      copyBtn.addEventListener("click", function () {
        handleCopyQuestions(this);
      });
    }
    if (mdBtn && !mdBtn.dataset.bound) {
      mdBtn.dataset.bound = "true";
      mdBtn.addEventListener("click", handleDownloadMd);
    }
    if (jsonBtn && !jsonBtn.dataset.bound) {
      jsonBtn.dataset.bound = "true";
      jsonBtn.addEventListener("click", handleDownloadJson);
    }
  }

  window.renderTalentOSReport = function (report) {
    bindToolbarActions();
    ensureStickyDock();

    const container = document.getElementById("reportContent");
    const reportSection = document.getElementById("reportSection");
    const rawDrawer = document.getElementById("rawTextDrawer");
    if (!container || !report) return;

    const s = report.snapshot || {};
    const r = report.remote_audit || {};
    const score = Math.max(1, Math.min(10, Math.round(Number(r.remote_readiness_score) || 5)));

    let tierClass = "tier-mid";
    let tierLabel = "Needs Remote Tuning";
    let fillClass = "fill-mid";
    if (score >= 8) {
      tierClass = "tier-high";
      tierLabel = "Global Remote Ready";
      fillClass = "fill-high";
    } else if (score <= 4) {
      tierClass = "tier-low";
      tierLabel = "High Screening Friction";
      fillClass = "fill-low";
    }

    const contactChips = [s.location, s.email, s.phone, s.linkedin_or_portfolio]
      .filter((v) => v && v.toLowerCase() !== "not provided" && v.toLowerCase() !== "missing")
      .map((v) => `<span class="meta-chip">${escapeHtml(v)}</span>`)
      .join("");

    const roleChips = (s.best_fit_remote_roles || [])
      .map((role) => `<span class="role-chip">${escapeHtml(role)}</span>`)
      .join("");

    const experienceHtml = (report.experience_breakdown || [])
      .map((exp) => {
        const validTags = ["Verified", "Derived", "Inferred", "Missing", "Conflicting"];
        const tag = validTags.includes(exp.tag) ? exp.tag : "Inferred";
        const bullets = (exp.key_outcomes || [])
          .map((b) => `<li>${escapeHtml(b)}</li>`)
          .join("");
        return `
          <div class="exp-item">
            <div class="exp-header">
              <div>
                <div class="exp-role">${escapeHtml(exp.role_title)}</div>
                <div class="exp-company">${escapeHtml(exp.company)} · ${escapeHtml(exp.duration)}</div>
              </div>
              <span class="ep-badge ep-${tag}">${tag}</span>
            </div>
            <ul class="clean-list">${bullets}</ul>
            <div class="audit-note"><strong>Audit:</strong> ${escapeHtml(exp.audit_note)}</div>
          </div>
        `;
      })
      .join("");

    const eduList = report.education_and_credentials || [];
    const langList = report.languages || [];
    const eduHtml = eduList.length
      ? eduList
          .map(
            (ed) => `
          <div class="edu-row">
            <div class="edu-title">${escapeHtml(ed.credential)}</div>
            <div class="edu-sub">${escapeHtml(ed.institution)} · ${escapeHtml(ed.year_or_status)} · ${escapeHtml(ed.score_or_detail)}</div>
          </div>`
          )
          .join("")
      : `<div class="edu-sub">No formal degrees or certifications listed.</div>`;

    const langHtml = langList.length
      ? langList.map((l) => `<span class="skill-tag">${escapeHtml(l)}</span>`).join("")
      : `<span class="skill-tag">Not specified</span>`;

    const fixesHtml = (r.top_3_fixes || [])
      .map((fix) => `<li>${escapeHtml(fix)}</li>`)
      .join("");

    const hardSkillsHtml = (r.hard_skills || [])
      .map((sk) => `<span class="skill-tag">${escapeHtml(sk)}</span>`)
      .join("");

    const toolsHtml = (r.tools_and_platforms || [])
      .map((tl) => `<span class="skill-tag">${escapeHtml(tl)}</span>`)
      .join("");

    const asyncHtml = (r.async_remote_signals || []).length
      ? r.async_remote_signals
          .map((sig) => `<span class="skill-tag">${escapeHtml(sig)}</span>`)
          .join("")
      : `<span class="skill-tag">No explicit async/remote proof detected</span>`;

    const atsRisks = r.ats_formatting_risks || [];
    const atsHtml = atsRisks.length
      ? `<div class="ats-warn-box"><strong>ATS Risks:</strong><ul class="clean-list ats-warn-list">${atsRisks
          .map((w) => `<li>${escapeHtml(w)}</li>`)
          .join("")}</ul></div>`
      : `<div class="ats-ok-box">✓ Clean ATS structure — no table or header traps detected.</div>`;

    const dealbreakers = report.missing_dealbreakers || [];
    const dealbreakersHtml = dealbreakers.length
      ? `<ul class="clean-list">${dealbreakers.map((d) => `<li>${escapeHtml(d)}</li>`).join("")}</ul>`
      : `<div class="ats-ok-box">✓ All remote deal-breakers (timezone, notice, compensation, tools) verified.</div>`;

    const questions = report.surgical_gap_questions || [];
    const questionsHtml = questions.length
      ? `<ol class="clean-list">${questions.map((q) => `<li>${escapeHtml(q)}</li>`).join("")}</ol>`
      : `<div class="ats-ok-box">✓ All profile gaps closed — Master Profile ready for Engine 2 Job-Fit Scoring.</div>`;

    container.innerHTML = `
      <!-- Card 1: Candidate Snapshot -->
      <article class="rep-card">
        <div class="cand-top">
          <div>
            <h3 class="cand-name">${escapeHtml(s.full_name)}</h3>
            <div class="cand-domain">${escapeHtml(s.primary_domain)}</div>
          </div>
          <span class="exp-pill">${escapeHtml(s.total_experience_years)}</span>
        </div>

        <div class="meta-grid">${contactChips}</div>

        <div class="positioning-box">${escapeHtml(s.positioning_summary)}</div>

        <div>
          <div class="skill-group-label">Target Remote Role Positioning</div>
          <div class="role-targets">${roleChips}</div>
        </div>
      </article>

      <!-- Card 2: Remote-Readiness Audit -->
      <article class="rep-card">
        <div class="rep-section-title">
          <span>Remote-Readiness Audit</span>
          <span class="score-tier ${tierClass}">${tierLabel}</span>
        </div>

        <div class="score-row">
          <div class="score-big">${score}<span> / 10</span></div>
        </div>
        <div class="score-track">
          <div class="score-fill ${fillClass} score-w-${score}"></div>
        </div>

        <div class="fixes-box">
          <div class="fixes-title">Top 3 High-Leverage Fixes</div>
          <ol class="clean-list">${fixesHtml}</ol>
        </div>

        ${atsHtml}

        <div>
          <div class="skill-group-label">Core Hard Skills</div>
          <div class="tag-cloud">${hardSkillsHtml}</div>
        </div>

        <div>
          <div class="skill-group-label">Tools &amp; Platforms</div>
          <div class="tag-cloud">${toolsHtml}</div>
        </div>

        <div>
          <div class="skill-group-label">Async &amp; Distributed Signals</div>
          <div class="tag-cloud">${asyncHtml}</div>
        </div>
      </article>

      <!-- Card 3: Verified Experience Breakdown -->
      <article class="rep-card">
        <h3 class="rep-section-title">Epistemic Experience Audit</h3>
        ${experienceHtml}
      </article>

      <!-- Card 4: Education, Certifications & Languages -->
      <article class="rep-card">
        <h3 class="rep-section-title">Education, Certifications &amp; Languages</h3>
        ${eduHtml}
        <div>
          <div class="skill-group-label">Languages</div>
          <div class="tag-cloud">${langHtml}</div>
        </div>
      </article>

      <!-- Card 5: Missing Deal-Breakers -->
      <article class="rep-card">
        <h3 class="rep-section-title">Remote Deal-Breakers Check</h3>
        ${dealbreakersHtml}
      </article>

      <!-- Card 6: Surgical Gap Questions & Interactive Calibration -->
      <article class="rep-card gap-card">
        <h3 class="rep-section-title">Surgical Gap Questions</h3>
                <p class="gap-hint">${
          window.TalentOSState?.isPublicMode
            ? "Prepare clear, quantified answers to these questions before your recruiter screening call to push your score to 9–10/10."
            : "Tap <strong>Copy Gap Qs</strong> to send this checklist, then paste the replies below to lock in a 100% Verified Master Profile."
        }</p>
        ${questionsHtml}

        <div class="calibrate-box">
          <label for="gapRepliesInput" class="calibrate-label">Paste Candidate Replies to Upgrade Profile</label>
          <textarea
            id="gapRepliesInput"
            class="calibrate-textarea"
            placeholder="Example: 1) Used HubSpot & Ceipal CRM, placed 12 candidates... 2) Available full US EST overlap, immediate joiner... 3) Floor: $1,800/month..."
          ></textarea>
          <button type="button" id="calibrateBtn" class="calibrate-btn">
            Merge Replies &amp; Upgrade to Master Profile
          </button>
        </div>
      </article>
    `;

    const calibrateBtn = document.getElementById("calibrateBtn");
    const repliesInput = document.getElementById("gapRepliesInput");
    if (calibrateBtn && repliesInput) {
      calibrateBtn.addEventListener("click", async () => {
        const replies = repliesInput.value.trim();
        const state = window.TalentOSState || {};
        const banner = document.getElementById("statusBanner");

        if (!replies) {
          if (banner) {
            banner.textContent = "Paste the answers to the gap questions above before merging.";
            banner.className = "alert-banner alert-error";
          }
          repliesInput.focus();
          return;
        }

        try {
          calibrateBtn.disabled = true;
          calibrateBtn.textContent = "Merging Verified Facts & Syncing Vault...";

          const calibrated = await window.TalentOSAIEngine.calibrateWithAnswers(
            state.auditReport,
            replies
          );

          state.auditReport = calibrated.report;
          state.reportMarkdown = calibrated.markdown;
          state.reportJson = calibrated.jsonString;

          window.renderTalentOSReport(calibrated.report);

          if (typeof window.persistTalentOSProfile === "function") {
            await window.persistTalentOSProfile(calibrated.report);
          }

          if (banner) {
            banner.textContent = `Master Profile Calibrated & Synced (${calibrated.usedModel}) — New Remote Score: ${calibrated.report.remote_audit.remote_readiness_score}/10.`;
            banner.className = "alert-banner alert-success";
          }
        } catch (err) {
          if (banner) {
            banner.textContent = err.message || "Calibration failed.";
            banner.className = "alert-banner alert-error";
          }
        } finally {
          const btnNow = document.getElementById("calibrateBtn");
          if (btnNow) {
            btnNow.disabled = false;
            btnNow.textContent = "Merge Replies & Upgrade to Master Profile";
          }
        }
      });
    }

    if (rawDrawer) rawDrawer.open = false;
    reportSection.classList.remove("hidden");
    reportSection.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  bindToolbarActions();
})();
