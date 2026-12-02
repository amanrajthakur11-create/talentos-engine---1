/* =========================================================
   TalentOS — Segment 4: Executive Briefing & Export Layer
   Renders structured audit cards, epistemic badges, score
   gauges, one-tap candidate gap questions, and file exports.
   ========================================================= */

(function initTalentOSRenderer() {
  /* ---------------------------------------------------------
     1. Scoped Component Styles for Report Cards & Badges
     --------------------------------------------------------- */
  function injectRendererStyles() {
    if (document.getElementById("talentos-renderer-styles")) return;
    const style = document.createElement("style");
    style.id = "talentos-renderer-styles";
    style.textContent = `
      .report-body {
        display: flex;
        flex-direction: column;
        gap: 14px;
      }

      .rep-card {
        background: #ffffff;
        border: 1px solid #e2e8f0;
        border-radius: 14px;
        padding: 16px;
        box-shadow: 0 1px 3px rgba(15, 23, 42, 0.04);
        display: flex;
        flex-direction: column;
        gap: 12px;
      }

      .rep-section-title {
        margin: 0;
        font-size: 0.95rem;
        font-weight: 700;
        color: #0f172a;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }

      /* Candidate Hero Snapshot */
      .cand-top {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 10px;
        flex-wrap: wrap;
      }

      .cand-name {
        margin: 0;
        font-size: 1.2rem;
        font-weight: 750;
        color: #0f172a;
        letter-spacing: -0.01em;
      }

      .cand-domain {
        font-size: 0.84rem;
        color: #475569;
        margin-top: 2px;
      }

      .exp-pill {
        background: #0f172a;
        color: #ffffff;
        font-size: 0.76rem;
        font-weight: 600;
        padding: 4px 10px;
        border-radius: 999px;
        white-space: nowrap;
      }

      .meta-grid {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }

      .meta-chip {
        font-size: 0.78rem;
        color: #334155;
        background: #f8fafc;
        border: 1px solid #e2e8f0;
        padding: 4px 9px;
        border-radius: 7px;
        word-break: break-word;
      }

      .positioning-box {
        background: #f8fafc;
        border-left: 3px solid #2563eb;
        padding: 10px 12px;
        border-radius: 0 8px 8px 0;
        font-size: 0.88rem;
        color: #1e293b;
        line-height: 1.5;
      }

      .role-targets {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px;
      }

      .role-chip {
        background: #eff6ff;
        color: #1d4ed8;
        border: 1px solid #bfdbfe;
        font-size: 0.78rem;
        font-weight: 600;
        padding: 4px 10px;
        border-radius: 999px;
      }

      /* Remote Readiness Gauge */
      .score-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
      }

      .score-big {
        font-size: 1.5rem;
        font-weight: 800;
        font-variant-numeric: tabular-nums;
        line-height: 1;
      }

      .score-big span {
        font-size: 0.9rem;
        font-weight: 600;
        color: #64748b;
      }

      .score-tier {
        font-size: 0.75rem;
        font-weight: 700;
        padding: 4px 10px;
        border-radius: 999px;
      }

      .tier-high { background: #ecfdf5; color: #065f46; border: 1px solid #a7f3d0; }
      .tier-mid  { background: #fffbeb; color: #92400e; border: 1px solid #fde68a; }
      .tier-low  { background: #fef2f2; color: #991b1b; border: 1px solid #fecaca; }

      .score-track {
        width: 100%;
        height: 8px;
        background: #f1f5f9;
        border-radius: 999px;
        overflow: hidden;
      }

      .score-fill {
        height: 100%;
        border-radius: 999px;
        transition: width 0.4s ease;
      }

      .fixes-box {
        background: #fffbeb;
        border: 1px solid #fde68a;
        border-radius: 10px;
        padding: 12px;
      }

      .fixes-title {
        font-size: 0.8rem;
        font-weight: 700;
        color: #92400e;
        text-transform: uppercase;
        letter-spacing: 0.03em;
        margin-bottom: 6px;
      }

      .clean-list {
        margin: 0;
        padding-left: 18px;
        display: flex;
        flex-direction: column;
        gap: 6px;
        font-size: 0.86rem;
        color: #1e293b;
      }

      .skill-group-label {
        font-size: 0.76rem;
        font-weight: 700;
        color: #64748b;
        text-transform: uppercase;
        letter-spacing: 0.03em;
        margin-bottom: 5px;
      }

      .tag-cloud {
        display: flex;
        flex-wrap: wrap;
        gap: 5px;
      }

      .skill-tag {
        font-size: 0.77rem;
        background: #f1f5f9;
        color: #334155;
        padding: 3px 8px;
        border-radius: 6px;
      }

      .ats-warn-box {
        background: #fef2f2;
        border: 1px solid #fecaca;
        border-radius: 9px;
        padding: 10px 12px;
        font-size: 0.82rem;
        color: #991b1b;
      }

      .ats-ok-box {
        background: #ecfdf5;
        border: 1px solid #a7f3d0;
        border-radius: 9px;
        padding: 9px 12px;
        font-size: 0.82rem;
        color: #065f46;
        font-weight: 500;
      }

      /* Epistemic Experience Cards */
      .exp-item {
        border: 1px solid #e2e8f0;
        border-radius: 11px;
        padding: 13px;
        background: #fcfcfd;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }

      .exp-header {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 8px;
      }

      .exp-role {
        font-weight: 700;
        font-size: 0.92rem;
        color: #0f172a;
      }

      .exp-company {
        font-size: 0.81rem;
        color: #475569;
      }

      .ep-badge {
        font-size: 0.7rem;
        font-weight: 700;
        padding: 3px 8px;
        border-radius: 6px;
        text-transform: uppercase;
        letter-spacing: 0.03em;
        white-space: nowrap;
        flex-shrink: 0;
      }

      .ep-Verified    { background: #ecfdf5; color: #065f46; border: 1px solid #a7f3d0; }
      .ep-Derived     { background: #eff6ff; color: #1d4ed8; border: 1px solid #bfdbfe; }
      .ep-Inferred    { background: #eef2ff; color: #4338ca; border: 1px solid #c7d2fe; }
      .ep-Missing     { background: #fffbeb; color: #92400e; border: 1px solid #fde68a; }
      .ep-Conflicting { background: #fef2f2; color: #991b1b; border: 1px solid #fecaca; }

      .audit-note {
        font-size: 0.8rem;
        color: #475569;
        background: #f1f5f9;
        padding: 7px 10px;
        border-radius: 7px;
      }

      /* Gap Questions Card */
      .gap-card {
        border-color: #bfdbfe;
        background: #f8faff;
      }

      .gap-hint {
        font-size: 0.8rem;
        color: #475569;
        margin: -4px 0 0;
      }
    `;
    document.head.appendChild(style);
  }

  /* ---------------------------------------------------------
     2. Security & Export Helpers
     --------------------------------------------------------- */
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
    ta.style.position = "fixed";
    ta.style.left = "-9999px";
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    document.execCommand("copy");
    document.body.removeChild(ta);
  }

  function buildCandidateOutreachMessage(report) {
    const firstName = (report?.snapshot?.full_name || "there").trim().split(/\s+/)[0];
    const questions = report?.surgical_gap_questions || [];
    const numbered = questions.map((q, idx) => `${idx + 1}. ${q}`).join("\n");
    return [
      `Hi ${firstName}, I completed the initial audit of your resume for global remote roles.`,
      `Before I calibrate your target profile and start matching roles, please reply with quick answers to these ${questions.length} details:`,
      "",
      numbered,
    ].join("\n");
  }

  /* ---------------------------------------------------------
     3. Wire Toolbar Actions (Copy Gap Qs, .MD, .JSON)
     --------------------------------------------------------- */
  function bindToolbarActions() {
    const copyBtn = document.getElementById("copyQuestionsBtn");
    const mdBtn = document.getElementById("downloadMdBtn");
    const jsonBtn = document.getElementById("downloadJsonBtn");

    if (copyBtn && !copyBtn.dataset.bound) {
      copyBtn.dataset.bound = "true";
      copyBtn.addEventListener("click", async () => {
        const report = window.TalentOSState?.auditReport;
        if (!report) return;
        const message = buildCandidateOutreachMessage(report);
        await copyToClipboard(message);
        const original = copyBtn.textContent;
        copyBtn.textContent = "Copied ✓";
        setTimeout(() => {
          copyBtn.textContent = original;
        }, 1800);
      });
    }

    if (mdBtn && !mdBtn.dataset.bound) {
      mdBtn.dataset.bound = "true";
      mdBtn.addEventListener("click", () => {
        const state = window.TalentOSState;
        if (!state?.reportMarkdown) return;
        const fname = safeFilename(state.auditReport?.snapshot?.full_name, "md");
        triggerDownload(state.reportMarkdown, fname, "text/markdown;charset=utf-8");
      });
    }

    if (jsonBtn && !jsonBtn.dataset.bound) {
      jsonBtn.dataset.bound = "true";
      jsonBtn.addEventListener("click", () => {
        const state = window.TalentOSState;
        if (!state?.reportJson) return;
        const fname = safeFilename(state.auditReport?.snapshot?.full_name, "json");
        triggerDownload(state.reportJson, fname, "application/json;charset=utf-8");
      });
    }
  }

  /* ---------------------------------------------------------
     4. Visual Briefing Renderer
     --------------------------------------------------------- */
  window.renderTalentOSReport = function (report) {
    injectRendererStyles();
    bindToolbarActions();

    const container = document.getElementById("reportContent");
    const reportSection = document.getElementById("reportSection");
    const rawDrawer = document.getElementById("rawTextDrawer");
    if (!container || !report) return;

    const s = report.snapshot || {};
    const r = report.remote_audit || {};
    const score = Math.max(1, Math.min(10, Number(r.remote_readiness_score) || 5));
    const scorePct = score * 10;

    let tierClass = "tier-mid";
    let tierLabel = "Needs Remote Tuning";
    let barColor = "#f59e0b";
    if (score >= 8) {
      tierClass = "tier-high";
      tierLabel = "Global Remote Ready";
      barColor = "#10b981";
    } else if (score <= 4) {
      tierClass = "tier-low";
      tierLabel = "High Screening Friction";
      barColor = "#ef4444";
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
        const tag = exp.tag || "Inferred";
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
              <span class="ep-badge ep-${escapeHtml(tag)}">${escapeHtml(tag)}</span>
            </div>
            <ul class="clean-list">${bullets}</ul>
            <div class="audit-note"><strong>Audit:</strong> ${escapeHtml(exp.audit_note)}</div>
          </div>
        `;
      })
      .join("");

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
      ? `<div class="ats-warn-box"><strong>ATS Risks:</strong><ul class="clean-list" style="margin-top:4px;color:#991b1b;">${atsRisks
          .map((w) => `<li>${escapeHtml(w)}</li>`)
          .join("")}</ul></div>`
      : `<div class="ats-ok-box">✓ Clean ATS structure — no table or header traps detected.</div>`;

    const dealbreakersHtml = (report.missing_dealbreakers || [])
      .map((d) => `<li>${escapeHtml(d)}</li>`)
      .join("");

    const questionsHtml = (report.surgical_gap_questions || [])
      .map((q) => `<li>${escapeHtml(q)}</li>`)
      .join("");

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
          <div class="score-fill" style="width:${scorePct}%;background:${barColor};"></div>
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
          <div class="skill-group-label">Tools & Platforms</div>
          <div class="tag-cloud">${toolsHtml}</div>
        </div>

        <div>
          <div class="skill-group-label">Async & Distributed Signals</div>
          <div class="tag-cloud">${asyncHtml}</div>
        </div>
      </article>

      <!-- Card 3: Verified Experience Breakdown -->
      <article class="rep-card">
        <h3 class="rep-section-title">Epistemic Experience Audit</h3>
        ${experienceHtml}
      </article>

      <!-- Card 4: Missing Deal-Breakers -->
      <article class="rep-card">
        <h3 class="rep-section-title">Missing Remote Deal-Breakers</h3>
        <ul class="clean-list">${dealbreakersHtml}</ul>
      </article>

      <!-- Card 5: Surgical Gap Questions -->
      <article class="rep-card gap-card">
        <h3 class="rep-section-title">Surgical Gap Questions</h3>
        <p class="gap-hint">Tap <strong>Copy Gap Qs</strong> above to send this checklist directly to the candidate.</p>
        <ol class="clean-list">${questionsHtml}</ol>
      </article>
    `;

    if (rawDrawer) rawDrawer.open = false;
    reportSection.classList.remove("hidden");
    reportSection.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  bindToolbarActions();
})();
