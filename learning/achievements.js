(function () {
  "use strict";
  const app = document.querySelector("#achievements-app");
  const API = "https://andrix-learning-api.ariiskii13.workers.dev";
  const TOKEN_KEY = "andrix-learning:student-token";
  const categoryIds = ["knowledge", "terms", "chronology", "analysis"];
  const categoryNames = { knowledge: "Основные знания", terms: "Термины", chronology: "Даты и хронология", analysis: "Источники и анализ" };
  const badges = [
    { id: "first-steps", title: "Первый шаг", description: "Завершён первый полный тест", condition: "Первый полный тест" },
    { id: "laurel-star", title: "Лавровая звезда", description: "Набрано 100% в полном тесте", condition: "100% в полном тесте" },
    { id: "historian", title: "Юный историк", description: "Пройдены три категории", condition: "Три разные категории" },
    { id: "patient-scholar", title: "Упорный исследователь", description: "Пройдено пять полных тестов", condition: "Пять полных тестов" }
  ];
  const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  function localAttempts() { return AndrixProgress.readProgress().attempts.filter((item) => item.status === "completed"); }
  async function cloudAttempts(questions) {
    const token = localStorage.getItem(TOKEN_KEY) || "";
    if (!token) return null;
    const response = await fetch(API + "/api/student/attempts", { headers: { Authorization: "Bearer " + token }, cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Не удалось загрузить облачную историю.");
    return (data.attempts || []).map((row) => {
      const answers = {}; const confirmedQuestionIds = [];
      const mappedQuestions = (row.answers || []).map((answer) => {
        const question = questions.find((item) => item.id === answer.question_id);
        if (answer.selected_answer) {
          try { answers[answer.question_id] = JSON.parse(answer.selected_answer); confirmedQuestionIds.push(answer.question_id); } catch {}
        }
        return question ? JSON.parse(JSON.stringify(question)) : null;
      }).filter(Boolean);
      return { id: row.client_attempt_key || row.id, paragraphId: row.paragraph_id, categoryId: row.category_id || null, source: row.source || "full", status: row.status, finishedAt: row.completed_at, questions: mappedQuestions, answers, confirmedQuestionIds };
    }).filter((item) => item.status === "completed");
  }
  function render(attempts, syncLabel) {
    const full = attempts.filter((item) => !item.categoryId && item.source !== "review");
    const categories = categoryIds.filter((id) => attempts.some((item) => item.categoryId === id && item.source !== "review"));
    const earned = [
      full.length > 0,
      full.some((item) => AndrixQuizEngine.calculateResult(item).percent === 100),
      categories.length >= 3,
      full.length >= 5
    ];
    app.innerHTML = `
      <section class="achievement-section achievement-page-section">
        <div class="achievement-section-heading">
          <div><p class="eyebrow">Общий прогресс</p><h2>Коллекция наград</h2></div>
          <span>${earned.filter(Boolean).length} / ${badges.length} получено</span>
        </div>
        <p class="achievement-page-summary">Учтены результаты всех параграфов. Категориальные тесты и работа над ошибками не увеличивают число полных тестов.</p>
        <div class="achievement-grid">
          ${badges.map((badge, index) => `
            <article class="achievement-card ${earned[index] ? "is-earned" : "is-locked"}">
              <img src="./assets/badge-${badge.id}.png" alt="" loading="lazy">
              <div><strong>${escapeHtml(badge.title)}</strong><p>${escapeHtml(badge.description)}</p><small>Условие: ${escapeHtml(badge.condition)}</small></div>
              <span class="achievement-state">${earned[index] ? "Получено" : "Ещё впереди"}</span>
            </article>`).join("")}
        </div>
        <p class="achievement-sync-status" role="status">${escapeHtml(syncLabel)}</p>
      </section>
      <form class="student-token-form achievement-token-form" id="achievement-token-form">
        <label for="achievement-token">Синхронизация облачной истории</label>
        <div><input id="achievement-token" type="password" autocomplete="off" placeholder="Ученический токен"><button class="secondary-button" type="submit">Подключить</button></div>
        <small>Если токен уже сохранён на этом устройстве, достижения загружаются автоматически.</small>
      </form>`;
    app.querySelector("#achievement-token-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      const token = app.querySelector("#achievement-token").value.trim();
      if (!token) return;
      localStorage.setItem(TOKEN_KEY, token);
      init();
    });
  }
  async function init() {
    try {
      const response = await fetch("./data/questions.json");
      if (!response.ok) throw new Error("Не удалось загрузить банк вопросов.");
      const data = await response.json();
      const local = localAttempts();
      const cloud = await cloudAttempts(data.questions);
      const attempts = cloud || local;
      render(attempts, cloud ? "Показана общая облачная история." : "Показана история этого устройства. Подключите ученический токен, чтобы собрать результаты с разных устройств.");
    } catch (error) {
      const local = localAttempts();
      render(local, "Облачная история недоступна: " + error.message + " Показаны локальные результаты.");
    }
  }
  init();
})();