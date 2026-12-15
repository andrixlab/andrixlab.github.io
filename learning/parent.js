(() => {
  "use strict";

  const API_URL = "https://andrix-learning-api.ariiskii13.workers.dev/api/parent/attempts";
  const loginPanel = document.querySelector("#login-panel");
  const resultsPanel = document.querySelector("#results-panel");
  const loginForm = document.querySelector("#login-form");
  const tokenInput = document.querySelector("#parent-token");
  const status = document.querySelector("#results-status");
  const attemptsBody = document.querySelector("#attempts-body");
  const detailPanel = document.querySelector("#attempt-detail");
  const detailTitle = document.querySelector("#detail-title");
  const detailContent = document.querySelector("#detail-content");
  let parentToken = "";

  const formatDate = (value) => value
    ? new Date(value).toLocaleString("ru-RU", { dateStyle: "short", timeStyle: "short" })
    : "—";

  async function loadAttempts() {
    status.textContent = "Загружаем результаты…";
    attemptsBody.replaceChildren();
    detailPanel.hidden = true;

    try {
      const response = await fetch(API_URL, {
        headers: { Authorization: `Bearer ${parentToken}` }
      });
      const data = await response.json();
      if (response.status === 401) {
        throw new Error("Токен не принят. Проверьте значение PARENT_TOKEN в Cloudflare.");
      }
      if (!response.ok) throw new Error(data.error || `Ошибка HTTP ${response.status}`);

      const attempts = Array.isArray(data.attempts) ? data.attempts : [];
      status.textContent = attempts.length
        ? `Всего попыток: ${attempts.length}`
        : "Завершённых попыток пока нет.";

      attempts.forEach((attempt) => {
        const row = document.createElement("tr");
        const date = document.createElement("td");
        date.textContent = formatDate(attempt.completed_at);
        const paragraph = document.createElement("td");
        paragraph.textContent = attempt.paragraph_title || attempt.paragraph_id || "—";
        const mode = document.createElement("td");
        const categoryNames = {
          knowledge: "Основные знания",
          terms: "Термины",
          chronology: "Даты и хронология",
          analysis: "Источники и анализ"
        };
        mode.textContent = attempt.source === "review"
          ? "Работа над ошибками"
          : attempt.category_id
            ? categoryNames[attempt.category_id] || "Тест категории"
            : "Полный тест";
        const percent = document.createElement("td");
        percent.textContent = `${attempt.percent ?? 0}%`;
        const correct = document.createElement("td");
        correct.textContent = `${attempt.correct_count ?? 0} / ${attempt.total_questions ?? 0}`;
        const action = document.createElement("td");
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = "Ответы";
        button.addEventListener("click", () => showAttempt(attempt));
        action.append(button);
        row.append(date, paragraph, mode, percent, correct, action);
        attemptsBody.append(row);
      });
    } catch (error) {
      status.textContent = error.message || "Не удалось загрузить результаты.";
    }
  }

  function showAttempt(attempt) {
    detailTitle.textContent = `${attempt.paragraph_title || attempt.paragraph_id} · ${attempt.percent ?? 0}%`;
    detailContent.replaceChildren();

    (attempt.answers || []).forEach((answer, index) => {
      const item = document.createElement("article");
      item.className = "answer-row";
      const question = document.createElement("strong");
      question.textContent = `${index + 1}. ${answer.question_text}`;
      const selected = document.createElement("p");
      const correct = document.createElement("p");
      const options = (() => {
        try { return JSON.parse(answer.options_snapshot || "[]"); }
        catch { return []; }
      })();
      const selectedIds = (() => {
        try { return JSON.parse(answer.selected_answer || "[]"); }
        catch { return []; }
      })();
      const correctIds = (() => {
        try { return JSON.parse(answer.correct_answer || "[]"); }
        catch { return []; }
      })();
      const optionText = (ids) => ids.map((id) => {
        const option = options.find((entry) => entry.id === id);
        return option ? option.text : id;
      }).join(", ") || "Нет ответа";
      selected.textContent = `Ответ ребёнка: ${optionText(selectedIds)}`;
      selected.className = Number(answer.is_correct) === 1 ? "answer-correct" : "answer-wrong";
      correct.textContent = `Правильный ответ: ${optionText(correctIds)}`;
      item.append(question, selected, correct);
      detailContent.append(item);
    });

    detailPanel.hidden = false;
    detailPanel.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    parentToken = tokenInput.value.trim();
    if (!parentToken) return;
    loginPanel.hidden = true;
    resultsPanel.hidden = false;
    await loadAttempts();
    if (status.textContent.startsWith("Токен не принят")) {
      resultsPanel.hidden = true;
      loginPanel.hidden = false;
      tokenInput.focus();
    }
  });

  document.querySelector("#refresh-button").addEventListener("click", loadAttempts);
})();
