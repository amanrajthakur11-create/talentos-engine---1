/* =========================================================
   TalentOS V3.1 — Final Application Boot & Pipeline Bridge
   - Connects Public 2-Column Workspace to TalentOSAIEngine
   - Connects Admin Direct Audit to TalentOSAIEngine
   - Restores saved report/resume state if mobile tab reloads
   - Verifies all 8 frontend modules loaded cleanly
   ========================================================= */

(function initTalentOSAppFinal() {
  "use strict";

  function setBanner(bannerId, msg, type = "error") {
    const el = document.getElementById(bannerId);
    if (!el) return;
    if (!msg) {
      el.className = "alert-banner hidden";
      el.textContent = "";
      return;
    }
    el.textContent = msg;
    el.className = `alert-banner alert-${type}`;
  }

  /* ---------------------------------------------------------
     1. Public 2-Column JD-to-Resume Match Pipeline
     --------------------------------------------------------- */
  window.submitTalentOSCandidateIntake = async function submitTalentOSCandidateIntake() {
    const companyEl = document.getElementById("jdCompanyInput");
    const jdEl = document.getElementById("jdTextInput");
    const extraEl = document.getElementById("jdExtraContext");
    const pasteEl = document.getElementById("intakePasteInput");
    const submitBtn = document.getElementById("intakeSubmitBtn");
    const spinner = document.getElementById("intakeSpinner");
    const btnLabel = document.getElementById("intakeBtnLabel");

    setBanner("intakeBanner", "");

    const companyName = (companyEl?.value || "").trim();
    const jdText = (jdEl?.value || "").trim();
    const extraContext = (extraEl?.value || "").trim();
    const inputMode = window.TalentOSState?.intakeInputMode || "file";

    if (!companyName) {
      setBanner("intakeBanner", "Please enter the target Company Name in Column 01.", "error");
      companyEl?.focus();
      return;
    }

    if (jdText.split(/\s+/).filter(Boolean).length < 15) {
      setBanner("intakeBanner", "Please paste the complete Job Description in Column 01.", "error");
      jdEl?.focus();
      return;
    }

    try {
      if (submitBtn) submitBtn.disabled = true;
      spinner?.classList.remove("hidden");
      if (btnLabel) btnLabel.textContent = "Running 100-Point Forensic Audit...";

      let resumeText = "";
      let resumeMeta = null;

      if (inputMode === "file") {
        const file = window.TalentOSState?.intakeFile;
        if (!file) {
          throw new Error("Please attach your resume (.pdf or .docx) in Column 02, or switch to Paste Resume Text.");
        }
        if (window.TalentOSState.intakeExtractedText) {
          resumeText = window.TalentOSState.intakeExtractedText;
          resumeMeta = window.TalentOSState.intakeExtractedMeta;
        } else if (window.TalentOSExtractor) {
          const parsed = await window.TalentOSExtractor.extractFromFile(file, {
            preflightEl: document.getElementById("intakePreflightCard"),
          });
          resumeText = parsed.text;
          resumeMeta = parsed.meta;
        }
      } else {
        resumeText = (pasteEl?.value || "").trim();
        if (resumeText.split(/\s+/).filter(Boolean).length < 25) {
          throw new Error("Please paste your complete resume text in Column 02.");
        }
        if (window.TalentOSExtractor) {
          resumeMeta = window.TalentOSExtractor.extractMetadata(resumeText);
        }
      }

      if (!window.TalentOSAIEngine) {
        throw new Error("Core AI Engine not loaded yet. Refresh the page and try again.");
      }

      await window.TalentOSAIEngine.runForensicMatch({
        companyName,
        jdText,
        extraContext,
        resumeText,
        resumeMeta,
        onStatusUpdate: (statusMsg) => {
          if (btnLabel) btnLabel.textContent = statusMsg;
        },
      });
    } catch (err) {
      setBanner(
        "intakeBanner",
        err?.message || "Unable to complete forensic match. Please retry.",
        "error"
      );
    } finally {
      if (submitBtn) submitBtn.disabled = false;
      spinner?.classList.add("hidden");
      if (btnLabel) btnLabel.textContent = "Run 100-Point Forensic Match";
    }
  };

  /* ---------------------------------------------------------
     2. Admin Direct Forensic Audit Pipeline
     --------------------------------------------------------- */
  window.runTalentOSPipeline = async function runTalentOSPipeline() {
    const adminJdEl = document.getElementById("adminJdInput");
    const analyzeBtn = document.getElementById("analyzeBtn");
    const spinner = document.getElementById("btnSpinner");
    const btnLabel = document.getElementById("btnLabel");

    setBanner("statusBanner", "");
    const inputMode = window.TalentOSState?.inputMode || "file";

    try {
      if (analyzeBtn) analyzeBtn.disabled = true;
      spinner?.classList.remove("hidden");
      if (btnLabel) btnLabel.textContent = "Auditing Candidate...";

      let resumeText = "";
      let resumeMeta = null;

      if (inputMode === "file") {
        const file = window.TalentOSState?.selectedFile;
        if (!file) throw new Error("Select a candidate resume file first.");
        const parsed = await window.TalentOSExtractor.extractFromFile(file);
        resumeText = parsed.text;
        resumeMeta = parsed.meta;
      } else {
        resumeText = (window.TalentOSState?.pastedText || "").trim();
        if (!resumeText) throw new Error("Paste candidate resume text first.");
        resumeMeta = window.TalentOSExtractor.extractMetadata(resumeText);
      }

      await window.TalentOSAIEngine.runAdminDirectAudit({
        rawJdAndCompany: adminJdEl?.value || "",
        resumeText,
        resumeMeta,
      });

      if (typeof window.loadTalentOSVault === "function") {
        window.loadTalentOSVault();
      }
    } catch (err) {
      setBanner(
        "statusBanner",
        err?.message || "Admin audit failed. Please check inputs and retry.",
        "error"
      );
    } finally {
      if (analyzeBtn) analyzeBtn.disabled = false;
      spinner?.classList.add("hidden");
      if (btnLabel) btnLabel.textContent = "Run Forensic Audit";
    }
  };

  /* ---------------------------------------------------------
     3. Module Health Check, Keyboard Shortcuts & Session Restore
     --------------------------------------------------------- */
  function verifyRuntimeModules() {
    const missing = [];
    if (!window.TalentOSExtractor) missing.push("extractor.js");
    if (!window.TalentOSHumanScrubber) missing.push("human-scrubber.js");
    if (!window.TalentOSAIEngine) missing.push("ai-engine.js");
    if (!window.renderTalentOSReport) missing.push("renderer.js");
    if (!window.renderTalentOSStudio) missing.push("resume-studio.js");

    if (missing.length > 0) {
      setBanner(
        "intakeBanner",
        `Deployment sync notice: missing ${missing.join(", ")}. Refresh in a few seconds.`,
        "error"
      );
    }
  }

  // Ctrl/Cmd + Enter shortcut inside JD or Paste Resume boxes
  ["jdTextInput", "intakePasteInput"].forEach((id) => {
    const el = document.getElementById(id);
    el?.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        window.submitTalentOSCandidateIntake();
      }
    });
  });

  verifyRuntimeModules();

  // Restore active session automatically if mobile browser refreshed mid-Q&A or mid-Studio
  if (
    window.TalentOSState?.isPublicMode &&
    window.TalentOSAIEngine &&
    typeof window.TalentOSAIEngine.restoreSavedSession === "function"
  ) {
    const restored = window.TalentOSAIEngine.restoreSavedSession();
    if (restored && restored.matchReport) {
      const companyEl = document.getElementById("jdCompanyInput");
      const jdEl = document.getElementById("jdTextInput");
      if (companyEl && restored.companyName) companyEl.value = restored.companyName;
      if (jdEl && restored.jdText) jdEl.value = restored.jdText;

      if (typeof window.renderTalentOSReport === "function") {
        window.renderTalentOSReport(
          restored.matchReport,
          restored.resumeText || "",
          restored.resumeMeta || null
        );
      }
      if (restored.builtResume && typeof window.renderTalentOSStudio === "function") {
        window.renderTalentOSStudio(restored.builtResume, restored);
      }
    }
  }
})();
