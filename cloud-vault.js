/* =========================================================
   TalentOS V3.1 — Admin Cloud Vault & Pattern Radar UI
   - Renders Cross-Candidate Pattern Intelligence metrics
   - Lists incoming candidate JD matches & score lifts
   - One-click Report Inspection, Resume Studio Launch,
     and direct .DOCX / .PDF download of tailored resumes
   ========================================================= */

(function initTalentOSCloudVault() {
  "use strict";

  let cachedRecords = [];

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatDateShort(isoStr) {
    if (!isoStr) return "";
    try {
      const d = new Date(isoStr);
      return d.toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch (_) {
      return "";
    }
  }

  function renderVaultCard(records, intelligence, configured = true) {
    const mount = document.getElementById("vaultMountPoint");
    if (!mount) return;

    const intel = intelligence || {
      totalAudits: 0,
      avgInitialScore: 0,
      avgReclaimedScore: 0,
      avgLift: 0,
      resumesBuiltCount: 0,
      topRecurringGaps: [],
    };

    const topGapsHtml =
      Array.isArray(intel.topRecurringGaps) && intel.topRecurringGaps.length > 0
        ? intel.topRecurringGaps
            .map(
              (g) =>
                `<span class="preflight-pill">${escapeHtml(g.label)} (${g.count})</span>`
            )
            .join("")
        : `<span class="format-tag">Pattern radar warms up as candidates run audits</span>`;

    const entriesHtml = !configured
      ? `<p style="margin:0; font-size:0.85rem; color:var(--text-muted);">Cloud Vault storage is ready—connect <code>SUPABASE_URL</code> and <code>SUPABASE_SERVICE_ROLE_KEY</code> in Vercel to persist every public audit automatically.</p>`
      : records.length === 0
      ? `<p style="margin:0; font-size:0.85rem; color:var(--text-muted);">No candidate audits recorded yet. Share your public link to capture incoming JD matches.</p>`
      : records
          .map((row) => {
            const initScore = Number(row.initial_score) || 0;
            const recScore = Number(row.reclaimed_score) || initScore;
            const hasBuiltResume = Boolean(row.built_resume_json);

            return `
              <div class="vault-entry" data-vault-id="${escapeHtml(row.audit_id)}">
                <div class="vault-entry-top">
                  <div>
                    <strong style="font-size:0.92rem;">${escapeHtml(
                      row.candidate_name || "Candidate"
                    )}</strong>
                    <span style="color:var(--text-muted); font-size:0.82rem;"> → ${escapeHtml(
                      row.company_name || "Company"
                    )} (${escapeHtml(row.target_role || "Role")})</span>
                  </div>
                  <div style="display:flex; align-items:center; gap:6px;">
                    <span class="score-reclaim-pill" style="margin:0;">${initScore} → ${recScore}/100</span>
                    <span class="format-tag">${escapeHtml(formatDateShort(row.created_at))}</span>
                  </div>
                </div>
                <div style="font-size:0.78rem; color:var(--text-muted); margin-bottom:8px;">
                  ${[row.candidate_email, row.candidate_phone].filter(Boolean).map(escapeHtml).join(" · ") || "Contact extracted inside report"}
                </div>
                <div style="display:flex; flex-wrap:wrap; gap:6px;">
                  <button type="button" class="seg-mini-btn" data-vact="open_report" data-vid="${escapeHtml(
                    row.audit_id
                  )}">Inspect 100-Pt Report</button>
                  ${
                    hasBuiltResume
                      ? `<button type="button" class="seg-mini-btn" data-vact="open_studio" data-vid="${escapeHtml(
                          row.audit_id
                        )}">Open Tailored Resume</button>
                         <button type="button" class="seg-mini-btn" data-vact="dl_docx" data-vid="${escapeHtml(
                           row.audit_id
                         )}">.DOCX</button>
                         <button type="button" class="seg-mini-btn" data-vact="dl_pdf" data-vid="${escapeHtml(
                           row.audit_id
                         )}">.PDF</button>`
                      : `<span class="format-tag">Step 1 Audit Only</span>`
                  }
                </div>
              </div>
            `;
          })
          .join("");

    mount.innerHTML = `
      <section class="card vault-card" aria-labelledby="vaultHeading">
        <div class="card-header">
          <div class="step-title">
            <span class="step-badge">VAULT</span>
            <h2 id="vaultHeading">Candidate Intelligence Vault (${intel.totalAudits})</h2>
          </div>
          <button type="button" id="refreshVaultBtn" class="seg-mini-btn">Refresh</button>
        </div>

        <div class="pillar-grid" style="margin-bottom:12px;">
          <div class="pillar-item">
            <div class="pillar-top">
              <span>Avg Score Lift</span>
              <span>${intel.avgInitialScore} → ${intel.avgReclaimedScore}/100 (+${intel.avgLift})</span>
            </div>
            <div style="font-size:0.76rem; color:var(--text-muted);">${intel.resumesBuiltCount} tailored resumes synthesized</div>
          </div>
          <div class="pillar-item">
            <div class="pillar-top">
              <span>Recurring Market Gaps</span>
            </div>
            <div style="display:flex; flex-wrap:wrap; gap:5px;">${topGapsHtml}</div>
          </div>
        </div>

        <div>${entriesHtml}</div>
      </section>
    `;

    document.getElementById("refreshVaultBtn")?.addEventListener("click", () => {
      loadTalentOSVault();
    });

    mount.querySelectorAll("[data-vact]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const action = btn.getAttribute("data-vact");
        const vid = btn.getAttribute("data-vid");
        const row = cachedRecords.find((r) => r.audit_id === vid);
        if (!row) return;

        if (action === "open_report" && row.report_json && typeof window.renderTalentOSReport === "function") {
          if (window.TalentOSAIEngine) {
            const st = window.TalentOSAIEngine.getState();
            st.auditId = row.audit_id;
            st.companyName = row.company_name;
            st.jdText = row.jd_text || "";
            st.resumeText = row.raw_resume_text || "";
            st.matchReport = row.report_json;
          }
          window.renderTalentOSReport(row.report_json, row.raw_resume_text || "");
        }

        if (action === "open_studio" && row.built_resume_json && typeof window.renderTalentOSStudio === "function") {
          window.renderTalentOSStudio(row.built_resume_json, {
            companyName: row.company_name,
          });
        }

        if ((action === "dl_docx" || action === "dl_pdf") && row.built_resume_json && window.TalentOSExporters) {
          const safeName = (row.candidate_name || "Candidate").replace(/[^a-zA-Z0-9_-]+/g, "_");
          const safeCo = (row.company_name || "Role").replace(/[^a-zA-Z0-9_-]+/g, "_");
          if (action === "dl_docx") {
            const blob = window.TalentOSExporters.generateDocxBlob(row.built_resume_json);
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `${safeName}_${safeCo}_Resume.docx`;
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 1200);
          } else {
            const blob = window.TalentOSExporters.generatePdfBlob(row.built_resume_json);
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `${safeName}_${safeCo}_Resume.pdf`;
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 1200);
          }
        }
      });
    });
  }

  async function loadTalentOSVault() {
    const mount = document.getElementById("vaultMountPoint");
    if (!mount) return;

    try {
      const res = await fetch("/api/vault", {
        method: "GET",
        credentials: "same-origin",
        headers: { Accept: "application/json" },
      });
      if (!res.ok) return;
      const data = await res.json().catch(() => null);
      if (data && data.ok) {
        cachedRecords = Array.isArray(data.records) ? data.records : [];
        renderVaultCard(cachedRecords, data.intelligence, data.configured !== false);
      }
    } catch (_) {}
  }

  window.loadTalentOSVault = loadTalentOSVault;
})();
