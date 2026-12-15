const catalogRoot = document.querySelector("#catalog");
const catalogStatus = document.querySelector("#catalog-status");
const searchInput = document.querySelector("#catalog-search");
let historyContent = null;
let questionContent = null;
let cloudProgress = new Map();
let cloudProgressAvailable = false;
const PROGRESS_API_URL = "https://andrix-learning-api.ariiskii13.workers.dev/api/progress";

function getLocalAttempts(paragraphId) {
  if (!window.AndrixProgress) return [];
  return AndrixProgress.completedFor(paragraphId)
    .map((attempt) => ({
      ...attempt,
      result: AndrixQuizEngine.calculateResult(attempt)
    }))
    .sort((a, b) => new Date(b.finishedAt) - new Date(a.finishedAt));
}
const learningCategories = [{"id":"knowledge","title":"Основные знания"},{"id":"terms","title":"Термины"},{"id":"chronology","title":"Даты и хронология"},{"id":"analysis","title":"Источники и анализ"}];
const paragraphArtwork = {
  "ancient-greece-civilization": "greek-palace.jpg",
  "ancient-greece-religion": "greek-amphora.jpg",
  "homer-poems": "greek-amphora.jpg",
  "greek-polis": "greek-palace.jpg",
  "greek-colonization": "greek-ship.jpg",
  "north-black-sea": "greek-ship.jpg",
  "ancient-athens": "greek-palace.jpg",
  "ancient-sparta": "greek-torch.jpg",
  "greco-persian-wars": "greek-ship.jpg",
  "athenian-democracy": "greek-owl.jpg",
  "greek-culture": "greek-amphora.jpg",
  "greek-daily-life": "greek-amphora.jpg",
  "greek-science": "greek-owl.jpg",
  "greek-theatre": "greek-theatre.jpg",
  "olympic-games": "greek-torch.jpg"
};


function renderCatalog(query = "") {
  const normalizedQuery = query.trim().toLocaleLowerCase("ru");
  const sections = historyContent.sections.map((section) => {
    const sectionMatches = section.title.toLocaleLowerCase("ru").includes(normalizedQuery);
    const paragraphs = section.paragraphs.filter((paragraph) => (
      sectionMatches || paragraph.title.toLocaleLowerCase("ru").includes(normalizedQuery)
    ));
    return { ...section, paragraphs };
  }).filter((section) => section.paragraphs.length > 0);

  catalogRoot.replaceChildren();

  if (sections.length === 0) {
    catalogRoot.innerHTML = '<p class="empty-state">Ничего не найдено. Попробуйте изменить запрос.</p>';
    catalogStatus.textContent = "Совпадений нет";
    return;
  }

  const totalParagraphs = sections.reduce((sum, section) => sum + section.paragraphs.length, 0);
  catalogStatus.textContent = `${sections.length} ${sections.length === 1 ? "раздел" : "раздела"} · ${totalParagraphs} параграфов`;

  sections.forEach((section) => {
    const sectionCard = document.createElement("section");
    sectionCard.className = "section-card";
    sectionCard.setAttribute("aria-labelledby", `section-${section.id}`);

    const heading = document.createElement("div");
    heading.className = "section-heading";
    const title = document.createElement("h2");
    title.id = `section-${section.id}`;
    title.textContent = section.title;
    const count = document.createElement("span");
    count.className = "section-count";
    count.textContent = `${section.paragraphs.length} параграфа`;
    heading.append(title, count);

    const paragraphList = document.createElement("div");
    paragraphList.className = "paragraph-list";
    section.paragraphs.forEach((paragraph, paragraphIndex) => {
      const paragraphNumber = 20 + paragraphIndex;
      const isPriority = ["greek-science", "greek-theatre", "olympic-games"].includes(paragraph.id);
      const card = document.createElement("article");
      card.className = `paragraph-card${isPriority ? " paragraph-card-priority" : ""}`;
      card.id = `paragraph-${paragraph.id}`;
      const artwork = document.createElement("img");
      artwork.className = "paragraph-artwork";
      artwork.src = `./assets/${paragraphArtwork[paragraph.id] || "greek-palace.jpg"}`;
      artwork.alt = "";
      artwork.loading = "lazy";
      const paragraphTitle = document.createElement("h3");
      const paragraphLink = document.createElement("a");
      paragraphLink.className = "paragraph-link";
      paragraphLink.href = `./quiz.html?paragraph=${encodeURIComponent(paragraph.id)}`;
      paragraphLink.textContent = `§${paragraphNumber}. ${paragraph.title}`;
      paragraphTitle.append(paragraphLink);
      const meta = document.createElement("div");
      meta.className = "paragraph-meta";
      const questions = document.createElement("span");
      questions.textContent = `${paragraph.questionCount} вопросов в банке`;
      const status = document.createElement("span");
      status.textContent = isPriority ? "Приоритет · пройти тест" : paragraph.questionCount > 0 ? "Открыть параграф →" : "Вопросы готовятся";
      if (isPriority) status.className = "paragraph-priority-label";
      meta.append(questions, status);
      card.append(artwork, paragraphTitle, meta);

      const progress = document.createElement("div");
      progress.className = "paragraph-cloud-progress";
      const cloud = cloudProgress.get(paragraph.id);
      const localAttempts = getLocalAttempts(paragraph.id);
      const fullProgress = cloud?.full_test;
      const localFullAttempts = localAttempts.filter((attempt) =>
        !attempt.categoryId && attempt.source !== "review"
      );
      if (fullProgress?.attempts_count > 0) {
        const date = fullProgress.last_completed_at
          ? new Date(fullProgress.last_completed_at).toLocaleDateString("ru-RU")
          : "дата не указана";
        progress.textContent = `Полный тест: ${fullProgress.latest_percent}% · лучший: ${fullProgress.best_percent}% · попыток: ${fullProgress.attempts_count} · ${date}`;
        progress.classList.add("has-results");
      } else if (localFullAttempts.length) {
        const latest = localFullAttempts[0];
        const best = Math.max(...localFullAttempts.map((attempt) => attempt.result.percent));
        progress.textContent = `Полный тест: ${latest.result.percent}% · лучший: ${best}% · локальных попыток: ${localFullAttempts.length}`;
        progress.classList.add("has-results");
      } else if (cloudProgressAvailable) {
        const categoryCount = Object.values(cloud?.categories || {}).filter((item) => item.attempts_count > 0).length;
        progress.textContent = categoryCount
          ? `Полный тест ещё не пройден · проверено категорий: ${categoryCount} из 4`
          : "Полный тест ещё не пройден";
      } else {
        progress.textContent = "Облачная статистика временно недоступна";
      }
      card.append(progress);

      const categoryCounts = Object.fromEntries(learningCategories.map((category) => [
        category.id,
        questionContent.questions.filter((question) => question.paragraphId === paragraph.id && question.category === category.id).length
      ]));
      const categoryNav = document.createElement("div");
      categoryNav.className = "category-nav";
      const fullTest = document.createElement("a");
      fullTest.className = "category-link category-link-full";
      fullTest.href = "./quiz.html?paragraph=" + encodeURIComponent(paragraph.id);
      fullTest.textContent = "Полный тест";
      categoryNav.append(fullTest);
      learningCategories.forEach((category) => {
        const link = document.createElement("a");
        link.className = "category-link";
        link.href = "./quiz.html?paragraph=" + encodeURIComponent(paragraph.id) + "&category=" + category.id;
        link.textContent = category.title + " · " + (categoryCounts[category.id] || 0);
        if (!categoryCounts[category.id]) {
          link.classList.add("is-disabled");
          link.setAttribute("aria-disabled", "true");
          link.removeAttribute("href");
        }
        categoryNav.append(link);
      });
      card.append(categoryNav);
      paragraphList.append(card);
    });

    sectionCard.append(heading, paragraphList);
    catalogRoot.append(sectionCard);
  });
}

function renderAssessmentProgress() {
  const target = document.querySelector("#assessment-progress");
  if (!target || !window.AndrixProgress) return;
  const attempts = AndrixProgress.readProgress().attempts
    .filter((attempt) => attempt.paragraphId === "assessment-greek-32-34" && attempt.status === "completed")
    .sort((a, b) => b.finishedAt.localeCompare(a.finishedAt));
  if (!attempts.length) {
    target.textContent = "Попытки ещё не выполнялись";
    return;
  }
  const latest = attempts[0];
  const result = AndrixQuizEngine.calculateResult(latest);
  const date = new Date(latest.finishedAt).toLocaleString("ru-RU", { dateStyle: "short", timeStyle: "short" });
  target.textContent = `Последний результат: ${result.correct}/${result.total} (${result.percent}%) · ${date} · попыток: ${attempts.length}`;
}

async function loadCloudProgress() {
  try {
    const response = await fetch(PROGRESS_API_URL, { method: "GET", cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    const rows = Array.isArray(data.progress) ? data.progress : [];
    cloudProgress = new Map(rows.map((row) => [row.paragraph_id, row]));
    cloudProgressAvailable = true;
  } catch (error) {
    console.warn("Andrix Learning public progress:", error);
    cloudProgressAvailable = false;
  }
}

async function loadCatalog() {
  try {
    const [catalogResponse, questionsResponse] = await Promise.all([
      fetch("./data/history.json"),
      fetch("./data/questions.json")
    ]);
    if (!catalogResponse.ok || !questionsResponse.ok) throw new Error("Не удалось загрузить данные каталога.");
    [historyContent, questionContent] = await Promise.all([catalogResponse.json(), questionsResponse.json()]);
    await loadCloudProgress();
    renderCatalog();
    catalogRoot.setAttribute("aria-busy", "false");
  } catch (error) {
    catalogStatus.textContent = "Не удалось загрузить каталог. Обновите страницу или проверьте подключение.";
    catalogRoot.setAttribute("aria-busy", "false");
  }
}

searchInput.addEventListener("input", () => {
  if (historyContent) renderCatalog(searchInput.value);
});

loadCatalog();
renderAssessmentProgress();
