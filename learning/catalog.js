const catalogRoot = document.querySelector("#catalog");
const catalogStatus = document.querySelector("#catalog-status");
const searchInput = document.querySelector("#catalog-search");
let historyContent = null;
let questionContent = null;
let allAttempts = [];
let historyNotice = "";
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
  if (historyNotice) catalogStatus.textContent += ` · ${historyNotice}`;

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
      const paragraphNumber = paragraph.number ?? (20 + paragraphIndex);
      const questionCount = questionContent.questions.filter((question) => question.paragraphId === paragraph.id).length;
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
      questions.textContent = `${questionCount} вопросов в банке`;
      const status = document.createElement("span");
      status.textContent = isPriority ? "Приоритет · пройти тест" : questionCount > 0 ? "Открыть параграф →" : "Вопросы готовятся";
      if (isPriority) status.className = "paragraph-priority-label";
      meta.append(questions, status);
      card.append(artwork, paragraphTitle, meta);

      const progress = document.createElement("div");
      progress.className = "paragraph-cloud-progress";
      const summary = AndrixProgress.summarizeParagraph(allAttempts, paragraph.id);
      const fullProgress = summary.full;
      const masteryLabels = { repeat: "нужно повторить", requires_review: "требует повторения", mastered: "освоен", excellent: "отличный результат" };
      const masteryPercent = summary.masteryPercent || 0;
      const track = document.createElement("div");
      track.className = "paragraph-mastery-track";
      track.setAttribute("role", "progressbar");
      track.setAttribute("aria-label", "Прогресс освоения параграфа");
      track.setAttribute("aria-valuemin", "0");
      track.setAttribute("aria-valuemax", "100");
      track.setAttribute("aria-valuenow", String(masteryPercent));
      const fill = document.createElement("span");
      fill.style.width = masteryPercent + "%";
      track.append(fill);
      const label = document.createElement("div");
      label.className = "paragraph-mastery-label";
      label.innerHTML = `<strong>Освоение: ${masteryPercent}%</strong><span>${fullProgress.count ? masteryLabels[summary.mastery] : "по категориям"}</span>`;
      progress.append(label, track);
      if (fullProgress.count > 0) {
        const date = fullProgress.lastCompletedAt ? new Date(fullProgress.lastCompletedAt).toLocaleDateString("ru-RU") : "дата не указана";
        const detail = document.createElement("p");
        detail.textContent = `Полный тест: ${fullProgress.latestResult.percent}% · лучший: ${fullProgress.bestPercent}% · попыток: ${fullProgress.count} · ${date}`;
        progress.append(detail);
        progress.classList.add("has-results");
      } else {
        const categoryCount = summary.checkedCategories || 0;
        const detail = document.createElement("p");
        detail.textContent = categoryCount ? `Полный тест ещё не пройден · проверено категорий: ${categoryCount} из 4` : "Полный тест ещё не пройден";
        progress.append(detail);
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
        const catProgress = summary.categories[category.id];
        link.textContent = category.title + " · " + (categoryCounts[category.id] || 0) + (catProgress?.latestResult ? ` · ${catProgress.latestResult.percent}%` : "");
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
  const attempts = allAttempts
    .filter((attempt) => attempt.paragraphId === "assessment-greek-32-34" && AndrixProgress.activityType(attempt) === "assessment" && attempt.status === "completed")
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

async function loadCatalog() {
  try {
    const [catalogResponse, questionsResponse] = await Promise.all([
      fetch("./data/history.json"),
      fetch("./data/questions.json")
    ]);
    if (!catalogResponse.ok || !questionsResponse.ok) throw new Error("Не удалось загрузить данные каталога.");
    [historyContent, questionContent] = await Promise.all([catalogResponse.json(), questionsResponse.json()]);
    const history = await AndrixProgress.loadHistory(questionContent.questions, { syncPending: true });
    allAttempts = history.attempts;
    historyNotice = history.error || "";
    renderCatalog();
    renderAssessmentProgress();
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
