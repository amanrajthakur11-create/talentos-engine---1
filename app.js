/* =========================================================
   TalentOS V2.0 — Master Application Controller (app.js)
   Controls public & admin routing, file/text intake tabs,
   document extraction, AI audit execution, report rendering,
   exports, and Admin Workbench authentication.
   ========================================================= */

(function initTalentOSApp() {
  "use strict";

  const state = (window.TalentOSState = Object.assign(
    {
      isPublicMode: true,
      authenticated: false,
      adminToken: sessionStorage.getItem("talentos_admin_token") || "",
      intakeMode: "file",
      intakeFile: null,
      adminMode: "file",
      adminFile: null,
      lastReport: null,
      lastRawText: "",
      lastMeta: null,
    },
    window.TalentOSState || {}
  ));

  const $ = (id) => document.getElementById(id);

  const els = {
    // Header & Views
    publicTopActions: $("publicTopActions"),
    adminTopActions: $("adminTopActions"),
    openAdminBtn: $("openAdminBtn"),
    copyIntakeLinkBtn: $("copyIntakeLinkBtn"),
    lockAppBtn: $("lockAppBtn"),
    candidateIntakeView: $("candidateIntakeView"),
    adminPinGate: $("adminPinGate"),
    adminWorkbench: $("adminWorkbench"),

    // Public Intake Controls
    intakeTabFileBtn: $("intakeTabFileBtn"),
    intakeTabTextBtn: $("intakeTabTextBtn"),
    intakeFilePanel: $("intakeFilePanel"),
    intakeTextPanel: $("intakeTextPanel"),
    intakeDropZone: $("intakeDropZone"),
    intakeFileInput: $("intakeFileInput"),
    intakeFilePreview: $("intakeFilePreview"),
    intakeFileBadge: $("intakeFileBadge"),
    intakeFileName: $("intakeFileName"),
    intakeFileMeta: $("intakeFileMeta"),
    intakeRemoveFileBtn: $("intakeRemoveFileBtn"),
    intakePasteInput: $("intakePasteInput"),
    intakePasteCount: $("intakePasteCount"),
    intakeFullName: $("intakeFullName"),
    intakeContact: $("intakeContact"),
    intakeTargetRoles: $("intakeTargetRoles"),
    intakeTimezone: $("intakeTimezone"),
    intakeNoticePeriod: $("intakeNoticePeriod"),
    intakeCompFloor: $("intakeCompFloor"),
    intakeExtraNotes: $("intakeExtraNotes"),
    intakeConsentCheck: $("intakeConsentCheck"),
    intakeBanner: $("intakeBanner"),
    intakeSubmitBtn: $("intakeSubmitBtn"),
    intakeSpinner: $("intakeSpinner"),
    intakeBtnLabel: $("intakeBtnLabel"),

    // Admin PIN Gate
    adminPinInput: $("adminPinInput"),
    pinErrorMsg: $("pinErrorMsg"),
    pinSubmitBtn: $("pinSubmitBtn"),
    pinSpinner: $("pinSpinner"),
    pinBtnLabel: $("pinBtnLabel"),
    backToPublicBtn: $("backToPublicBtn"),

    // Admin Direct Audit Controls
    tabFileBtn: $("tabFileBtn"),
    tabTextBtn: $("tabTextBtn"),
    fileInputPanel: $("fileInputPanel"),
    textInputPanel: $("textInputPanel"),
    dropZone: $("dropZone"),
    resumeFileInput: $("resumeFileInput"),
    filePreviewCard: $("filePreviewCard"),
    fileTypeBadge: $("fileTypeBadge"),
    fileName: $("fileName"),
    fileMeta: $("fileMeta"),
    removeFileBtn: $("removeFileBtn"),
    pastedResumeInput: $("pastedResumeInput"),
    pastedWordCount: $("pastedWordCount"),
    clearPasteBtn: $("clearPasteBtn"),
    statusBanner: $("statusBanner"),
    analyzeBtn: $("analyzeBtn"),
    btnSpinner: $("btnSpinner"),
    btnLabel: $("btnLabel"),
    pipelineSteps: $("pipelineSteps"),

    // Shared Report Section
    reportSection: $("reportSection"),
    reportContent: $("reportContent"),
    rawTextDrawer: $("rawTextDrawer"),
    rawTextContent: $("rawTextContent"),
    copyQuestionsBtn: $("copyQuestionsBtn"),
    downloadMdBtn: $("downloadMdBtn"),
    downloadJsonBtn: $("downloadJsonBtn"),
  };

  /* ---------------------------------------------------------
     Utility Helpers
     --------------------------------------------------------- */
  function countWords(text) {
    const clean = String(text || "").trim();
    return clean ? clean.split(/\s+/).length : 0;
  }

  function formatBytes(bytes) {
    if (!bytes || bytes < 1024) return `${bytes || 0} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  function showBanner(el, message, type = "error") {
    if (!el) return;
    el.textContent = message;
    el.className = `alert-banner alert-${type}`;
    el.classList.remove("hidden");
  }

  function hideBanner(el) {
    if (!el) return;
    el.textContent = "";
    el.classList.add("hidden");
  }

  function validateResumeFile(file) {
    if (!file) return "Please select a PDF or DOCX resume file.";
    const name = file.name.toLowerCase();
    const validExt = name.endsWith(".pdf") || name.endsWith(".docx");
    if (!validExt) return "Unsupported file format. Please upload a .pdf or .docx file.";
    if (file.size > 10 * 1024 * 1024) return "File exceeds the 10 MB size limit.";
    return null;
  }

  function setPipelineStep(stepKey, status) {
    if (!els.pipelineSteps) return;
    els.pipelineSteps.classList.remove("hidden");
    els.pipelineSteps.querySelectorAll(".pipe-step").forEach((node) => {
      if (node.dataset.step === stepKey) {
        node.classList.remove("active", "done", "error");
        if (status) node.classList.add(status);
      }
    });
  }

  function resetPipeline() {
    if (!els.pipelineSteps) return;
    els.pipelineSteps.classList.add("hidden");
    els.pipelineSteps.querySelectorAll(".pipe-step").forEach((node) => {
      node.classList.remove("active", "done", "error");
    });
  }

  /* ---------------------------------------------------------
     View Routing (Public vs Admin Gate vs Admin Workbench)
     --------------------------------------------------------- */
  function syncUrlAdminParam(enableAdmin) {
    try {
      const url = new URL(window.location.href);
      if (enableAdmin) {
        url.searchParams.set("admin", "1");
      } else {
        url.searchParams.delete("admin");
      }
      window.history.replaceState({}, "", url.toString());
    } catch (_) {}
  }

  function showPublicView() {
    state.isPublicMode = true;
    document.body.setAttribute("data-mode", "public");

    els.candidateIntakeView?.classList.remove("hidden");
    els.adminPinGate?.classList.add("hidden");
    els.adminWorkbench?.classList.add("hidden");

    els.publicTopActions?.classList.remove("hidden");
    els.adminTopActions?.classList.add("hidden");
    els.reportSection?.classList.add("hidden");

    syncUrlAdminParam(false);
  }

  function showAdminView() {
    state.isPublicMode = false;
    document.body.setAttribute("data-mode", "admin");

    els.candidateIntakeView?.classList.add("hidden");
    els.publicTopActions?.classList.add("hidden");
    els.reportSection?.classList.add("hidden");
    syncUrlAdminParam(true);

    if (state.authenticated && state.adminToken) {
      els.adminPinGate?.classList.add("hidden");
      els.adminWorkbench?.classList.remove("hidden");
      els.adminTopActions?.classList.remove("hidden");
      if (typeof window.loadTalentOSVault === "function") {
        window.loadTalentOSVault();
      }
    } else {
      els.adminWorkbench?.classList.add("hidden");
      els.adminTopActions?.classList.add("hidden");
      els.adminPinGate?.classList.remove("hidden");
      hideBanner(els.pinErrorMsg);
      setTimeout(() => els.adminPinInput?.focus(), 60);
    }
  }

  /* ---------------------------------------------------------
     Segmented Tabs (Upload File vs Paste Resume Text)
     --------------------------------------------------------- */
  function switchIntakeTab(mode) {
    state.intakeMode = mode;
    const isFile = mode === "file";

    els.intakeTabFileBtn?.classList.toggle("active", isFile);
    els.intakeTabFileBtn?.setAttribute("aria-selected", String(isFile));

    els.intakeTabTextBtn?.classList.toggle("active", !isFile);
    els.intakeTabTextBtn?.setAttribute("aria-selected", String(!isFile));

    els.intakeFilePanel?.classList.toggle("hidden", !isFile);
    els.intakeTextPanel?.classList.toggle("hidden", isFile);

    hideBanner(els.intakeBanner);
    if (!isFile) {
      setTimeout(() => els.intakePasteInput?.focus(), 40);
    }
  }

  function switchAdminTab(mode) {
    state.adminMode = mode;
    const isFile = mode === "file";

    els.tabFileBtn?.classList.toggle("active", isFile);
    els.tabFileBtn?.setAttribute("aria-selected", String(isFile));

    els.tabTextBtn?.classList.toggle("active", !isFile);
    els.tabTextBtn?.setAttribute("aria-selected", String(!isFile));

    els.fileInputPanel?.classList.toggle("hidden", !isFile);
    els.textInputPanel?.classList.toggle("hidden", isFile);

    hideBanner(els.statusBanner);
    updateAdminAnalyzeButton();
    if (!isFile) {
      setTimeout(() => els.pastedResumeInput?.focus(), 40);
    }
  }

  function updateAdminAnalyzeButton() {
    if (!els.analyzeBtn) return;
    const hasInput =
      state.adminMode === "file"
        ? Boolean(state.adminFile)
        : countWords(els.pastedResumeInput?.value) >= 15;
    els.analyzeBtn.disabled = !hasInput;
  }

  /* ---------------------------------------------------------
     File Selection Handlers (Public + Admin)
     --------------------------------------------------------- */
  function setIntakeFile(file) {
    const err = validateResumeFile(file);
    if (err) {
      showBanner(els.intakeBanner, err, "error");
      return;
    }
    hideBanner(els.intakeBanner);
    state.intakeFile = file;

    const ext = file.name.split(".").pop().toUpperCase();
    if (els.intakeFileBadge) els.intakeFileBadge.textContent = ext;
    if (els.intakeFileName) els.intakeFileName.textContent = file.name;
    if (els.intakeFileMeta) els.intakeFileMeta.textContent = `${formatBytes(file.size)} · Ready`;

    els.intakeDropZone?.classList.add("hidden");
    els.intakeFilePreview?.classList.remove("hidden");
  }

  function clearIntakeFile() {
    state.intakeFile = null;
    if (els.intakeFileInput) els.intakeFileInput.value = "";
    els.intakeFilePreview?.classList.add("hidden");
    els.intakeDropZone?.classList.remove("hidden");
  }

  function setAdminFile(file) {
    const err = validateResumeFile(file);
    if (err) {
      showBanner(els.statusBanner, err, "error");
      return;
    }
    hideBanner(els.statusBanner);
    state.adminFile = file;

    const ext = file.name.split(".").pop().toUpperCase();
    if (els.fileTypeBadge) els.fileTypeBadge.textContent = ext;
    if (els.fileName) els.fileName.textContent = file.name;
    if (els.fileMeta) els.fileMeta.textContent = `${formatBytes(file.size)} · Ready`;

    els.dropZone?.classList.add("hidden");
    els.filePreviewCard?.classList.remove("hidden");
    updateAdminAnalyzeButton();
  }

  function clearAdminFile() {
    state.adminFile = null;
    if (els.resumeFileInput) els.resumeFileInput.value = "";
    els.filePreviewCard?.classList.add("hidden");
    els.dropZone?.classList.remove("hidden");
    updateAdminAnalyzeButton();
  }

  function bindDropZone(zoneEl, inputEl, onSelect) {
    if (!zoneEl || !inputEl) return;

    inputEl.addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (file) onSelect(file);
    });

    zoneEl.addEventListener("dragover", (e) => {
      e.preventDefault();
      zoneEl.classList.add("drag-over");
    });

    zoneEl.addEventListener("dragleave", () => {
      zoneEl.classList.remove("drag-over");
    });

    zoneEl.addEventListener("drop", (e) => {
      e.preventDefault();
      zoneEl.classList.remove("drag-over");
      const file = e.dataTransfer?.files?.[0];
      if (file) onSelect(file);
    });

    zoneEl.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        inputEl.click();
      }
    });
  }

  /* ---------------------------------------------------------
     Extraction & AI Engine Execution Bridges
     --------------------------------------------------------- */
  async function extractTextFromFile(file) {
    const ext = window.TalentOSExtractor;
    let res = null;

    if (ext && typeof ext.extractFromFile === "function") {
      res = await ext.extractFromFile(file);
    } else if (ext && typeof ext.extract === "function") {
      res = await ext.extract(file);
    } else if (ext && typeof ext.parseFile === "function") {
      res = await ext.parseFile(file);
    } else if (typeof window.extractResumeText === "function") {
      res = await window.extractResumeText(file);
    } else {
      throw new Error("Document extractor module is not loaded. Refresh the page and retry.");
    }

    const text
