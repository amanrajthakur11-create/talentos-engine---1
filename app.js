/* =========================================================
   TalentOS V2.0 — Final Application Boot & Hardening
   Verifies module integrity, wires keyboard shortcuts, and
   initializes the Cloud Vault when an Admin session is active.
   ========================================================= */

(function initTalentOSAppFinal() {
  "use strict";

  function verifyRuntimeModules() {
    const missing = [];
    if (!window.TalentOSExtractor) missing.push("extractor.js");
    if (!window.TalentOSAIEngine) missing.push("ai-engine.js");
    if (!window.renderTalentOSReport) missing.push("renderer.js");

    if (missing.length > 0) {
      const banner =
        document.getElementById("statusBanner") || document.getElementById("intakeBanner");
      if (banner) {
        banner.textContent = `Module load warning: missing ${missing.join(", ")}. Refresh page once deployment finishes.`;
        banner.className = "alert-banner alert-error";
      }
    }
  }

  if (
    window.TalentOSState?.authenticated &&
    typeof window.loadTalentOSVault === "function"
  ) {
    window.loadTalentOSVault();
  }

  const pastedBox = document.getElementById("pastedResumeInput");
  const analyzeBtn = document.getElementById("analyzeBtn");
  if (pastedBox && analyzeBtn) {
    pastedBox.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && !analyzeBtn.disabled) {
        e.preventDefault();
        analyzeBtn.click();
      }
    });
  }

  verifyRuntimeModules();
})();
