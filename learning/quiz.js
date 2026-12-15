(function () {
  "use strict";

  const app = document.querySelector("#quiz-app");
  const params = new URLSearchParams(window.location.search);
  const assessmentId = params.get("assessment");
  const assessment = assessmentId === "greek-32-34" ? {
    id: "assessment-greek-32-34",
    title: "Проверочная работа по §§32–34",
    sectionTitle: "Древняя Греция",
    questionIds: [
      "greek-science-002", "greek-science-003", "greek-science-007", "greek-science-011", "greek-science-013",
      "greek-theatre-001", "greek-theatre-005", "greek-theatre-007", "greek-theatre-010", "greek-theatre-012",
      "olympic-games-001", "olympic-games-004", "olympic-games-005", "olympic-games-010", "olympic-games-012"
    ]
  } : null;
  const paragraphId = assessment ? assessment.id : params.get("paragraph");
  const categoryId = params.get("category");
  const categoryTitles = {
    knowledge: "Основные знания",
    terms: "Термины",
    chronology: "Даты и хронология",
    analysis: "Источники и анализ"
  };
  let paragraph = assessment ? { title: assessment.title, sectionTitle: assessment.sectionTitle } : null;
  let allQuestions = [];
  let attempt = null;
  let currentIndex = 0;
  let notice = "";
  let bankQuestions = [];
  let bankVersion = null;
  let cloudAttempts = [];
  let cloudAvailable = false;
  const API_BASE = "https://andrix-learning-api.ariiskii13.workers.dev";
  const STUDENT_TOKEN_KEY = "andrix-learning:student-token";
  function getStudentToken() { try { return localStorage.getItem(STUDENT_TOKEN_KEY) || ""; } catch { return ""; } }
  function mapCloudAttempt(row) {
    const answers = {};
    const confirmedQuestionIds = [];
    const questions = (row.answers || []).map((snapshot) => {
      let selected = [];
      let correctOptionIds = [];
      let options = [];
      try { selected = snapshot.selected_answer ? JSON.parse(snapshot.selected_answer) : []; } catch {}
      try { correctOptionIds = JSON.parse(snapshot.correct_answer || "[]"); } catch {}
      try { options = JSON.parse(snapshot.options_snapshot || "[]"); } catch {}
      if (selected.length) {
        answers[snapshot.question_id] = selected;
        confirmedQuestionIds.push(snapshot.question_id);
      }
      const current = bankQuestions.find((item) => item.id === snapshot.question_id);
      // Historical attempts must use the immutable question snapshot stored with the attempt,
      // never the current question-bank wording or answer key.
      return {
        id: snapshot.question_id,
        paragraphId: row.paragraph_id,
        type: snapshot.question_type || current?.type || "single_choice",
        text: snapshot.question_text || current?.text || "Вопрос недоступен",
        options: options.length ? options : (current?.options || []),
        correctOptionIds: correctOptionIds.length ? correctOptionIds : (current?.correctOptionIds || []),
        category: current?.category || row.category_id || "knowledge",
        explanation: current?.explanation || ""
      };
    });
    return {
      id: row.client_attempt_key || row.id,
      bankVersion: row.bank_version || null,
      databaseId: row.id,
      paragraphId: row.paragraph_id,
      categoryId: row.category_id || null,
      source: row.source || "full",
      parentAttemptId: row.parent_attempt_id || null,
      status: row.status,
      startedAt: row.started_at,
      finishedAt: row.completed_at,
      durationMs: 0,
      questions,
      answers,
      confirmedQuestionIds
    };
  }
  async function loadCloudAttempts() {
    const token = getStudentToken(); if (!token) { cloudAvailable = false; return; }
    const response = await fetch(API_BASE + "/api/student/attempts", { headers: { Authorization: "Bearer " + token }, cache: "no-store" });
    const data = await response.json(); if (response.status === 401) throw new Error("Ученический токен не принят.");
    if (!response.ok) throw new Error(data.error || "Не удалось загрузить историю.");
    cloudAttempts = (data.attempts || []).map(mapCloudAttempt); cloudAvailable = true;
  }

  const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  const getQuestion = () => attempt?.questions[currentIndex];
  const save = () => {
    if (!AndrixProgress.saveAttempt(attempt)) notice = "Браузер не разрешил сохранить попытку. Оставьте эту вкладку открытой.";
  };

  function makeAttempt(questions, source = "full", selectedIds = null, requestedCount = questions.length, parentAttemptId = null, attemptCategoryId = categoryId) {
    const selected = selectedIds ? questions.filter((question) => selectedIds.includes(question.id)) : questions;
    const shuffled = AndrixQuizEngine.shuffle(selected).map((question) => ({
      ...JSON.parse(JSON.stringify(question)),
      options: AndrixQuizEngine.shuffle(question.options)
    }));
    const now = new Date().toISOString();
    attempt = {
      id: `attempt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      bankVersion,
      paragraphId,
      source,
      categoryId: attemptCategoryId,
      parentAttemptId,
      status: "in_progress",
      startedAt: now,
      updatedAt: now,
      finishedAt: null,
      durationMs: 0,
      questionLimit: source === "review" ? "mistakes" : requestedCount,
      order: shuffled.map((question) => question.id),
      questions: shuffled,
      answers: {},
      confirmedQuestionIds: [],
      selectedAnswers: {},
      openedAtMs: Date.now()
    };
    currentIndex = 0;
    save();
    renderQuestion();
  }

  function startAttempt(count) {
    try {
      const sourceQuestions = assessment
        ? allQuestions.filter((question) => assessment.questionIds.includes(question.id))
        : allQuestions;
      if (assessment && sourceQuestions.length !== assessment.questionIds.length) {
        throw new Error("Не все вопросы проверочной работы найдены в банке. Проверьте идентификаторы вопросов.");
      }
      const questions = assessment
        ? AndrixQuizEngine.shuffle(sourceQuestions).map((question) => ({
          ...JSON.parse(JSON.stringify(question)),
          options: AndrixQuizEngine.shuffle(question.options)
        }))
        : AndrixQuizEngine.buildAttempt(sourceQuestions, paragraphId, count);
      if (!questions.length) {
        notice = "Для этого параграфа демонстрационные вопросы пока не добавлены.";
        renderIntro();
        return;
      }
      makeAttempt(questions, "full", null, count);
    } catch (error) {
      notice = error.message;
      renderIntro();
    }
  }

  function getCompletedAttemptsForScope() {
    const attempts = cloudAvailable ? cloudAttempts : AndrixProgress.completedFor(paragraphId);
    return attempts.filter((item) => item.paragraphId === paragraphId && item.status === "completed")
      .filter((item) => categoryId ? item.categoryId === categoryId : !item.categoryId)
      .sort((a, b) => new Date(b.finishedAt) - new Date(a.finishedAt));
  }

  function renderIntro() {
    const available = allQuestions.length;
    const incomplete = AndrixProgress.latestIncomplete(paragraphId);
    const completedAttempts = getCompletedAttemptsForScope();
    const latest = completedAttempts[0] || null;
    const latestResult = latest ? AndrixQuizEngine.calculateResult(latest) : null;
    const bestPercent = completedAttempts.length
      ? Math.max(...completedAttempts.map((item) => AndrixQuizEngine.calculateResult(item).percent))
      : null;
    const latestMistakes = latestResult
      ? latestResult.review.filter((item) => !item.correct).map((item) => item.question.id)
      : [];
    const achievementSource = cloudAvailable ? cloudAttempts : AndrixProgress.readProgress().attempts;
    const fullTestAttempts = achievementSource.filter((item) =>
      item.status === "completed" && !item.categoryId && item.source !== "review"
    );
    const exploredCategories = Object.keys(categoryTitles).filter((id) =>
      achievementSource.some((item) =>
        item.status === "completed" && item.categoryId === id && item.source !== "review"
      )
    ).length;
    const achievements = [
      { id: "first-steps", title: "Первый шаг", description: "Завершён первый полный тест", earned: fullTestAttempts.length >= 1 },
      { id: "laurel-star", title: "Лавровая звезда", description: "Набрано 100% в полном тесте", earned: fullTestAttempts.some((item) => AndrixQuizEngine.calculateResult(item).percent === 100) },
      { id: "historian", title: "Юный историк", description: "Изучены три категории", earned: exploredCategories >= 3 },
      { id: "patient-scholar", title: "Упорный исследователь", description: "Пройдено пять полных тестов", earned: fullTestAttempts.length >= 5 }
    ];
    const categoryCards = !assessment && !categoryId
      ? Object.entries(categoryTitles).map(([id, title]) => {
          const count = allQuestions.filter((question) => question.category === id).length;
          const categorySource = cloudAvailable ? cloudAttempts : AndrixProgress.completedFor(paragraphId);
          const categoryAttempts = categorySource
            .filter((item) => item.paragraphId === paragraphId && item.status === "completed")
            .filter((item) => item.categoryId === id)
            .sort((a, b) => new Date(b.finishedAt) - new Date(a.finishedAt));
          const categoryLatest = categoryAttempts[0];
          const categoryPercent = categoryLatest
            ? AndrixQuizEngine.calculateResult(categoryLatest).percent
            : null;
          return `
            <a class="intro-category-card ${count ? "" : "is-disabled"}" ${count ? `href="./quiz.html?paragraph=${encodeURIComponent(paragraphId)}&category=${id}"` : 'aria-disabled="true"'}>
              <strong>${escapeHtml(title)}</strong>
              <span>${count} вопросов</span>
              <small>${categoryPercent === null ? "Ещё не проходили" : `Последний результат: ${categoryPercent}%`}</small>
            </a>`;
        }).join("")
      : "";

    app.innerHTML = `
      <section class="quiz-intro">
        <p class="eyebrow">${escapeHtml(paragraph.sectionTitle)} · История</p>
        <h1>${escapeHtml(paragraph.title)}</h1>
        ${categoryId ? `<p class="question-kind">${escapeHtml(categoryTitles[categoryId] || "Категория")}</p>` : ""}
        <p class="intro-copy">${assessment
          ? "Проверочная работа."
          : categoryId
            ? `Вопросов в категории: ${available}. Тест включает все вопросы этой категории.`
            : `Вопросов в банке: ${available}. Полный тест включает все вопросы параграфа.`} Порядок вопросов и вариантов ответов перемешивается.</p>
        ${notice ? `<p class="notice" role="status">${escapeHtml(notice)}</p>` : ""}
        <form class="student-token-form" id="student-token-form">
          <label for="student-token-input">Доступ к облачной истории</label>
          <div><input id="student-token-input" type="password" autocomplete="off" placeholder="Ученический токен">
          <button class="secondary-button" type="submit">Подключить</button></div>
          <small>${cloudAvailable ? "Облачная история подключена." : "Введи токен, который выдал родитель, чтобы видеть результаты на разных устройствах."}</small>
        </form>
        ${!assessment ? `
          <section class="intro-progress" aria-label="Прогресс прохождения">
            <h2>Результаты прохождения</h2>
            <div class="intro-progress-stats">
              <div><strong>${completedAttempts.length}</strong><span>попыток</span></div>
              <div><strong>${latestResult ? latestResult.percent + "%" : "—"}</strong><span>последний результат</span></div>
              <div><strong>${bestPercent === null ? "—" : bestPercent + "%"}</strong><span>лучший результат</span></div>
            </div>
            ${latest ? `<p class="intro-last-attempt">Последняя попытка: ${new Date(latest.finishedAt).toLocaleString("ru-RU", { dateStyle: "short", timeStyle: "short" })} · ${latestResult.correct}/${latestResult.total} правильных</p>` : '<p class="intro-last-attempt">Завершённых попыток пока нет.</p>'}
          </section>
          ` : ""}
        ${!assessment && !categoryId ? `
          <section class="intro-category-section">
            <h2>Проверка знаний по категориям</h2>
            <div class="intro-category-grid">${categoryCards}</div>
          </section>
          ${latestMistakes.length ? `<button class="primary-button review-mistakes-button" id="intro-review-mistakes" type="button">Работа над ошибками · ${latestMistakes.length}</button>` : ""}
          <button class="primary-button start-button" id="start-attempt" type="button">Полный тест · ${available} вопросов</button>
        ` : `
          ${categoryId ? '<a class="intro-back-link" href="./quiz.html?paragraph=' + encodeURIComponent(paragraphId) + '">← Все функции параграфа</a>' : ""}
          ${latestMistakes.length ? `<button class="primary-button review-mistakes-button" id="intro-review-mistakes" type="button">Работа над ошибками · ${latestMistakes.length}</button>` : ""}
          <button class="primary-button start-button" id="start-attempt" type="button">${categoryId ? "Начать тест по категории" : "Начать тест"}</button>
        `}
        ${incomplete ? `<div class="resume-panel"><div><strong>Есть незавершённая попытка</strong><p>${incomplete.confirmedQuestionIds.length} из ${incomplete.questions.length} ответов подтверждено</p></div><button class="secondary-button" id="resume-attempt" type="button">Продолжить</button></div>` : ""}
      </section>`;
    app.querySelector("#student-token-form")?.addEventListener("submit", async (event) => {
      event.preventDefault(); const value = app.querySelector("#student-token-input").value.trim(); if (!value) return;
      try { localStorage.setItem(STUDENT_TOKEN_KEY, value); await loadCloudAttempts(); notice = "Облачная история подключена."; renderIntro(); }
      catch (error) { localStorage.removeItem(STUDENT_TOKEN_KEY); cloudAvailable = false; notice = error.message; renderIntro(); }
    });
    app.querySelector("#start-attempt")?.addEventListener("click", () => startAttempt("all"));
    app.querySelector("#resume-attempt")?.addEventListener("click", () => resumeAttempt(incomplete.id));
    app.querySelector("#intro-review-mistakes")?.addEventListener("click", () => {
      if (!latest || !latestMistakes.length) return;
      makeAttempt(latest.questions, "review", latestMistakes, latest.questions.length, latest.id, latest.categoryId || null);
    });
    window.__andrixLearningReady = true;
    clearTimeout(window.__andrixLearningBootTimer);
  }

  function resumeAttempt(id) {
    attempt = AndrixProgress.findAttempt(id);
    if (!attempt || attempt.status !== "in_progress") return renderIntro();
    attempt.openedAtMs = Date.now();
    currentIndex = Math.min(attempt.currentIndex || 0, attempt.questions.length - 1);
    renderQuestion();
  }

  function renderQuestion() {
    if (!attempt || attempt.status !== "in_progress") return renderIntro();
    const question = getQuestion();
    if (!question) return renderIntro();
    const answeredCount = attempt.confirmedQuestionIds.length;
    const selected = attempt.selectedAnswers[question.id] || [];
    const isMulti = question.type === "multiple_choice";
    const kindLabel = { single_choice: "Один ответ", multiple_choice: "Несколько ответов", true_false: "Верно или неверно" }[question.type];
    const categoryLabel = categoryTitles[question.category] || "";
    app.innerHTML = `
      <section class="question-view">
        <div class="quiz-stage-heading">
          <span class="quiz-stage-mark" aria-hidden="true">✦</span>
          <div><p class="eyebrow">${escapeHtml(paragraph.sectionTitle || "Andrix Learning")}</p><p class="quiz-stage-name">${attempt.source === "review" ? "Повторяем и закрепляем" : assessment ? "Проверочная работа" : categoryId ? escapeHtml(categoryTitles[categoryId] || "Тренировка") : "Путешествие по истории"}</p></div>
          <span class="quiz-stage-counter">${currentIndex + 1} / ${attempt.questions.length}</span>
        </div>
        <div class="quiz-progress-row"><span>Вопрос ${currentIndex + 1} из ${attempt.questions.length}</span><span>${answeredCount} отвечено</span></div>
        <div class="progress-track" role="progressbar" aria-label="Прогресс теста" aria-valuemin="0" aria-valuemax="${attempt.questions.length}" aria-valuenow="${answeredCount}"><span style="width:${Math.round((answeredCount / attempt.questions.length) * 100)}%"></span></div>
        <p class="question-kind">${categoryLabel ? `${categoryLabel} · ` : ""}${kindLabel}${isMulti ? " · отметьте все подходящие" : ""}</p>
        <h1 class="question-title">${escapeHtml(question.text)}</h1>
        <div class="option-list">${question.options.map((option) => `
          <label class="option-card ${selected.includes(option.id) ? "is-selected" : ""}">
            <input type="${isMulti ? "checkbox" : "radio"}" name="answer" value="${escapeHtml(option.id)}" ${selected.includes(option.id) ? "checked" : ""}>
            <span>${escapeHtml(option.text)}</span>
          </label>`).join("")}</div>
        ${attempt.confirmedQuestionIds.includes(question.id) ? '<p class="answer-saved">Ответ сохранён. Его можно изменить до завершения теста.</p>' : ""}
        ${notice ? `<p class="notice" role="status">${escapeHtml(notice)}</p>` : ""}
        <div class="question-actions">
          <button class="secondary-button" id="previous-question" type="button" ${currentIndex === 0 ? "disabled" : ""}>← Назад</button>
          <button class="secondary-button" id="skip-question" type="button">Пропустить</button>
          <button class="primary-button" id="confirm-answer" type="button" ${selected.length ? "" : "disabled"}>Подтвердить</button>
          <button class="secondary-button" id="next-question" type="button">Далее →</button>
        </div>
        <nav class="question-nav" aria-label="Переход к вопросу">${attempt.questions.map((item, index) => `<button type="button" data-question-index="${index}" class="question-dot ${index === currentIndex ? "is-current" : ""} ${attempt.confirmedQuestionIds.includes(item.id) ? "is-answered" : ""}" aria-label="Вопрос ${index + 1}" aria-current="${index === currentIndex ? "step" : "false"}">${index + 1}</button>`).join("")}</nav>
        <button class="finish-link" id="finish-test" type="button">Завершить тест</button>
      </section>`;

    app.querySelectorAll('input[name="answer"]').forEach((input) => input.addEventListener("change", () => {
      if (input.type === "radio") attempt.selectedAnswers[question.id] = [input.value];
      else {
        const values = [...app.querySelectorAll('input[name="answer"]:checked')].map((item) => item.value);
        attempt.selectedAnswers[question.id] = values;
      }
      attempt.currentIndex = currentIndex;
      attempt.updatedAt = new Date().toISOString();
      save();
      renderQuestion();
    }));
    app.querySelector("#confirm-answer").addEventListener("click", () => {
      const answer = attempt.selectedAnswers[question.id] || [];
      if (!answer.length) return;
      attempt.answers[question.id] = [...answer];
      if (!attempt.confirmedQuestionIds.includes(question.id)) attempt.confirmedQuestionIds.push(question.id);
      notice = "";
      if (currentIndex < attempt.questions.length - 1) currentIndex += 1;
      attempt.currentIndex = currentIndex;
      attempt.updatedAt = new Date().toISOString();
      save();
      renderQuestion();
    });
    app.querySelector("#previous-question").addEventListener("click", () => moveTo(currentIndex - 1));
    app.querySelector("#next-question").addEventListener("click", () => moveTo(currentIndex + 1));
    app.querySelector("#skip-question").addEventListener("click", skipCurrentQuestion);
    app.querySelectorAll("[data-question-index]").forEach((button) => button.addEventListener("click", () => moveTo(Number(button.dataset.questionIndex))));
    app.querySelector("#finish-test").addEventListener("click", confirmFinish);
  }

  function moveTo(index) {
    if (index < 0 || index >= attempt.questions.length) return;
    currentIndex = index;
    attempt.currentIndex = index;
    attempt.updatedAt = new Date().toISOString();
    save();
    renderQuestion();
  }

  function skipCurrentQuestion() {
    const question = getQuestion();
    delete attempt.answers[question.id];
    delete attempt.selectedAnswers[question.id];
    attempt.confirmedQuestionIds = attempt.confirmedQuestionIds.filter((id) => id !== question.id);
    attempt.updatedAt = new Date().toISOString();
    save();
    if (currentIndex < attempt.questions.length - 1) moveTo(currentIndex + 1);
    else confirmFinish();
  }

  function confirmFinish() {
    const answered = attempt.confirmedQuestionIds.length;
    const skipped = attempt.questions.length - answered;
    if (window.confirm(`Завершить тест?\nОтвечено: ${answered}\nПропущено: ${skipped}`)) finishAttempt();
  }

  async function sendAttemptToCloud() {
    // Составную работу §§32–34 пока не отправляем:
    // её идентификатор не является paragraph_id в таблице paragraphs.
    if (assessment) return { status: "skipped" };

    const payload = {
      id: attempt.id,
      bankVersion: attempt.bankVersion || null,
      paragraphId: attempt.paragraphId,
      startedAt: attempt.startedAt,
      finishedAt: attempt.finishedAt,
      durationMs: attempt.durationMs,
      categoryId: attempt.categoryId || null,
      source: attempt.source || "full",
      parentAttemptId: attempt.parentAttemptId || null,
      questions: attempt.questions,
      answers: attempt.answers
    };

    const response = await fetch(
      "https://andrix-learning-api.ariiskii13.workers.dev/api/attempts",
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + getStudentToken() },
        body: JSON.stringify(payload)
      }
    );
    const data = await response.json();
    if (response.status === 401) throw new Error("Ученический токен не принят. Подключи его на стартовом экране.");
    if (!response.ok) throw new Error(data.error || "Ошибка облачного сохранения");
    return data;
  }

  function finishAttempt() {
    const now = Date.now();
    attempt.durationMs += Math.max(0, now - (attempt.openedAtMs || now));
    attempt.status = "completed";
    attempt.finishedAt = new Date(now).toISOString();
    attempt.updatedAt = attempt.finishedAt;
    attempt.currentIndex = currentIndex;
    save();
    renderResults();

    sendAttemptToCloud()
      .then((data) => {
        const status = app.querySelector("#cloud-sync-status");
        if (!status) return;
        status.textContent = data.status === "skipped"
          ? "Эта проверочная работа пока не синхронизируется с облаком."
          : data.status === "already_saved" || data.status === "saved"
            ? "Результат сохранён в облаке."
            : "Результат сохранён локально; облачная копия уже существует.";
      })
      .catch((error) => {
        console.error("Andrix Learning cloud sync:", error);
        const status = app.querySelector("#cloud-sync-status");
        if (status) status.textContent =
          "Не удалось сохранить в облаке. Локальная копия сохранена.";
      });
  }

  function formatDuration(milliseconds) {
    const seconds = Math.floor(milliseconds / 1000);
    const minutes = Math.floor(seconds / 60);
    return minutes ? `${minutes} мин ${seconds % 60} сек` : `${seconds} сек`;
  }

  function renderResults() {
    const result = AndrixQuizEngine.calculateResult(attempt);
    const mistakeCount = result.incorrect + result.skipped;
    const formatted = result.review.map(({ question, answer, correct }, index) => {
      const answerLabels = (ids) => ids.map((id) => question.options.find((option) => option.id === id)?.text || id).join(", ") || "Пропущен";
      return `<article class="review-card ${correct ? "review-correct" : "review-incorrect"}">
        <p class="review-number">Вопрос ${index + 1} · ${correct ? "Верно" : answer.length ? "Неверно" : "Пропущен"}</p>
        <h2>${escapeHtml(question.text)}</h2>
        <p><strong>Ваш ответ:</strong> ${escapeHtml(answerLabels(answer))}</p>
        <p><strong>Правильный ответ:</strong> ${escapeHtml(answerLabels(question.correctOptionIds))}</p>
        <p class="explanation">${escapeHtml(question.explanation || "Пояснение пока не добавлено.")}</p>
      </article>`;
    }).join("");
    app.innerHTML = `
      <section class="results-view">
        <div class="results-stage-heading"><span class="quiz-stage-mark" aria-hidden="true">✦</span><p class="eyebrow">${attempt.source === "review" ? "Работа над ошибками" : "Путешествие завершено"} · ${escapeHtml(paragraph.title)}</p></div>
        <h1>${result.percent}%</h1>
        <p id="cloud-sync-status" class="notice" role="status">Отправляем результат в облако...</p>
        <p class="result-subtitle">Правильных ответов</p>
        <div class="result-stats"><div><strong>${result.correct}</strong><span>правильно</span></div><div><strong>${result.incorrect}</strong><span>неправильно</span></div><div><strong>${result.skipped}</strong><span>пропущено</span></div><div><strong>${escapeHtml(formatDuration(attempt.durationMs))}</strong><span>затрачено</span></div></div>
        <div class="result-actions"><button id="repeat-test" class="primary-button" type="button">Повторить тест</button><button id="review-mistakes" class="primary-button review-mistakes-button" type="button" ${mistakeCount ? "" : "disabled"}>${mistakeCount ? "Работа над ошибками · " + mistakeCount : "Ошибок нет"}</button><a class="secondary-button" href="./index.html">Вернуться в каталог</a></div>
        <h2 class="review-heading">Разбор вопросов</h2>
        <div class="review-list">${formatted}</div>
      </section>`;
    app.querySelector("#repeat-test").addEventListener("click", () => {
      if (attempt.source === "review") makeAttempt(attempt.questions, "review");
      else startAttempt(attempt.questionLimit);
    });
    app.querySelector("#review-mistakes").addEventListener("click", () => {
      const mistakes = result.review
        .filter((item) => !item.correct)
        .map((item) => item.question.id);
      if (!mistakes.length) return;
      makeAttempt(attempt.questions, "review", mistakes, attempt.questions.length, attempt.id, attempt.categoryId || null);
    });
  }

  async function init() {
    if (!paragraphId) {
      app.innerHTML = '<p class="empty-state">Не указан параграф. <a href="./index.html">Открыть каталог</a>.</p>';
      return;
    }
    try {
      const [catalogResponse, questionsResponse] = await Promise.all([fetch("./data/history.json"), fetch("./data/questions.json")]);
      if (!catalogResponse.ok || !questionsResponse.ok) throw new Error("Не удалось загрузить данные каталога.");
      const [catalog, questionData] = await Promise.all([catalogResponse.json(), questionsResponse.json()]);
      if (!assessment) {
        for (const section of catalog.sections) {
          const match = section.paragraphs.find((item) => item.id === paragraphId);
          if (match) paragraph = { ...match, sectionTitle: section.title };
        }
        if (!paragraph) throw new Error("Параграф не найден в каталоге.");
      }
      if (categoryId && !categoryTitles[categoryId]) throw new Error("Неизвестная категория вопросов.");
      bankQuestions = questionData.questions;
      bankVersion = questionData.bankVersion || null;
      allQuestions = assessment
        ? questionData.questions.filter((question) => assessment.questionIds.includes(question.id))
        : questionData.questions.filter((question) => question.paragraphId === paragraphId &&
          (!categoryId || question.category === categoryId));
      if (new Set(allQuestions.map((question) => question.id)).size !== allQuestions.length) throw new Error("В JSON найдены повторяющиеся ID вопросов.");
      if (getStudentToken()) { try { await loadCloudAttempts(); } catch (cloudError) { cloudAvailable = false; notice = cloudError.message; } }
      renderIntro();
    } catch (error) {
      app.innerHTML = `<p class="notice" role="alert">${escapeHtml(error.message)} <a href="./index.html">Вернуться в каталог</a>.</p>`;
      window.__andrixLearningReady = true;
      clearTimeout(window.__andrixLearningBootTimer);
    }
  }

  init();
})();
