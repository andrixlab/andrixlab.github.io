(() => {
  "use strict";
  const category = document.body.dataset.referenceCategory;
  const isDates = category === "chronology";
  const search = document.querySelector("#reference-search");
  const paragraphSelect = document.querySelector("#reference-paragraph");
  const summary = document.querySelector("#reference-summary");
  const root = document.querySelector("#reference-groups");
  let entries = [];

  function render() {
    const query = search.value.trim().toLocaleLowerCase("ru");
    const selectedParagraph = paragraphSelect.value;
    const filtered = entries.filter((entry) => {
      const paragraphMatches = !selectedParagraph || entry.paragraphId === selectedParagraph;
      const searchable = isDates ? [entry.date, entry.event] : [entry.term, entry.definition];
      return paragraphMatches && (!query || searchable.join(" ").toLocaleLowerCase("ru").includes(query));
    });
    root.replaceChildren();
    summary.textContent = `Записей: ${filtered.length}${selectedParagraph ? " · выбран параграф" : ""}`;
    if (!filtered.length) {
      const empty = document.createElement("p");
      empty.className = "reference-empty";
      empty.textContent = "Записей не найдено. Измени поисковый запрос или параграф.";
      root.append(empty);
      return;
    }
    const list = document.createElement("ol");
    list.className = "reference-list";
    filtered.forEach((entry) => {
      const item = document.createElement("li");
      item.className = "reference-list-item";
      const heading = document.createElement("strong");
      const description = document.createElement("p");
      if (isDates) {
        heading.textContent = entry.date;
        description.textContent = entry.event;
      } else {
        heading.textContent = entry.term;
        description.textContent = entry.definition;
      }
      item.append(heading, description);
      list.append(item);
    });
    root.append(list);
  }

  async function init() {
    try {
      const dataFile = isDates ? "./data/timeline.json" : "./data/glossary.json";
      const [catalogResponse, dataResponse] = await Promise.all([
        fetch("./data/history.json", {cache:"no-cache"}),
        fetch(dataFile, {cache:"no-cache"})
      ]);
      if (!catalogResponse.ok || !dataResponse.ok) throw new Error("Не удалось загрузить справочные данные.");
      const [catalog, data] = await Promise.all([catalogResponse.json(), dataResponse.json()]);
      catalog.sections.forEach((section) => section.paragraphs.forEach((paragraph) => {
        const option = document.createElement("option");
        option.value = paragraph.id;
        option.textContent = `${section.title} · §${paragraph.number}. ${paragraph.title}`;
        paragraphSelect.append(option);
      }));
      if (isDates) {
        // В хронологический список включаем только события и исторические периоды с датировкой.
        // Возрастные этапы, длительности и последовательности без единой даты сюда не входят.
        const seen = new Set();
        entries = data.entries
          .filter((entry) => ["event", "period"].includes(entry.kind) && entry.date && Number.isFinite(entry.sortKey))
          .filter((entry) => {
            const normalizedEvent = entry.event.toLocaleLowerCase("ru").replace(/\\s*\\([^)]*\\)/g, "").replace(/\\s+/g, " ").trim();
            const key = `${entry.date.toLocaleLowerCase("ru")}|${normalizedEvent}`;
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
          })
          .sort((a, b) => a.sortKey - b.sortKey || a.date.localeCompare(b.date, "ru") || a.event.localeCompare(b.event, "ru"));
      } else {
        entries = data.entries.slice().sort((a, b) => a.term.localeCompare(b.term, "ru", {sensitivity:"base"}));
      }
      if (!entries.length) throw new Error("В справочнике пока нет записей.");
      render();
    } catch (error) {
      summary.textContent = error.message || "Не удалось загрузить справочник.";
      root.innerHTML = '<p class="reference-empty">Попробуйте обновить страницу.</p>';
    }
  }
  search.addEventListener("input", render);
  paragraphSelect.addEventListener("change", render);
  init();
})();