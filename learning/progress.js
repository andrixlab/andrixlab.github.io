(function (root) {
  "use strict";
  const STORAGE_KEY = "andrix-learning:progress:v1";
  const SCHEMA_VERSION = 1;
  const CATEGORY_IDS = ["knowledge", "terms", "chronology", "analysis"];
  function emptyProgress() { return { schemaVersion: SCHEMA_VERSION, attempts: [] }; }
  function readProgress() {
    try {
      const raw = root.localStorage.getItem(STORAGE_KEY);
      if (!raw) return emptyProgress();
      const data = JSON.parse(raw);
      if (data.schemaVersion !== SCHEMA_VERSION || !Array.isArray(data.attempts)) return emptyProgress();
      return data;
    } catch (error) { return emptyProgress(); }
  }
  function writeProgress(data) {
    try { root.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...data, schemaVersion: SCHEMA_VERSION })); return true; }
    catch (error) { return false; }
  }
  function saveAttempt(attempt) {
    const progress = readProgress();
    const index = progress.attempts.findIndex((item) => item.id === attempt.id);
    if (index === -1) progress.attempts.push(attempt); else progress.attempts[index] = attempt;
    return writeProgress(progress);
  }
  function findAttempt(id) { return readProgress().attempts.find((attempt) => attempt.id === id) || null; }
  function latestIncomplete(paragraphId) {
    return readProgress().attempts.filter((attempt) => attempt.paragraphId === paragraphId && attempt.status === "in_progress")
      .sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")))[0] || null;
  }
  function completedFor(paragraphId) {
    return readProgress().attempts.filter((attempt) => attempt.paragraphId === paragraphId && attempt.status === "completed");
  }
  function activityType(attempt) {
    if (attempt.assessmentId || attempt.source === "assessment") return "assessment";
    if (attempt.source === "review") return "review";
    if (attempt.categoryId) return "category";
    return "full";
  }
  function summarizeAttempts(items) {
    const completed = items.filter((a) => a.status === "completed").sort((a,b) => String(a.finishedAt || "").localeCompare(String(b.finishedAt || "")));
    if (!completed.length) return { count: 0, latestResult: null, bestPercent: 0, lastCompletedAt: null };
    const latest = completed[completed.length - 1];
    const percent = (a) => Number(a.percent ?? (a.total ? Math.round((Number(a.correct || 0) / Number(a.total)) * 100) : 0)) || 0;
    return { count: completed.length, latestResult: { percent: percent(latest) }, bestPercent: Math.max(...completed.map(percent)), lastCompletedAt: latest.finishedAt || null };
  }
  function summarizeParagraph(attempts, paragraphId) {
    const related = attempts.filter((a) => a.paragraphId === paragraphId);
    const full = summarizeAttempts(related.filter((a) => activityType(a) === "full"));
    const categories = Object.fromEntries(CATEGORY_IDS.map((id) => [id, summarizeAttempts(related.filter((a) => a.categoryId === id || a.category === id))]));
    const score = full.latestResult?.percent ?? 0;
    const mastery = !full.count ? "repeat" : score >= 90 ? "excellent" : score >= 80 ? "mastered" : score < 60 ? "repeat" : "requires_review";
    return { full, categories, mastery };
  }
  async function loadHistory() { return { attempts: readProgress().attempts, error: null }; }
  root.AndrixProgress = { STORAGE_KEY, SCHEMA_VERSION, readProgress, writeProgress, saveAttempt, findAttempt, latestIncomplete, completedFor, activityType, summarizeParagraph, loadHistory };
})(typeof globalThis !== "undefined" ? globalThis : window);
