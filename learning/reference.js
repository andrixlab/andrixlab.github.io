(() => {
  const category = document.body.dataset.referenceCategory;
  const isDates = category === "chronology";
  const title = isDates ? "Исторические даты" : "Основные термины";
  const search = document.querySelector("#reference-search");
  const paragraphSelect = document.querySelector("#reference-paragraph");
  const summary = document.querySelector("#reference-summary");
  const root = document.querySelector("#reference-groups");
  let entries = [];
  let paragraphs = new Map();

  function correctText(question) {
    return question.options
      .filter((option) => question.correctOptionIds.includes(option.id))
      .map((option) => option.text)
      .join("; ");
  }

  function render() {
    const query = search.value.trim().toLocaleLowerCase("ru");
    const selectedParagraph = paragraphSelect.value;
    const filtered = entries.filter((entry) => {
      const paragraphMatches = !selectedParagraph || entry.paragraphId === selectedParagraph;
      const textMatches = !query || (entry.text + " " + entry.answer + " " + entry.explanation).toLocaleLowerCase("ru").includes(query);
      return paragraphMatches && textMatches;
    });
    root.replaceChildren();
    if (!filtered.length) {
      root.innerHTML = '<p class="reference-empty">Ничего не найдено. Измени поисковый запрос или выбери другой параграф.</p>';
      summary.textContent = "Совпадений нет";
      return;
    }
    const groups = new Map();
    filtered.forEach((entry) => {
      if (!groups.has(entry.paragraphId)) groups.set(entry.paragraphId, []);
      groups.get(entry.paragraphId).push(entry);
    });
    summary.textContent = `${filtered.length} карточек · ${groups.size} параграфов`;
    groups.forEach((items, paragraphId) => {
      const paragraph = paragraphs.get(paragraphId) || { title: paragraphId, number: "" };
      const section = document.createElement("section");
      section.className = "reference-group";
      const heading = document.createElement("h2");
      heading.textContent = `${paragraph.number ? "§" + paragraph.number + ". " : ""}${paragraph.title}`;
      const sub = document.createElement("p");
      sub.className = "reference-group-subtitle";
      sub.textContent = `${items.length} ${isDates ? "вопросов по датам" : "терминов и понятий"}`;
      const cards = document.createElement("div");
      cards.className = "reference-cards";
      items.forEach((entry) => {
        const card = document.createElement("article");
        card.className = "reference-card";
        const question = document.createElement("p");
        question.className = "reference-card-question";
        question.textContent = entry.text;
        const answer = document.createElement("p");
        answer.className = "reference-card-answer";
        answer.hidden = true;
        answer.textContent = entry.answer + (entry.explanation ? " " + entry.explanation : "");
        const actions = document.createElement("div");
        actions.className = "reference-card-actions";
        const reveal = document.createElement("button");
        reveal.type = "button";
        reveal.className = "reference-reveal";
        reveal.textContent = "Показать ответ";
        reveal.setAttribute("aria-expanded", "false");
        reveal.addEventListener("click", () => {
          answer.hidden = !answer.hidden;
          reveal.textContent = answer.hidden ? "Показать ответ" : "Скрыть ответ";
          reveal.setAttribute("aria-expanded", String(!answer.hidden));
        });
        const quiz = document.createElement("a");
        quiz.className = "reference-quiz-link";
        quiz.href = `./quiz.html?paragraph=${encodeURIComponent(paragraphId)}&category=${category}`;
        quiz.textContent = "Пройти тест по параграфу →";
        actions.append(reveal, quiz);
        card.append(question, answer, actions);
        cards.append(card);
      });
      section.append(heading, sub, cards);
      root.append(section);
    });
  }

  async function init() {
    try {
      const [catalogResponse, questionsResponse] = await Promise.all([
        fetch("./data/history.json", { cache: "no-cache" }),
        fetch("./data/questions.json", { cache: "no-cache" })
      ]);
      if (!catalogResponse.ok || !questionsResponse.ok) throw new Error("Не удалось загрузить справочные данные.");
      const [catalog, bank] = await Promise.all([catalogResponse.json(), questionsResponse.json()]);
      catalog.sections.forEach((section) => section.paragraphs.forEach((paragraph) => {
        paragraphs.set(paragraph.id, { ...paragraph, sectionTitle: section.title });
        const option = document.createElement("option");
        option.value = paragraph.id;
        option.textContent = `${section.title} · §${paragraph.number}. ${paragraph.title}`;
        paragraphSelect.append(option);
      }));
      entries = bank.questions.filter((question) => question.category === category).map((question) => ({
        id: question.id,
        paragraphId: question.paragraphId,
        text: question.text,
        answer: correctText(question),
        explanation: question.explanation || ""
      })).filter((entry) => paragraphs.has(entry.paragraphId));
      if (!entries.length) throw new Error("В банке пока нет материалов для этого раздела.");
      render();
    } catch (error) {
      summary.textContent = error.message || `Не удалось загрузить раздел «${title}».`;
      root.innerHTML = '<p class="reference-empty">Попробуйте обновить страницу.</p>';
    }
  }
  search.addEventListener("input", render);
  paragraphSelect.addEventListener("change", render);
  init();
})();