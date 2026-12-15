(function () {
  "use strict";
  if (!("serviceWorker" in navigator) || !window.isSecureContext) return;
  navigator.serviceWorker.register("./service-worker.js", { scope: "./" })
    .then((registration) => {
      window.__andrixLearningPwa = { registered: true, scope: registration.scope };
      registration.update().catch(() => {});
    })
    .catch((error) => {
      window.__andrixLearningPwa = { registered: false, error: error.message };
      console.warn("Andrix Learning offline mode is unavailable:", error);
    });
})();
