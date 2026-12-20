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
  const kindLabels = {event:"Событие",period:"Период",sequence:"Последовательность",age:"Возрастной этап",duration:"Продолжительность"};

  function makeCard(entry) {
    const card = document.createElement("article");
    card.className = "reference-card";
    const eyebrow = document.createElement("p");
    eyebrow.className = "reference-card-meta";
    eyebrow.textContent = `§${entry.paragraphNumber || "—"} · ${entry.paragraphTitle}`;
    const heading = document.createElement("h3");
    heading.className = isDates ? "reference-card-date" : "reference-card-term";
    heading.textContent = isDates ? (entry.date || "Хронологическая последовательность") : entry.term;
    const description = document.createElement("p");
    description.className = "reference-card-description";
    description.textContent = isDates ? entry.event : entry.definition;
    card.append(eyebrow, heading, description);
    if (isDates && entry.kind) {
      const badge = document.createElement("span");
      badge.className = "reference-kind-badge";
      badge.textContent = kindLabels[entry.kind] || "Хронология";
      card.append(badge);
    }
    if (isDates && entry.details) {
      const note = document.createElement("p");
      note.className = "reference-card-note";
      note.textContent = entry.details;
      card.append(note);
    }
    const link = document.createElement("a");
    link.className = "reference-quiz-link";
    link.href = `./quiz.html?paragraph=${encodeURIComponent(entry.paragraphId)}&category=${category}`;
    link.textContent = "Тренировка по параграфу →";
    card.append(link);
    return card;
  }

  function render() {
    const query = search.value.trim().toLocaleLowerCase("ru");
    const selectedParagraph = paragraphSelect.value;
    const filtered = entries.filter((entry) => {
      const paragraphMatches = !selectedParagraph || entry.paragraphId === selectedParagraph;
      const searchable = isDates
        ? [entry.date, entry.event, entry.details]
        : [entry.term, entry.definition];
      return paragraphMatches && (!query || searchable.join(" ").toLocaleLowerCase("ru").includes(query));
    });
    root.replaceChildren();
    if (!filtered.length) {
      const empty = document.createElement("p");
      empty.className = "reference-empty";
      empty.textContent = "Ничего не найдено. Измени поисковый запрос или выбери другой параграф.";
      root.append(empty);
      summary.textContent = "Совпадений нет";
      return;
    }
    const groups = new Map();
    filtered.forEach((entry) => {
      if (!groups.has(entry.paragraphId)) groups.set(entry.paragraphId, []);
      groups.get(entry.paragraphId).push(entry);
    });
    summary.textContent = `${filtered.length} ${isDates ? "хронологических записей" : "терминов"} · ${groups.size} параграфов`;
    groups.forEach((items, paragraphId) => {
      const paragraph = paragraphs.get(paragraphId) || { title: paragraphId, number: "" };
      const section = document.createElement("section");
      section.className = "reference-group";
      const heading = document.createElement("h2");
      heading.textContent = `${paragraph.number ? "§" + paragraph.number + ". " : ""}${paragraph.title}`;
      const sub = document.createElement("p");
      sub.className = "reference-group-subtitle";
      sub.textContent = `${items.length} ${isDates ? "записей хронологии" : "понятий"}`;
      const cards = document.createElement("div");
      cards.className = "reference-cards";
      items.forEach((entry) => cards.append(makeCard(entry)));
      section.append(heading, sub, cards);
      root.append(section);
    });
  }

  async function init() {
    try {
      const dataFile = isDates ? "./data/timeline.json" : "./data/glossary.json";
      const [catalogResponse, dataResponse] = await Promise.all([
        fetch("./data/history.json", { cache: "no-cache" }),
        fetch(dataFile, { cache: "no-cache" })
      ]);
      if (!catalogResponse.ok || !dataResponse.ok) throw new Error("Не удалось загрузить справочные данные.");
      const [catalog, data] = await Promise.all([catalogResponse.json(), dataResponse.json()]);
      catalog.sections.forEach((section) => section.paragraphs.forEach((paragraph) => {
        paragraphs.set(paragraph.id, { ...paragraph, sectionTitle: section.title });
        const option = document.createElement("option");
        option.value = paragraph.id;
        option.textContent = `${section.title} · §${paragraph.number}. ${paragraph.title}`;
        paragraphSelect.append(option);
      }));
      entries = data.entries.filter((entry) => paragraphs.has(entry.paragraphId));
      if (!entries.length) throw new Error(`В справочнике «${title}» пока нет записей.`);
      render();
    } catch (error) {
      summary.textContent = error.message || `Не удалось загрузить раздел «${title}».`;
      const empty = document.createElement("p");
      empty.className = "reference-empty";
      empty.textContent = "Попробуйте обновить страницу.";
      root.replaceChildren(empty);
    }
  }
  search.addEventListener("input", render);
  paragraphSelect.addEventListener("change", render);
  init();
})();