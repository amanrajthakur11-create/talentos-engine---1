/* =========================================================
   TalentOS V2.1 — Cloud Vault & Live Intake Controller
   - Renders real-time Remote-Fit Report for public users
   - Displays pre-audited submissions in Admin Workbench
   ========================================================= */

(function initTalentOSCloudVault() {
  const LOCAL_VAULT_KEY = "talentos_master_vault_v2";
  const MAX_LOCAL_ITEMS = 25;

  let cachedCloudProfiles = [];
  let cloudConfigured = false;

  function readLocalVault() {
    try {
      const raw = localStorage.getItem(LOCAL_VAULT_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function writeLocalVault(items) {
    try {
      localStorage.setItem(LOCAL_VAULT_KEY, JSON.stringify(items.slice(0, MAX_LOCAL_ITEMS)));
    } catch {
      // Ignore quota limits
    }
  }

  function saveToLocalCache(report) {
    if (!report?.snapshot?.full_name) return;
    const items = readLocalVault();
    const name = report.snapshot.full_name.trim();
    const entry = {
      id: `local_${Date.now()}`,
      full_name: name,
      primary_domain: report.snapshot.primary_domain || "General",
      remote_score: report.remote_audit?.remote_readiness_score ?? 0,
      status: "audited",
      updated_at: new Date().toISOString(),
      raw_resume_text: window.TalentOSState?.extractedText || "",
      audit_report: report,
    };
    const filtered = items.filter(
      (x) => (x.full_name || "").toLowerCase() !== name.toLowerCase()
    );
    filtered.unshift(entry);
    writeLocalVault(filtered);
  }

  window.persistTalentOSProfile = async function (report, recordId = null) {
    if (!report?.snapshot?.full_name) return;
    saveToLocalCache(report);

    try {
      const res = await fetch("/api/vault", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          id: recordId || null,
          report,
          rawResumeText: window.TalentOSState?.extractedText || "",
        }),
      });
      if (res.ok) {
        await window.loadTalentOSVault();
        return;
      }
    } catch {
      // Fall back to local cache
    }

    renderVaultPanels();
  };

  window.loadTalentOSVault = async function () {
    try {
      const res = await fetch("/api/vault", {
        method: "GET",
        credentials: "same-origin",
      });
      if (res.ok) {
        const data = await res.json();
        cloudConfigured = Boolean(data.configured);
        if (cloudConfigured && Array.isArray(data.profiles)) {
          cachedCloudProfiles = data.profiles;
          const auditedOnly = data.profiles.filter((p) => p.status === "audited" && p.audit_report);
          if (auditedOnly.length > 0) {
            writeLocalVault(auditedOnly);
          }
        }
      }
    } catch {
      cloudConfigured = false;
    }

    renderVaultPanels();
  };

  function getActiveRecords() {
    if (cloudConfigured) return cachedCloudProfiles;
    return readLocalVault();
  }

  function formatShortDate(isoStr) {
    if (!isoStr) return "";
    try {
      return new Date(isoStr).toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
      });
    } catch {
      return "";
    }
  }

  function openSavedProfile(record, markReviewed = false) {
    if (!record?.audit_report) return;
    const report = record.audit_report;
    window.TalentOSState.auditReport = report;
    window.TalentOSState.extractedText = record.raw_resume_text || "";
    window.TalentOSState.reportMarkdown = window.TalentOSAIEngine
      ? window.TalentOSAIEngine.formatAsMarkdown(report)
      : "";
    window.TalentOSState.reportJson = JSON.stringify(report, null, 2);

    const rawTextContent = document.getElementById("rawTextContent");
    if (rawTextContent) {
      rawTextContent.textContent = record.raw_resume_text || "Loaded from Cloud Vault.";
    }

    const banner = document.getElementById("statusBanner");
    if (banner) {
      banner.textContent = `Loaded ${record.full_name} (Remote Score: ${record.remote_score}/10).`;
      banner.className = "alert-banner alert-info";
    }

    if (typeof window.renderTalentOSReport === "function") {
      window.renderTalentOSReport(report);
    }

    if (markReviewed && record.status === "pending_intake") {
      window.persistTalentOSProfile(report, record.id);
    }
  }

  async function deleteRecord(record) {
    if (cloudConfigured && record.id && !String(record.id).startsWith("local_")) {
      await fetch(`/api/vault?id=${encodeURIComponent(record.id)}`, {
        method: "DELETE",
        credentials: "same-origin",
      }).catch(() => {});
      await window.loadTalentOSVault();
      return;
    }

    const updated = readLocalVault().filter(
      (item) => (item.full_name || "").toLowerCase() !== (record.full_name || "").toLowerCase()
    );
    writeLocalVault(updated);
    renderVaultPanels();
  }

  function renderVaultPanels() {
    const mount = document.getElementById("vaultMountPoint");
    if (!mount) return;
    mount.innerHTML = "";

    const records = getActiveRecords();
    const pending = records.filter((r) => r.status === "pending_intake");
    const audited = records.filter((r) => r.status !== "pending_intake" && r.audit_report);

    // A. Incoming Candidate Submissions Queue
    if (pending.length > 0) {
      const queueCard = document.createElement("section");
      queueCard.className = "card intake-queue-card";

      const header = document.createElement("div");
      header.className = "card-header";
      header.innerHTML = `
        <div class="step-title">
          <span class="intake-live-badge">NEW SUBMISSION</span>
          <h2>Incoming Candidate Audits</h2>
        </div>
        <span class="vault-count">${pending.length} New</span>
      `;
      queueCard.appendChild(header);

      const list = document.createElement("div");
      list.className = "vault-list";

      for (const rec of pending) {
        const prefs = rec.intake_preferences || {};
        const row = document.createElement("div");
        row.className = "vault-item";

        const info = document.createElement("div");
        info.className = "vault-info-col";

        const nameEl = document.createElement("div");
        nameEl.className = "vault-cand-name";
        nameEl.textContent = `${rec.full_name} · Score ${rec.remote_score}/10`;

        const metaEl = document.createElement("div");
        metaEl.className = "vault-cand-meta";
        metaEl.textContent = `${prefs.target_roles || rec.primary_domain} · ${prefs.timezone_overlap || ""} · ${prefs.compensation_floor || ""}`;

        info.appendChild(nameEl);
        info.appendChild(metaEl);

        const actions = document.createElement("div");
        actions.className = "vault-row-actions";

        const viewBtn = document.createElement("button");
        viewBtn.type = "button";
        viewBtn.className = "audit-now-btn";
        viewBtn.textContent = "Review Report";
        viewBtn.addEventListener("click", () => openSavedProfile(rec, true));

        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "vault-del-btn";
        delBtn.title = "Delete submission";
        delBtn.textContent = "✕";
        delBtn.addEventListener("click", () => deleteRecord(rec));

        actions.appendChild(viewBtn);
        actions.appendChild(delBtn);

        row.appendChild(info);
        row.appendChild(actions);
        list.appendChild(row);
      }

      queueCard.appendChild(list);
      mount.appendChild(queueCard);
    }

    // B. Saved Master Profile Vault
    const drawer = document.createElement("details");
    drawer.id = "candidateVaultDrawer";
    drawer.className = "vault-drawer";
    drawer.open = true;

    const summary = document.createElement("summary");
    summary.className = "vault-summary";
    const syncLabel = cloudConfigured ? "Cloud Synced" : "Local Backup";
    summary.innerHTML = `
      <span>Master Profile Vault <small class="sync-tag">(${syncLabel})</small></span>
      <span class="vault-count">${audited.length} ${audited.length === 1 ? "Profile" : "Profiles"}</span>
    `;
    drawer.appendChild(summary);

    const body = document.createElement("div");
    body.className = "vault-list";

    if (!audited.length) {
      const empty = document.createElement("p");
      empty.className = "card-hint";
      empty.textContent =
        "No reviewed profiles yet. Incoming candidate audits appear above and move here once reviewed.";
      body.appendChild(empty);
    } else {
      for (const item of audited) {
        const row = document.createElement("div");
        row.className = "vault-item";

        const loadBtn = document.createElement("button");
        loadBtn.type = "button";
        loadBtn.className = "vault-load-btn";

        const titleEl = document.createElement("span");
        titleEl.className = "vault-cand-name";
        titleEl.textContent = item.full_name;

        const metaEl = document.createElement("span");
        metaEl.className = "vault-cand-meta";
        metaEl.textContent = `Score ${item.remote_score}/10 · ${item.primary_domain} · ${formatShortDate(item.updated_at)}`;

        loadBtn.appendChild(titleEl);
        loadBtn.appendChild(metaEl);
        loadBtn.addEventListener("click", () => openSavedProfile(item, false));

        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "vault-del-btn";
        delBtn.title = "Delete profile";
        delBtn.textContent = "✕";
        delBtn.addEventListener("click", () => deleteRecord(item));

        row.appendChild(loadBtn);
        row.appendChild(delBtn);
        body.appendChild(row);
      }
    }

    drawer.appendChild(body);
    mount.appendChild(drawer);
  }

  /* ---------------------------------------------------------
     Public Live Audit & Intake Execution
     --------------------------------------------------------- */
  window.submitTalentOSCandidateIntake = async function () {
    const banner = document.getElementById("intakeBanner");
    const submitBtn = document.getElementById("intakeSubmitBtn");
    const spinner = document.getElementById("intakeSpinner");
    const btnLabel = document.getElementById("intakeBtnLabel");
    const rawTextContent = document.getElementById("rawTextContent");

    let elapsedTimer = null;
    function stopTimer() {
      if (elapsedTimer) {
        clearInterval(elapsedTimer);
        elapsedTimer = null;
      }
    }

    function setAlert(msg, type) {
      if (!banner) return;
      banner.textContent = msg;
      banner.className = `alert-banner alert-${type}`;
    }

    const fullName = (document.getElementById("intakeFullName")?.value || "").trim();
    const contact = (document.getElementById("intakeContact")?.value || "").trim();
    const targetRoles = (document.getElementById("intakeTargetRoles")?.value || "").trim();
    const timezone = (document.getElementById("intakeTimezone")?.value || "").trim();
    const noticePeriod = (document.getElementById("intakeNoticePeriod")?.value || "").trim();
    const compFloor = (document.getElementById("intakeCompFloor")?.value || "").trim();
    const extraNotes = (document.getElementById("intakeExtraNotes")?.value || "").trim();
    const consentGiven = Boolean(document.getElementById("intakeConsentCheck")?.checked);

    try {
      banner.className = "alert-banner hidden";

      if (fullName.length < 2 || contact.length < 5 || targetRoles.length < 2) {
        throw new Error("Please complete your Full Name, Email & WhatsApp, and Target Role(s).");
      }
      if (!timezone || !noticePeriod || !compFloor) {
        throw new Error("Please select your Timezone Overlap, Notice Period, and Compensation Floor.");
      }
      if (!consentGiven) {
        throw new Error("Please tick the consent checkbox to run your Remote-Fit Audit.");
      }

      submitBtn.disabled = true;
      spinner.classList.remove("hidden");
      btnLabel.textContent = "1/2 Extracting Resume...";

      const extracted = await window.TalentOSExtractor.extractIntakeInput();
      const isVision = extracted.mode === "vision_pdf";
      const cleanedText = isVision
        ? extracted.rawText
        : window.TalentOSAIEngine
        ? window.TalentOSAIEngine.sanitizeExtractedText(extracted.rawText)
        : extracted.rawText;

      const startTime = Date.now();
      btnLabel.textContent = "2/2 Running Live Remote-Fit Audit (1s)...";
      elapsedTimer = setInterval(() => {
        const secs = Math.floor((Date.now() - startTime) / 1000);
        btnLabel.textContent = `2/2 Running Live Remote-Fit Audit (${secs}s)...`;
      }, 1000);

      const res = await fetch("/api/intake", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          contact,
          targetRoles,
          timezone,
          noticePeriod,
          compFloor,
          extraNotes,
          consentGiven,
          resumeMode: isVision ? "vision_pdf" : "text",
          rawText: isVision ? "" : cleanedText,
          base64Data: isVision ? extracted.base64Data : null,
          fileName: extracted.fileName,
          atsStructuralWarnings: extracted.stats?.atsStructuralWarnings || [],
        }),
      });

      const data = await res.json().catch(() => ({}));
      stopTimer();

      if (!res.ok || !data.report) {
        throw new Error(data.error || "Unable to complete live audit. Please retry.");
      }

      const report = data.report;
      window.TalentOSState.auditReport = report;
      window.TalentOSState.extractedText = cleanedText;
      window.TalentOSState.reportMarkdown = window.TalentOSAIEngine
        ? window.TalentOSAIEngine.formatAsMarkdown(report)
        : "";
      window.TalentOSState.reportJson = JSON.stringify(report, null, 2);

      if (rawTextContent) {
        rawTextContent.textContent = cleanedText;
      }

      if (typeof window.renderTalentOSReport === "function") {
        window.renderTalentOSReport(report);
      }

      setAlert(
        `✓ Audit Complete! Your Remote Readiness Score is ${report.remote_audit?.remote_readiness_score}/10 — scroll down to inspect your full report.`,
        "success"
      );
    } catch (err) {
      stopTimer();
      setAlert(err.message || "Unable to complete live audit.", "error");
    } finally {
      stopTimer();
      submitBtn.disabled = false;
      spinner.classList.add("hidden");
      btnLabel.textContent = "Run Live Remote-Fit Audit";
    }
  };
})();
