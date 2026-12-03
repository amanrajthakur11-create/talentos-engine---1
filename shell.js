/* =========================================================
   TalentOS V2.1 — Public-First + Admin-Authenticated Shell
   Default route opens Public Live Remote-Fit Audit;
   ?admin=1 or top-right "Admin" opens Server Passcode Gate.
   ========================================================= */

(function initTalentOSShell() {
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
    extractedText: "",
    auditReport: null,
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
    return str.trim().split(/\s+/).filter(Boolean).length;
  }

  /* ---------------------------------------------------------
     1. Router: Public Live Audit vs Admin Workbench
     --------------------------------------------------------- */
  async function bootRouter() {
    const subtitle = document.getElementById("brandSubtitle");
    const publicTop = document.getElementById("publicTopActions");
    const adminTop = document.getElementById("adminTopActions");
    const pinGate = document.getElementById("adminPinGate");
    const adminView = document.getElementById("adminWorkbench");
    const intakeView = document.getElementById("candidateIntakeView");

    if (!wantsAdmin) {
      window.TalentOSState.isPublicMode = true;
       document.body.classList.add("public-mode");
      subtitle.textContent = "Global Remote Fit Intelligence";
      publicTop.classList.remove("hidden");
      intakeView.classList.remove("hidden");
      initCandidateIntakeUI();

      const openAdminBtn = document.getElementById("openAdminBtn");
      if (openAdminBtn) {
        openAdminBtn.addEventListener("click", () => {
          window.location.search = "?admin=1";
        });
      }
      return;
    }

    window.TalentOSState.isPublicMode = false;
    subtitle.textContent = "Engine 01 · Admin Workbench";

    try {
      const res = await fetch("/api/auth", {
        method: "GET",
        credentials: "same-origin",
      });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        if (data.authenticated) {
          window.TalentOSState.authenticated = true;
          adminTop.classList.remove("hidden");
          adminView.classList.remove("hidden");
          initAdminWorkbenchUI();
          return;
        }
      }
    } catch {
      // Fall through to passcode gate
    }

    pinGate.classList.remove("hidden");
    initAuthGateUI(pinGate, adminTop, adminView);
  }

  function initAuthGateUI(pinGate, adminTop, adminView) {
    const pinInput = document.getElementById("adminPinInput");
    const submitBtn = document.getElementById("pinSubmitBtn");
    const spinner = document.getElementById("pinSpinner");
    const btnLabel = document.getElementById("pinBtnLabel");
    const errEl = document.getElementById("pinErrorMsg");
    const backBtn = document.getElementById("backToPublicBtn");

    if (backBtn) {
      backBtn.addEventListener("click", () => {
        window.location.href = window.location.pathname;
      });
    }

    async function handleVerify() {
      hideAlert(errEl);
      const passcode = (pinInput.value || "").trim();
      if (passcode.length < 4) {
        showAlert(errEl, "Enter your Admin Passcode.", "error");
        return;
      }

      try {
        submitBtn.disabled = true;
        spinner.classList.remove("hidden");
        btnLabel.textContent = "Verifying with Server...";

        const res = await fetch("/api/auth", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ action: "login", passcode }),
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.authenticated) {
          pinInput.value = "";
          showAlert(errEl, data.error || "Invalid Admin Passcode.", "error");
          return;
        }

        window.TalentOSState.authenticated = true;
        pinGate.classList.add("hidden");
        adminTop.classList.remove("hidden");
        adminView.classList.remove("hidden");
        initAdminWorkbenchUI();
      } catch {
        showAlert(errEl, "Unable to reach authentication server.", "error");
      } finally {
        submitBtn.disabled = false;
        spinner.classList.add("hidden");
        btnLabel.textContent = "Verify & Unlock";
      }
    }

    submitBtn.addEventListener("click", handleVerify);
    pinInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        handleVerify();
      }
    });
  }

  /* ---------------------------------------------------------
     2. Admin Workbench Controller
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

    els.copyIntakeLinkBtn.addEventListener("click", async () => {
      const publicUrl = `${window.location.origin}${window.location.pathname}`;
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(publicUrl);
      }
      const orig = els.copyIntakeLinkBtn.textContent;
      els.copyIntakeLinkBtn.textContent = "Link Copied ✓";
      showAlert(els.statusBanner, `Public Live Audit link copied: ${publicUrl}`, "success");
      setTimeout(() => {
        els.copyIntakeLinkBtn.textContent = orig;
      }, 2000);
    });

    els.lockAppBtn.addEventListener("click", async () => {
      await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ action: "logout" }),
      }).catch(() => {});
      window.location.href = window.location.pathname;
    });

    function updateAnalyzeReadiness() {
      const hasInput =
        window.TalentOSState.inputMode === "file"
          ? Boolean(window.TalentOSState.selectedFile)
          : window.TalentOSState.pastedText.trim().length >= 120;
      els.analyzeBtn.disabled = !hasInput;
    }

    window.refreshTalentOSReadiness = updateAnalyzeReadiness;

    function switchInputTab(mode) {
      window.TalentOSState.inputMode = mode;
      const isFile = mode === "file";
      els.tabFileBtn.classList.toggle("active", isFile);
      els.tabFileBtn.setAttribute("aria-selected", String(isFile));
      els.tabTextBtn.classList.toggle("active", !isFile);
      els.tabTextBtn.setAttribute("aria-selected", String(!isFile));
      els.fileInputPanel.classList.toggle("hidden", !isFile);
      els.textInputPanel.classList.toggle("hidden", isFile);
      updateAnalyzeReadiness();
    }

    els.tabFileBtn.addEventListener("click", () => switchInputTab("file"));
    els.tabTextBtn.addEventListener("click", () => switchInputTab("text"));

    function handleFile(file) {
      hideAlert(els.statusBanner);
      if (!file) return;
      const lower = file.name.toLowerCase();
      if (!lower.endsWith(".pdf") && !lower.endsWith(".docx")) {
        showAlert(els.statusBanner, "Only .pdf or .docx files are supported.", "error");
        els.fileInput.value = "";
        return;
      }
      if (file.size > MAX_BYTES) {
        showAlert(els.statusBanner, "File exceeds 10 MB limit.", "error");
        els.fileInput.value = "";
        return;
      }
      window.TalentOSState.selectedFile = file;
      const isPdf = lower.endsWith(".pdf");
      els.fileTypeBadge.textContent = isPdf ? "PDF" : "DOCX";
      els.fileTypeBadge.className = `file-ext ${isPdf ? "ext-pdf" : "ext-docx"}`;
      els.fileName.textContent = file.name;
      els.fileMeta.textContent = `${formatBytes(file.size)} · Ready`;
      els.dropZone.classList.add("hidden");
      els.filePreviewCard.classList.remove("hidden");
      updateAnalyzeReadiness();
    }

    els.fileInput.addEventListener("change", (e) => handleFile(e.target.files[0]));
    els.removeFileBtn.addEventListener("click", () => {
      window.TalentOSState.selectedFile = null;
      els.fileInput.value = "";
      els.filePreviewCard.classList.add("hidden");
      els.dropZone.classList.remove("hidden");
      updateAnalyzeReadiness();
    });

    els.pastedResumeInput.addEventListener("input", (e) => {
      const val = e.target.value;
      window.TalentOSState.pastedText = val;
      els.pastedWordCount.textContent = `${countWords(val)} words`;
      updateAnalyzeReadiness();
    });

    els.clearPasteBtn.addEventListener("click", () => {
      els.pastedResumeInput.value = "";
      window.TalentOSState.pastedText = "";
      els.pastedWordCount.textContent = "0 words";
      updateAnalyzeReadiness();
    });

    els.analyzeBtn.addEventListener("click", () => {
      if (typeof window.runTalentOSPipeline === "function") {
        window.runTalentOSPipeline();
      }
    });

    if (typeof window.loadTalentOSVault === "function") {
      window.loadTalentOSVault();
    }
  }

  /* ---------------------------------------------------------
     3. Public Real-Time Audit & Intake UI
     --------------------------------------------------------- */
  function initCandidateIntakeUI() {
    const els = {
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
      pasteInput: document.getElementById("intakePasteInput"),
      pasteCount: document.getElementById("intakePasteCount"),
      submitBtn: document.getElementById("intakeSubmitBtn"),
      banner: document.getElementById("intakeBanner"),
    };

    function switchIntakeTab(mode) {
      window.TalentOSState.intakeInputMode = mode;
      const isFile = mode === "file";
      els.tabFileBtn.classList.toggle("active", isFile);
      els.tabFileBtn.setAttribute("aria-selected", String(isFile));
      els.tabTextBtn.classList.toggle("active", !isFile);
      els.tabTextBtn.setAttribute("aria-selected", String(!isFile));
      els.filePanel.classList.toggle("hidden", !isFile);
      els.textPanel.classList.toggle("hidden", isFile);
    }

    els.tabFileBtn.addEventListener("click", () => switchIntakeTab("file"));
    els.tabTextBtn.addEventListener("click", () => switchIntakeTab("text"));

    els.fileInput.addEventListener("change", (e) => {
      const file = e.target.files[0];
      hideAlert(els.banner);
      if (!file) return;
      const lower = file.name.toLowerCase();
      if (!lower.endsWith(".pdf") && !lower.endsWith(".docx")) {
        showAlert(els.banner, "Please upload a .pdf or .docx file only.", "error");
        els.fileInput.value = "";
        return;
      }
      if (file.size > MAX_BYTES) {
        showAlert(els.banner, "File must be under 10 MB.", "error");
        els.fileInput.value = "";
        return;
      }
      window.TalentOSState.intakeFile = file;
      const isPdf = lower.endsWith(".pdf");
      els.fileBadge.textContent = isPdf ? "PDF" : "DOCX";
      els.fileBadge.className = `file-ext ${isPdf ? "ext-pdf" : "ext-docx"}`;
      els.fileName.textContent = file.name;
      els.fileMeta.textContent = `${formatBytes(file.size)} · Ready`;
      els.dropZone.classList.add("hidden");
      els.filePreview.classList.remove("hidden");
    });

    els.removeFileBtn.addEventListener("click", () => {
      window.TalentOSState.intakeFile = null;
      els.fileInput.value = "";
      els.filePreview.classList.add("hidden");
      els.dropZone.classList.remove("hidden");
    });

    els.pasteInput.addEventListener("input", (e) => {
      els.pasteCount.textContent = `${countWords(e.target.value)} words`;
    });

    els.submitBtn.addEventListener("click", () => {
      if (typeof window.submitTalentOSCandidateIntake === "function") {
        window.submitTalentOSCandidateIntake();
      }
    });
  }

  bootRouter();
})();
/* =========================================================
   Segment 1 Boot Guard: Smooth Splash Reveal & UI Fail-Safe
   ========================================================= */
(function initSmoothBootReveal() {
  const isAdmin = new URLSearchParams(window.location.search).get("admin") === "1";
  document.body.setAttribute("data-mode", isAdmin ? "admin" : "public");

  const brandTag = document.querySelector(".brand-tag");
  if (brandTag && !isAdmin) {
    brandTag.textContent = "Remote Career Intelligence";
  }

  if (!isAdmin) {
    const publicActions = document.getElementById("publicTopActions");
    if (publicActions) publicActions.classList.remove("hidden");

    const mainEl = document.querySelector("main");
    if (mainEl) {
      mainEl.classList.remove("hidden");
      const firstSection = mainEl.querySelector("section, .card");
      if (firstSection) firstSection.classList.remove("hidden");
    }
  }

  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      const splash = document.getElementById("bootSplash");
      if (splash) {
        splash.classList.add("is-ready");
        setTimeout(() => splash.remove(), 420);
      }
    });
  });
})();
