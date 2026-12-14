(function (root) {
  "use strict";

  const STORAGE_KEY = "andrix-learning:progress:v1";
  const SCHEMA_VERSION = 1;

  function emptyProgress() { return { schemaVersion: SCHEMA_VERSION, attempts: [] }; }

  function readProgress() {
    try {
      const raw = root.localStorage.getItem(STORAGE_KEY);
      if (!raw) return emptyProgress();
      const data = JSON.parse(raw);
      if (data.schemaVersion !== SCHEMA_VERSION || !Array.isArray(data.attempts)) return emptyProgress();
      return data;
    } catch (error) {
      return emptyProgress();
    }
  }

  function writeProgress(data) {
    try {
      root.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...data, schemaVersion: SCHEMA_VERSION }));
      return true;
    } catch (error) {
      return false;
    }
  }

  function saveAttempt(attempt) {
    const progress = readProgress();
    const index = progress.attempts.findIndex((item) => item.id === attempt.id);
    if (index === -1) progress.attempts.push(attempt);
    else progress.attempts[index] = attempt;
    return writeProgress(progress);
  }

  function findAttempt(id) { return readProgress().attempts.find((attempt) => attempt.id === id) || null; }
  function latestIncomplete(paragraphId) {
    return readProgress().attempts.filter((attempt) => attempt.paragraphId === paragraphId && attempt.status === "in_progress").sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0] || null;
  }
  function completedFor(paragraphId) {
    return readProgress().attempts.filter((attempt) => attempt.paragraphId === paragraphId && attempt.status === "completed");
  }

  root.AndrixProgress = { STORAGE_KEY, SCHEMA_VERSION, readProgress, writeProgress, saveAttempt, findAttempt, latestIncomplete, completedFor };
})(typeof globalThis !== "undefined" ? globalThis : window);
