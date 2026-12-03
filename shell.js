/* =========================================================
   TalentOS V3.1 — Workspace Shell, Pre-Flight & Admin Router
   - Wires 2-Column JD + Resume Workspace & Instant Metadata
     Pre-Flight Extraction on File Attach
   - Wires Server-Verified Admin Passcode Gate (?admin=1)
   - Handles Offline Badge & Double-Back Mobile Exit Guard
   ========================================================= */

(function initTalentOSShell() {
  "use strict";

  const MAX_BYTES = 10 * 1024 * 1024;
  const params = new URLSearchParams(window.location.search);
  const wantsAdmin =
    params.get("admin") === "1" || window.location.hash.toLowerCase() === "#admin";

  window.TalentOSState = {
    isPublicMode: !wantsAdmin,
    authenticated: false,
    inputMode: "file",
    selectedFile: null,
    pastedText: "",
    intakeInputMode: "file",
    intakeFile: null,
    intakeExtractedText: "",
    intakeExtractedMeta: null,
  };

  function showAlert(el, msg, type = "info") {
    if (!el) return;
    el.textContent = msg;
    el.className = `alert-banner alert-${type}`;
  }

  function hideAlert(el) {
    if (!el) return;
    el.className = "alert-banner hidden";
    el.textContent = "";
  }

  function formatBytes(bytes) {
    if (bytes < 1024) return bytes + " B";
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
    return (bytes / (1024 * 1024)).toFixed(2) + " MB";
  }

  function countWords(str) {
    return String(str || "").trim().split(/\s+/).filter(Boolean).length;
  }

  function setUrlAdminFlag(isAdmin) {
    try {
      const url = new URL(window.location.href);
      if (isAdmin) {
        url.searchParams.set("admin", "1");
      } else {
        url.searchParams.delete("admin");
        url.hash = "";
      }
      window.history.replaceState({}, "", url.toString());
    } catch (_) {}
  }

  /* ---------------------------------------------------------
     1. Network Offline Indicator & Double-Back Mobile Exit Guard
     --------------------------------------------------------- */
  function initSystemGuards() {
    const offlineBadge = document.getElementById("offlineBadge");
    const syncNetworkBadge = () => {
      if (!offlineBadge) return;
      offlineBadge.classList.toggle("hidden", navigator.onLine !== false);
    };
    window.addEventListener("online", syncNetworkBadge);
    window.addEventListener("offline", syncNetworkBadge);
    syncNetworkBadge();

    // Double-back exit guard so accidental swipe-back doesn't discard work
    let lastBackTime = 0;
    const exitToast = document.getElementById("exitToast");
    try {
      window.history.pushState({ talentosGuard: true }, "");
      window.addEventListener("popstate", () => {
        const now = Date.now();
        if (now - lastBackTime < 2200) {
          exitToast?.classList.add("hidden");
          return;
        }
        lastBackTime = now;
        window.history.pushState({ talentosGuard: true }, "");
        if (exitToast) {
          exitToast.classList.remove("hidden");
          setTimeout(() => exitToast.classList.add("hidden"), 2100);
        }
      });
    } catch (_) {}
  }

  /* ---------------------------------------------------------
     2. Router: Forensic JD Matcher (Default) vs Admin Workbench
     --------------------------------------------------------- */
  let intakeUIWired = false;
  let authGateWired = false;
  let adminUIWired = false;

  function openPublicMode() {
    const subtitle = document.getElementById("brandSubtitle");
    const publicTop = document.getElementById("publicTopActions");
    const adminTop = document.getElementById("adminTopActions");
    const pinGate = document.getElementById("adminPinGate");
    const adminView = document.getElementById("adminWorkbench");
    const intakeView = document.getElementById("candidateIntakeView");

    window.TalentOSState.isPublicMode = true;
    document.body.classList.add("public-mode");
    setUrlAdminFlag(false);

    if (subtitle) subtitle.textContent = "Forensic JD Studio";

    adminTop?.classList.add("hidden");
    pinGate?.classList.add("hidden");
    adminView?.classList.add("hidden");

    publicTop?.classList.remove("hidden");
    intakeView?.classList.remove("hidden");

    if (!intakeUIWired) {
      intakeUIWired = true;
      initCandidateIntakeUI();
    }
  }

  async function openAdminMode() {
    const subtitle = document.getElementById("brandSubtitle");
    const publicTop = document.getElementById("publicTopActions");
    const adminTop = document.getElementById("adminTopActions");
    const pinGate = document.getElementById("adminPinGate");
    const adminView = document.getElementById("adminWorkbench");
    const intakeView = document.getElementById("candidateIntakeView");
    const reportSection = document.getElementById("reportSection");
    const studioSection = document.getElementById("resumeStudioSection");

    window.TalentOSState.isPublicMode = false;
    document.body.classList.remove("public-mode");
    setUrlAdminFlag(true);

    if (subtitle) subtitle.textContent = "Admin Workbench";

    publicTop?.classList.add("hidden");
    intakeView?.classList.add("hidden");
    reportSection?.classList.add("hidden");
    studioSection?.classList.add("hidden");

    try {
      const res = await fetch("/api/auth", {
        method: "GET",
        credentials: "same-origin",
      });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        if (data.authenticated) {
          window.TalentOSState.authenticated = true;
          pinGate?.classList.add("hidden");
          adminTop?.classList.remove("hidden");
          adminView?.classList.remove("hidden");
          if (!adminUIWired) {
            adminUIWired = true;
            initAdminWorkbenchUI();
          } else if (typeof window.loadTalentOSVault === "function") {
            window.loadTalentOSVault();
          }
          return;
        }
      }
    } catch (_) {}

    adminTop?.classList.add("hidden");
    adminView?.classList.add("hidden");
    pinGate?.classList.remove("hidden");

    if (!authGateWired && pinGate) {
      authGateWired = true;
      initAuthGateUI(pinGate, adminTop, adminView);
    }
  }

  /* ---------------------------------------------------------
     3. Admin PIN Gate Controller
     --------------------------------------------------------- */
  function initAuthGateUI(pinGate, adminTop, adminView) {
    const pinInput = document.getElementById("adminPinInput");
    const toggleVisBtn = document.getElementById("pinToggleVisBtn");
    const submitBtn = document.getElementById("pinSubmitBtn");
    const spinner = document.getElementById("pinSpinner");
    const btnLabel = document.getElementById("pinBtnLabel");
    const errEl = document.getElementById("pinErrorMsg");
    const backBtn = document.getElementById("backToPublicBtn");

    toggleVisBtn?.addEventListener("click", () => {
      if (!pinInput) return;
      const isPwd = pinInput.type === "password";
      pinInput.type = isPwd ? "text" : "password";
      toggleVisBtn.textContent = isPwd ? "Hide" : "Show";
    });

    backBtn?.addEventListener("click", () => {
      openPublicMode();
    });

    async function handleVerify() {
      hideAlert(errEl);
      const passcode = (pinInput?.value || "").trim();
      if (passcode.length < 4) {
        showAlert(errEl, "Enter your Admin Passcode.", "error");
        return;
      }

      try {
        if (submitBtn) submitBtn.disabled = true;
        spinner?.classList.remove("hidden");
        if (btnLabel) btnLabel.textContent = "Verifying...";

        const res = await fetch("/api/auth", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ action: "login", passcode }),
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.authenticated) {
          if (pinInput) pinInput.value = "";
          showAlert(errEl, data.error || "Invalid Admin Passcode.", "error");
          return;
        }

        window.TalentOSState.authenticated = true;
        pinGate?.classList.add("hidden");
        adminTop?.classList.remove("hidden");
        adminView?.classList.remove("hidden");

        if (!adminUIWired) {
          adminUIWired = true;
          initAdminWorkbenchUI();
        } else if (typeof window.loadTalentOSVault === "function") {
          window.loadTalentOSVault();
        }
      } catch (_) {
        showAlert(errEl, "Unable to reach authentication server.", "error");
      } finally {
        if (submitBtn) submitBtn.disabled = false;
        spinner?.classList.add("hidden");
        if (btnLabel) btnLabel.textContent = "Verify & Unlock";
      }
    }

    submitBtn?.addEventListener("click", handleVerify);
    pinInput?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        handleVerify();
      }
    });
  }

  /* ---------------------------------------------------------
     4. Public 2-Column JD + Resume Workspace Controller
     --------------------------------------------------------- */
  function wireDropzoneDrag(zoneEl, onFileDropped) {
    if (!zoneEl) return;
    ["dragenter", "dragover"].forEach((evt) => {
      zoneEl.addEventListener(evt, (e) => {
        e.preventDefault();
        zoneEl.classList.add("drag-over");
      });
    });
    ["dragleave", "drop"].forEach((evt) => {
      zoneEl.addEventListener(evt, (e) => {
        e.preventDefault();
        zoneEl.classList.remove("drag-over");
      });
    });
    zoneEl.addEventListener("drop", (e) => {
      const file = e.dataTransfer?.files?.[0];
      if (file) onFileDropped(file);
    });
  }

  function initCandidateIntakeUI() {
    const els = {
      jdCompanyInput: document.getElementById("jdCompanyInput"),
      jdTextInput: document.getElementById("jdTextInput"),
      jdWordCount: document.getElementById("jdWordCount"),
      jdClearBtn: document.getElementById("jdClearBtn"),
      tabFileBtn: document.getElementById("intakeTabFileBtn"),
      tabTextBtn: document.getElementById("intakeTabTextBtn"),
      filePanel: document.getElementById("intakeFilePanel"),
      textPanel: document.getElementById("intakeTextPanel"),
      dropZone: document.getElementById("intakeDropZone"),
      fileInput: document.getElementById("intakeFileInput"),
      filePreview: document.getElementById("intakeFilePreview"),
      fileBadge: document.getElementById("intakeFileBadge"),
      fileName: document.getElementById("intakeFileName"),
      fileMeta: document.getElementById("intakeFileMeta"),
      removeFileBtn: document.getElementById("intakeRemoveFileBtn"),
      preflightCard: document.getElementById("intakePreflightCard"),
      pasteInput: document.getElementById("intakePasteInput"),
      pasteCount: document.getElementById("intakePasteCount"),
      pasteClearBtn: document.getElementById("intakePasteClearBtn"),
      submitBtn: document.getElementById("intakeSubmitBtn"),
      banner: document.getElementById("intakeBanner"),
    };

    // JD Word Count & Clear Button
    els.jdTextInput?.addEventListener("input", () => {
      const val = els.jdTextInput.value;
      if (els.jdWordCount) els.jdWordCount.textContent = `${countWords(val)} words`;
      els.jdClearBtn?.classList.toggle("hidden", val.trim().length === 0);
    });

    els.jdClearBtn?.addEventListener("click", () => {
      if (els.jdTextInput) els.jdTextInput.value = "";
      if (els.jdWordCount) els.jdWordCount.textContent = "0 words";
      els.jdClearBtn?.classList.add("hidden");
    });

    // Resume Tab Switcher
    function switchIntakeTab(mode) {
      window.TalentOSState.intakeInputMode = mode;
      const isFile = mode === "file";
      els.tabFileBtn?.classList.toggle("active", isFile);
      els.tabFileBtn?.setAttribute("aria-selected", String(isFile));
      els.tabTextBtn?.classList.toggle("active", !isFile);
      els.tabTextBtn?.setAttribute("aria-selected", String(!isFile));
      els.filePanel?.classList.toggle("hidden", !isFile);
      els.textPanel?.classList.toggle("hidden", isFile);
      if (!isFile) {
        setTimeout(() => els.pasteInput?.focus(), 40);
      }
    }

    els.tabFileBtn?.addEventListener("click", () => switchIntakeTab("file"));
    els.tabTextBtn?.addEventListener("click", () => switchIntakeTab("text"));

    // File Selection + Instant Pre-Flight Metadata Extraction
    async function processSelectedResumeFile(file) {
      hideAlert(els.banner);
      if (!file) return;
      const lower = file.name.toLowerCase();
      if (!lower.endsWith(".pdf") && !lower.endsWith(".docx")) {
        showAlert(els.banner, "Please upload a .pdf or .docx resume file only.", "error");
        if (els.fileInput) els.fileInput.value = "";
        return;
      }
      if (file.size > MAX_BYTES) {
        showAlert(els.banner, "Resume file must be under 10 MB.", "error");
        if (els.fileInput) els.fileInput.value = "";
        return;
      }

      window.TalentOSState.intakeFile = file;
      window.TalentOSState.intakeExtractedText = "";
      window.TalentOSState.intakeExtractedMeta = null;

      const isPdf = lower.endsWith(".pdf");
      if (els.fileBadge) {
        els.fileBadge.textContent = isPdf ? "PDF" : "DOCX";
        els.fileBadge.className = `file-ext ${isPdf ? "ext-pdf" : "ext-docx"}`;
      }
      if (els.fileName) els.fileName.textContent = file.name;
      if (els.fileMeta) els.fileMeta.textContent = `${formatBytes(file.size)} · Scanning structure...`;
      els.dropZone?.classList.add("hidden");
      els.filePreview?.classList.remove("hidden");

      if (window.TalentOSExtractor && typeof window.TalentOSExtractor.extractFromFile === "function") {
        try {
          const parsed = await window.TalentOSExtractor.extractFromFile(file, {
            preflightEl: els.preflightCard,
          });
          window.TalentOSState.intakeExtractedText = parsed.text;
          window.TalentOSState.intakeExtractedMeta = parsed.meta;
          if (els.fileMeta) {
            els.fileMeta.textContent = `${formatBytes(file.size)} · ${parsed.pageCount} ${
              parsed.pageCount === 1 ? "Page" : "Pages"
            } · Ready`;
          }
        } catch (err) {
          if (els.fileMeta) els.fileMeta.textContent = `${formatBytes(file.size)} · Needs Paste`;
          showAlert(els.banner, err?.message || "Unable to read text from PDF. Switch to Paste Resume Text.", "error");
        }
      }
    }

    els.fileInput?.addEventListener("change", (e) => processSelectedResumeFile(e.target.files?.[0]));
    wireDropzoneDrag(els.dropZone, processSelectedResumeFile);

    els.removeFileBtn?.addEventListener("click", () => {
      window.TalentOSState.intakeFile = null;
      window.TalentOSState.intakeExtractedText = "";
      window.TalentOSState.intakeExtractedMeta = null;
      if (els.fileInput) els.fileInput.value = "";
      els.filePreview?.classList.add("hidden");
      els.preflightCard?.classList.add("hidden");
      els.dropZone?.classList.remove("hidden");
      hideAlert(els.banner);
    });

    // Paste Resume Word Count & Clear
    els.pasteInput?.addEventListener("input", (e) => {
      const val = e.target.value;
      if (els.pasteCount) els.pasteCount.textContent = `${countWords(val)} words`;
      els.pasteClearBtn?.classList.toggle("hidden", val.trim().length === 0);
    });

    els.pasteClearBtn?.addEventListener("click", () => {
      if (els.pasteInput) els.pasteInput.value = "";
      if (els.pasteCount) els.pasteCount.textContent = "0 words";
      els.pasteClearBtn?.classList.add("hidden");
    });

    // Primary Submit Trigger
    els.submitBtn?.addEventListener("click", () => {
      if (typeof window.submitTalentOSCandidateIntake === "function") {
        window.submitTalentOSCandidateIntake();
      }
    });
  }

  /* ---------------------------------------------------------
     5. Admin Workbench Controller
     --------------------------------------------------------- */
  function initAdminWorkbenchUI() {
    const els = {
      copyIntakeLinkBtn: document.getElementById("copyIntakeLinkBtn"),
      lockAppBtn: document.getElementById("lockAppBtn"),
      tabFileBtn: document.getElementById("tabFileBtn"),
      tabTextBtn: document.getElementById("tabTextBtn"),
      fileInputPanel: document.getElementById("fileInputPanel"),
      textInputPanel: document.getElementById("textInputPanel"),
      dropZone: document.getElementById("dropZone"),
      fileInput: document.getElementById("resumeFileInput"),
      filePreviewCard: document.getElementById("filePreviewCard"),
      fileTypeBadge: document.getElementById("fileTypeBadge"),
      fileName: document.getElementById("fileName"),
      fileMeta: document.getElementById("fileMeta"),
      removeFileBtn: document.getElementById("removeFileBtn"),
      pastedResumeInput: document.getElementById("pastedResumeInput"),
      pastedWordCount: document.getElementById("pastedWordCount"),
      clearPasteBtn: document.getElementById("clearPasteBtn"),
      statusBanner: document.getElementById("statusBanner"),
      analyzeBtn: document.getElementById("analyzeBtn"),
    };

    els.copyIntakeLinkBtn?.addEventListener("click", async () => {
      const publicUrl = `${window.location.origin}${window.location.pathname}`;
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(publicUrl);
      }
      const orig = els.copyIntakeLinkBtn.textContent;
      els.copyIntakeLinkBtn.textContent = "Copied ✓";
      showAlert(els.statusBanner, `Public JD Matcher link copied: ${publicUrl}`, "success");
      setTimeout(() => {
        els.copyIntakeLinkBtn.textContent = orig;
      }, 2000);
    });

    els.lockAppBtn?.addEventListener("click", async () => {
      await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ action: "logout" }),
      }).catch(() => {});
      window.TalentOSState.authenticated = false;
      openPublicMode();
    });

    function updateAnalyzeReadiness() {
      if (!els.analyzeBtn) return;
      const hasInput =
        window.TalentOSState.inputMode === "file"
          ? Boolean(window.TalentOSState.selectedFile)
          : window.TalentOSState.pastedText.trim().length >= 80;
      els.analyzeBtn.disabled = !hasInput;
    }

    function switchInputTab(mode) {
      window.TalentOSState.inputMode = mode;
      const isFile = mode === "file";
      els.tabFileBtn?.classList.toggle("active", isFile);
      els.tabFileBtn?.setAttribute("aria-selected", String(isFile));
      els.tabTextBtn?.classList.toggle("active", !isFile);
      els.tabTextBtn?.setAttribute("aria-selected", String(!isFile));
      els.fileInputPanel?.classList.toggle("hidden", !isFile);
      els.textInputPanel?.classList.toggle("hidden", isFile);
      updateAnalyzeReadiness();
    }

    els.tabFileBtn?.addEventListener("click", () => switchInputTab("file"));
    els.tabTextBtn?.addEventListener("click", () => switchInputTab("text"));

    function handleAdminFile(file) {
      hideAlert(els.statusBanner);
      if (!file) return;
      const lower = file.name.toLowerCase();
      if (!lower.endsWith(".pdf") && !lower.endsWith(".docx")) {
        showAlert(els.statusBanner, "Only .pdf or .docx files are supported.", "error");
        if (els.fileInput) els.fileInput.value = "";
        return;
      }
      if (file.size > MAX_BYTES) {
        showAlert(els.statusBanner, "File exceeds 10 MB limit.", "error");
        if (els.fileInput) els.fileInput.value = "";
        return;
      }
      window.TalentOSState.selectedFile = file;
      const isPdf = lower.endsWith(".pdf");
      if (els.fileTypeBadge) {
        els.fileTypeBadge.textContent = isPdf ? "PDF" : "DOCX";
        els.fileTypeBadge.className = `file-ext ${isPdf ? "ext-pdf" : "ext-docx"}`;
      }
      if (els.fileName) els.fileName.textContent = file.name;
      if (els.fileMeta) els.fileMeta.textContent = `${formatBytes(file.size)} · Ready`;
      els.dropZone?.classList.add("hidden");
      els.filePreviewCard?.classList.remove("hidden");
      updateAnalyzeReadiness();
    }

    els.fileInput?.addEventListener("change", (e) => handleAdminFile(e.target.files?.[0]));
    wireDropzoneDrag(els.dropZone, handleAdminFile);

    els.removeFileBtn?.addEventListener("click", () => {
      window.TalentOSState.selectedFile = null;
      if (els.fileInput) els.fileInput.value = "";
      els.filePreviewCard?.classList.add("hidden");
      els.dropZone?.classList.remove("hidden");
      updateAnalyzeReadiness();
    });

    els.pastedResumeInput?.addEventListener("input", (e) => {
      const val = e.target.value;
      window.TalentOSState.pastedText = val;
      if (els.pastedWordCount) els.pastedWordCount.textContent = `${countWords(val)} words`;
      updateAnalyzeReadiness();
    });

    els.clearPasteBtn?.addEventListener("click", () => {
      if (els.pastedResumeInput) els.pastedResumeInput.value = "";
      window.TalentOSState.pastedText = "";
      if (els.pastedWordCount) els.pastedWordCount.textContent = "0 words";
      updateAnalyzeReadiness();
    });

    els.analyzeBtn?.addEventListener("click", () => {
      if (typeof window.runTalentOSPipeline === "function") {
        window.runTalentOSPipeline();
      }
    });

    if (typeof window.loadTalentOSVault === "function") {
      window.loadTalentOSVault();
    }
  }

  /* ---------------------------------------------------------
     6. Boot Application Shell
     --------------------------------------------------------- */
  initSystemGuards();

  const openAdminBtn = document.getElementById("openAdminBtn");
  if (openAdminBtn && !openAdminBtn.dataset.wired) {
    openAdminBtn.dataset.wired = "1";
    openAdminBtn.addEventListener("click", () => openAdminMode());
  }

  if (!wantsAdmin) {
    openPublicMode();
  } else {
    openAdminMode();
  }
})();
