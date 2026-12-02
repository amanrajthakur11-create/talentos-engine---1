/* =========================================================
   TalentOS — Segment 5: Orchestration, Candidate Vault & Hardening
   Injects live reference date, persists audited candidate
   profiles locally, and hardens mobile UX interactions.
   ========================================================= */

(function initTalentOSAppOrchestrator() {
  const HISTORY_KEY = "talentos_candidate_vault_v1";
  const MAX_HISTORY_ITEMS = 15;

  /* ---------------------------------------------------------
     1. Scoped Styles for Candidate Vault Drawer
     --------------------------------------------------------- */
  function injectVaultStyles() {
    if (document.getElementById("talentos-vault-styles")) return;
    const style = document.createElement("style");
    style.id = "talentos-vault-styles";
    style.textContent = `
      .vault-drawer {
        background: #ffffff;
        border: 1px solid #e2e8f0;
        border-radius: 14px;
        padding: 14px 16px;
        box-shadow: 0 1px 3px rgba(15, 23, 42, 0.04);
      }

      .vault-summary {
        list-style: none;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: space-between;
        font-weight: 650;
        font-size: 0.94rem;
        color: #0f172a;
        min-height: 28px;
      }

      .vault-summary::-webkit-details-marker {
        display: none;
      }

      .vault-count {
        font-size: 0.74rem;
        font-weight: 700;
        padding: 2px 9px;
        border-radius: 999px;
        background: #eff6ff;
        color: #1d4ed8;
        border: 1px solid #bfdbfe;
      }

      .vault-list {
        margin-top: 12px;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }

      .vault-item {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 10px 12px;
        border-radius: 10px;
        background: #f8fafc;
        border: 1px solid #e2e8f0;
      }

      .vault-load-btn {
        flex: 1;
        min-width: 0;
        min-height: 40px;
        background: transparent;
        border: none;
        padding: 0;
        text-align: left;
        cursor: pointer;
        display: flex;
        flex-direction: column;
        gap: 2px;
      }

      .vault-cand-name {
        font-weight: 700;
        font-size: 0.88rem;
        color: #0f172a;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      .vault-cand-meta {
        font-size: 0.76rem;
        color: #64748b;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      .vault-del-btn {
        width: 38px;
        height: 38px;
        flex-shrink: 0;
        border-radius: 8px;
        border: 1px solid #e2e8f0;
        background: #ffffff;
        color: #64748b;
        font-size: 0.85rem;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }

      .vault-del-btn:hover {
        color: #dc2626;
        border-color: #fecaca;
        background: #fef2f2;
      }
    `;
    document.head.appendChild(style);
  }

  /* ---------------------------------------------------------
     2. Local Storage Vault Helpers
     --------------------------------------------------------- */
  function readVault() {
    try {
      const raw = localStorage.getItem(HISTORY_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function writeVault(items) {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, MAX_HISTORY_ITEMS)));
    } catch {
      // Ignore quota errors on restricted mobile modes
    }
  }

  function saveCandidateToVault(report) {
    if (!report?.snapshot?.full_name) return;
    const state = window.TalentOSState || {};
    const items = readVault();

    const entry = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: report.snapshot.full_name.trim(),
      domain: report.snapshot.primary_domain || "General",
      score: report.remote_audit?.remote_readiness_score ?? "-",
      savedAt: new Date().toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }),
      report,
      markdown:
        state.reportMarkdown ||
        (window.TalentOSAIEngine ? window.TalentOSAIEngine.formatAsMarkdown(report) : ""),
      jsonString: state.reportJson || JSON.stringify(report, null, 2),
      cleanedText: state.extractedText || "",
    };

    // Deduplicate by candidate name so re-audits update the existing record cleanly
    const filtered = items.filter(
      (item) => item.name.toLowerCase() !== entry.name.toLowerCase()
    );
    filtered.unshift(entry);
    writeVault(filtered);
    renderVaultUI();
  }

  function loadCandidateFromVault(id) {
    const entry = readVault().find((item) => item.id === id);
    if (!entry) return;

    window.TalentOSState = window.TalentOSState || {};
    window.TalentOSState.auditReport = entry.report;
    window.TalentOSState.reportMarkdown = entry.markdown;
    window.TalentOSState.reportJson = entry.jsonString;
    window.TalentOSState.extractedText = entry.cleanedText;

    const rawTextContent = document.getElementById("rawTextContent");
    if (rawTextContent) {
      rawTextContent.textContent = entry.cleanedText || "Loaded from saved vault.";
    }

    const banner = document.getElementById("statusBanner");
    if (banner) {
      banner.textContent = `Loaded saved briefing for ${entry.name} (audited ${entry.savedAt}).`;
      banner.className = "alert-banner alert-info";
    }

    if (typeof window.renderTalentOSReport === "function") {
      window.renderTalentOSReport(entry.report);
    }
  }

  function deleteCandidateFromVault(id) {
    const updated = readVault().filter((item) => item.id !== id);
    writeVault(updated);
    renderVaultUI();
  }

  function renderVaultUI() {
    injectVaultStyles();
    const main = document.querySelector(".main-container");
    const reportSection = document.getElementById("reportSection");
    if (!main) return;

    let drawer = document.getElementById("candidateVaultDrawer");
    const items = readVault();

    if (!items.length) {
      if (drawer) drawer.remove();
      return;
    }

    if (!drawer) {
      drawer = document.createElement("details");
      drawer.id = "candidateVaultDrawer";
      drawer.className = "vault-drawer";
      if (reportSection) {
        main.insertBefore(drawer, reportSection);
      } else {
        main.appendChild(drawer);
      }
    }

    drawer.innerHTML = "";

    const summary = document.createElement("summary");
    summary.className = "vault-summary";
    summary.innerHTML = `
      <span>Saved Candidate Vault</span>
      <span class="vault-count">${items.length} ${items.length === 1 ? "Profile" : "Profiles"}</span>
    `;
    drawer.appendChild(summary);

    const list = document.createElement("div");
    list.className = "vault-list";

    for (const item of items) {
      const row = document.createElement("div");
      row.className = "vault-item";

      const loadBtn = document.createElement("button");
      loadBtn.type = "button";
      loadBtn.className = "vault-load-btn";

      const titleEl = document.createElement("span");
      titleEl.className = "vault-cand-name";
      titleEl.textContent = item.name;

      const metaEl = document.createElement("span");
      metaEl.className = "vault-cand-meta";
      metaEl.textContent = `Score ${item.score}/10 · ${item.domain} · ${item.savedAt}`;

      loadBtn.appendChild(titleEl);
      loadBtn.appendChild(metaEl);
      loadBtn.addEventListener("click", () => loadCandidateFromVault(item.id));

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "vault-del-btn";
      delBtn.title = "Remove from vault";
      delBtn.setAttribute("aria-label", `Delete ${item.name}`);
      delBtn.textContent = "✕";
      delBtn.addEventListener("click", () => deleteCandidateFromVault(item.id));

      row.appendChild(loadBtn);
      row.appendChild(delBtn);
      list.appendChild(row);
    }

    drawer.appendChild(list);
  }

  /* ---------------------------------------------------------
     3. Live Reference Date Injection (Fixes Future-Date False Positives)
     --------------------------------------------------------- */
  if (window.TalentOSAIEngine && typeof window.TalentOSAIEngine.auditResume === "function") {
    const originalAudit = window.TalentOSAIEngine.auditResume.bind(window.TalentOSAIEngine);
    window.TalentOSAIEngine.auditResume = async function (rawText, apiKey, extractionStats) {
      const todayStr = new Date().toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
      });
      const datedText = `[System Reference Date: ${todayStr}. Any employment dates on or before ${todayStr} are historical, NOT future dates.]\n\n${rawText}`;
      return await originalAudit(datedText, apiKey, extractionStats);
    };
  }

  /* ---------------------------------------------------------
     4. Hook Report Renderer to Auto-Save Every Completed Audit
     --------------------------------------------------------- */
  if (typeof window.renderTalentOSReport === "function") {
    const originalRender = window.renderTalentOSReport;
    window.renderTalentOSReport = function (report) {
      originalRender(report);
      saveCandidateToVault(report);
    };
  }

  /* ---------------------------------------------------------
     5. Mobile Keyboard Convenience (Enter to Save API Key)
     --------------------------------------------------------- */
  const apiInput = document.getElementById("apiKeyInput");
  const saveBtn = document.getElementById("saveKeyBtn");
  if (apiInput && saveBtn) {
    apiInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        saveBtn.click();
      }
    });
  }

  renderVaultUI();
})();
