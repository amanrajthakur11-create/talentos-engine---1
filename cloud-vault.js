/* =========================================================
   TalentOS V2.0 — Segment 4: Cloud Vault & Intake Controller
   Syncs Pending Candidate Intakes + Calibrated Master Profiles
   between Supabase Cloud and local browser storage.
   ========================================================= */

(function initTalentOSCloudVault() {
  const LOCAL_VAULT_KEY = "talentos_master_vault_v2";
  const MAX_LOCAL_ITEMS = 25;

  let cachedCloudProfiles = [];
  let cloudConfigured = false;

  /* ---------------------------------------------------------
     1. Local Fallback Cache Helpers
     --------------------------------------------------------- */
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
      // Ignore storage quota warnings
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

  /* ---------------------------------------------------------
     2. Cloud + Local Persistence Entry Point
     --------------------------------------------------------- */
  window.persistTalentOSProfile = async function (report, intakeRecordId = null) {
    if (!report?.snapshot?.full_name) return;
    saveToLocalCache(report);

    try {
      const res = await fetch("/api/vault", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          id: intakeRecordId || null,
          report,
          rawResumeText: window.TalentOSState?.extractedText || "",
        }),
      });
      if (res.ok) {
        await window.loadTalentOSVault();
        return;
      }
    } catch {
      // Fall back to local rendering if offline
    }

    renderVaultPanels();
  };

  /* ---------------------------------------------------------
     3. Load Cloud Profiles & Pending Intake Queue
     --------------------------------------------------------- */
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
          // Mirror audited profiles locally for offline reliability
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

  /* ---------------------------------------------------------
     4. Trigger Audit Directly From a Pending Candidate Intake
     --------------------------------------------------------- */
  async function auditPendingIntake(record) {
    const prefs = record.intake_preferences || {};
    const banner = document.getElementById("statusBanner");
    const pipeline = document.getElementById("pipelineSteps");
    const extractStep = pipeline?.querySelector('[data-step="extract"]');
    const auditStep = pipeline?.querySelector('[data-step="audit"]');
    const renderStep = pipeline?.querySelector('[data-step="render"]');
    const reportSection = document.getElementById("reportSection");
    const rawTextContent = document.getElementById("rawTextContent");
    const btn = document.getElementById("analyzeBtn");
    const spinner = document.getElementById("btnSpinner");
    const btnLabel = document.getElementById("btnLabel");

    function setAlert(msg, type) {
      if (!banner) return;
      banner.textContent = msg;
      banner.className = `alert-banner alert-${type}`;
    }

    const isVision = prefs.resume_mode === "vision_pdf" && prefs.vision_base64;
    const extractedPayload = isVision
      ? {
          mode: "vision_pdf",
          mimeType: prefs.vision_mime || "application/pdf",
          base64Data: prefs.vision_base64,
          rawText: record.raw_resume_text || "[Scanned PDF]",
          stats: { atsStructuralWarnings: prefs.ats_warnings || [] },
        }
      : {
          mode: "text",
          rawText: record.raw_resume_text || "",
          stats: { atsStructuralWarnings: prefs.ats_warnings || [] },
        };

    const cleanIntakePrefs = {
      candidate_name: record.full_name,
      contact: prefs.contact || record.phone,
      target_roles: prefs.target_roles || record.primary_domain,
      timezone_overlap: prefs.timezone_overlap,
      notice_period: prefs.notice_period,
      compensation_floor: prefs.compensation_floor,
      additional_metrics_and_tools: prefs.additional_metrics_and_tools,
    };

    try {
      btn.disabled = true;
      spinner.classList.remove("hidden");
      pipeline.classList.remove("hidden");
      extractStep.className = "pipe-step done";
      auditStep.className = "pipe-step active";
      renderStep.className = "pipe-step";

      const startTime = Date.now();
      btnLabel.textContent = `Auditing ${record.full_name}...`;

      const aiResult = await window.TalentOSAIEngine.auditExtractedPayload(
        extractedPayload,
        cleanIntakePrefs
      );

      const totalSecs = ((Date.now() - startTime) / 1000).toFixed(1);
      window.TalentOSState.extractedText = aiResult.cleanedText;
      window.TalentOSState.auditReport = aiResult.report;
      window.TalentOSState.reportMarkdown = aiResult.markdown;
      window.TalentOSState.reportJson = aiResult.jsonString;

      auditStep.className = "pipe-step done";
      renderStep.className = "pipe-step active";

      rawTextContent.textContent = aiResult.cleanedText;
      reportSection.classList.remove("hidden");

      if (typeof window.renderTalentOSReport === "function") {
        window.renderTalentOSReport(aiResult.report);
      }

      await window.persistTalentOSProfile(aiResult.report, record.id);
      renderStep.className = "pipe-step done";

      setAlert(
        `Intake Audited in ${totalSecs}s — ${aiResult.report.snapshot.full_name} · Remote Score: ${aiResult.report.remote_audit.remote_readiness_score}/10.`,
        "success"
      );
    } catch (err) {
      setAlert(err.message || "Failed to audit candidate intake.", "error");
    } finally {
      if (typeof window.refreshTalentOSReadiness === "function") {
        window.refreshTalentOSReadiness();
      } else {
        btn.disabled = false;
      }
      spinner.classList.add("hidden");
      btnLabel.textContent = "Run Epistemic Resume Audit";
    }
  }

  function openSavedProfile(record) {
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
      rawTextContent.textContent = record.raw_resume_text || "Loaded from vault.";
    }

    const banner = document.getElementById("statusBanner");
    if (banner) {
      banner.textContent = `Loaded Master Profile: ${record.full_name} (Score: ${record.remote_score}/10).`;
      banner.className = "alert-banner alert-info";
    }

    if (typeof window.renderTalentOSReport === "function") {
      window.renderTalentOSReport(report);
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

  /* ---------------------------------------------------------
     5. Render Pending Intakes & Master Profile Vault UI
     --------------------------------------------------------- */
  function renderVaultPanels() {
    const mount = document.getElementById("vaultMountPoint");
    if (!mount) return;
    mount.innerHTML = "";

    const records = getActiveRecords();
    const pending = records.filter((r) => r.status === "pending_intake");
    const audited = records.filter((r) => r.status !== "pending_intake" && r.audit_report);

    // A. Pending Candidate Intake Queue (if any)
    if (pending.length > 0) {
      const queueCard = document.createElement("section");
      queueCard.className = "card intake-queue-card";

      const header = document.createElement("div");
      header.className = "card-header";
      header.innerHTML = `
        <div class="step-title">
          <span class="intake-live-badge">NEW INTAKE</span>
          <h2>Candidate Submissions</h2>
        </div>
        <span class="vault-count">${pending.length} Waiting</span>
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
        nameEl.textContent = rec.full_name;

        const metaEl = document.createElement("div");
        metaEl.className = "vault-cand-meta";
        metaEl.textContent = `${prefs.target_roles || rec.primary_domain} · ${prefs.timezone_overlap || "Timezone N/A"} · ${prefs.compensation_floor || ""}`;

        info.appendChild(nameEl);
        info.appendChild(metaEl);

        const actions = document.createElement("div");
        actions.className = "vault-row-actions";

        const auditBtn = document.createElement("button");
        auditBtn.type = "button";
        auditBtn.className = "audit-now-btn";
        auditBtn.textContent = "Audit Now";
        auditBtn.addEventListener("click", () => auditPendingIntake(rec));

        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "vault-del-btn";
        delBtn.title = "Dismiss submission";
        delBtn.textContent = "✕";
        delBtn.addEventListener("click", () => deleteRecord(rec));

        actions.appendChild(auditBtn);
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
    if (audited.length > 0 && pending.length === 0) {
      drawer.open = false;
    }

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
      empty.textContent = cloudConfigured
        ? "Cloud Vault connected. Audited Master Profiles will sync automatically across your phone and laptop."
        : "No audited profiles saved yet. Run a resume audit above to save your first Master Profile.";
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
        loadBtn.addEventListener("click", () => openSavedProfile(item));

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
     6. Public Candidate Self-Intake Form Submission (?intake=1)
     --------------------------------------------------------- */
  window.submitTalentOSCandidateIntake = async function () {
    const banner = document.getElementById("intakeBanner");
    const successCard = document.getElementById("intakeSuccessCard");
    const submitBtn = document.getElementById("intakeSubmitBtn");
    const spinner = document.getElementById("intakeSpinner");
    const btnLabel = document.getElementById("intakeBtnLabel");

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
      successCard.classList.add("hidden");

      if (fullName.length < 2 || contact.length < 5 || targetRoles.length < 2) {
        throw new Error("Please complete your Full Name, Email & WhatsApp, and Target Role(s).");
      }
      if (!timezone || !noticePeriod || !compFloor) {
        throw new Error("Please select your Timezone Overlap, Notice Period, and Compensation Floor.");
      }
      if (!consentGiven) {
        throw new Error("Please tick the data processing consent checkbox to proceed.");
      }

      submitBtn.disabled = true;
      spinner.classList.remove("hidden");
      btnLabel.textContent = "Processing Resume...";

      const extracted = await window.TalentOSExtractor.extractIntakeInput();
      const isVision = extracted.mode === "vision_pdf";
      const cleanedText = isVision
        ? ""
        : window.TalentOSAIEngine
        ? window.TalentOSAIEngine.sanitizeExtractedText(extracted.rawText)
        : extracted.rawText;

      btnLabel.textContent = "Encrypting & Submitting...";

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
          rawText: cleanedText,
          base64Data: isVision ? extracted.base64Data : null,
          fileName: extracted.fileName,
          atsStructuralWarnings: extracted.stats?.atsStructuralWarnings || [],
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.submitted) {
        throw new Error(data.error || "Submission failed. Please check your connection and retry.");
      }

      successCard.textContent = `✓ Thank you, ${fullName.split(/\s+/)[0]}! Your resume and remote preferences have been securely received for Master Profile calibration.`;
      successCard.classList.remove("hidden");
      submitBtn.classList.add("hidden");
    } catch (err) {
      setAlert(err.message || "Unable to submit profile.", "error");
    } finally {
      submitBtn.disabled = false;
      spinner.classList.add("hidden");
      btnLabel.textContent = "Submit Profile Securely";
    }
  };
})();
