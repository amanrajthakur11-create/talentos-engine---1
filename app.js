/* =========================================================
   TalentOS V2.0 — Segment 5: Final Application Boot & Hardening
   Verifies module integrity, wires keyboard shortcuts, and
   initializes the Cloud Vault when an Admin session is active.
   ========================================================= */

(function initTalentOSAppFinal() {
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

  // Trigger cloud vault load if session was already authenticated before cloud-vault.js finished parsing
  if (
    window.TalentOSState?.authenticated &&
    typeof window.loadTalentOSVault === "function"
  ) {
    window.loadTalentOSVault();
  }

  // Allow Ctrl/Cmd + Enter inside pasted resume textarea to run audit immediately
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
     if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    });
     }
     if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    });
  }
  if (installBtn) {
    installBtn.addEventListener("click", async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice.catch(() => {});
      deferredInstallPrompt = null;
      installBtn.classList.add("hidden");
    });
  }
   
})();
