(() => {
  "use strict";
  const category = document.body.dataset.referenceCategory;
  const isDates = category === "chronology";
  const title = isDates ? "Исторические даты" : "Основные термины";
  const search = document.querySelector("#reference-search");
  const paragraphSelect = document.querySelector("#reference-paragraph");
  const summary = document.querySelector("#reference-summary");
  const root = document.querySelector("#reference-groups");
  const storageKey = `andrix-learning:reference-progress:v1:${category}`;
  let entries = [];
  let paragraphs = new Map();
  let progress = loadProgress();
  let statusFilter = "all";
  const kindLabels = {event:"Событие",period:"Период",sequence:"Последовательность",age:"Возрастной этап",duration:"Продолжительность"};

  function loadProgress() {
    try {
      const value = JSON.parse(localStorage.getItem(storageKey) || "{}");
      return value && typeof value === "object" && !Array.isArray(value) ? value : {};
    } catch { return {}; }
  }
  function saveProgress() {
    try { localStorage.setItem(storageKey, JSON.stringify(progress)); }
    catch { summary.textContent = "Браузер не разрешил сохранить прогресс. Проверь настройки хранения данных."; }
  }
  function statusOf(entry) { return progress[entry.id]?.status || "new"; }
  function counts(items = entries) {
    return items.reduce((result, entry) => {
      result[statusOf(entry)] = (result[statusOf(entry)] || 0) + 1;
      return result;
    }, {new:0,repeat:0,known:0});
  }
  function createProgressPanel() {
    const panel = document.createElement("section");
    panel.className = "reference-progress";
    panel.innerHTML = `
      <div class="reference-progress-top">
        <div><strong>Мой прогресс</strong><p class="reference-progress-caption">Отмечай карточки после самостоятельного ответа.</p></div>
        <button type="button" class="reference-reset" data-action="reset">Сбросить прогресс</button>
      </div>
      <div class="reference-progress-stats" aria-live="polite">
        <span data-count="known">Освоено: 0</span>
        <span data-count="repeat">Повторить: 0</span>
        <span data-count="new">Не проверено: 0</span>
      </div>
      <div class="reference-progress-track" role="progressbar" aria-label="Доля освоенных карточек" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span></span></div>
      <div class="reference-filters" aria-label="Фильтр карточек">
        <button type="button" data-filter="all" aria-pressed="true">Все</button>
        <button type="button" data-filter="new" aria-pressed="false">Не проверено</button>
        <button type="button" data-filter="repeat" aria-pressed="false">На повторение</button>
        <button type="button" data-filter="known" aria-pressed="false">Освоено</button>
      </div>`;
    root.before(panel);
    return panel;
  }
  const progressPanel = createProgressPanel();

  function updateProgressPanel(filteredEntries = entries) {
    const c = counts(entries);
    ["known","repeat","new"].forEach((key) => {
      const node = progressPanel.querySelector(`[data-count="${key}"]`);
      node.textContent = ({known:"Освоено",repeat:"Повторить",new:"Не проверено"})[key] + `: ${c[key]}`;
    });
    const percent = entries.length ? Math.round(c.known / entries.length * 100) : 0;
    progressPanel.querySelector(".reference-progress-track span").style.width = percent + "%";
    progressPanel.querySelector(".reference-progress-track").setAttribute("aria-valuenow", String(percent));
    progressPanel.querySelector(".reference-progress-top strong").textContent = `Мой прогресс · ${percent}% освоено`;
    const visibleCounts = counts(filteredEntries);
    const labels = {all:"Все карточки",new:"Не проверено",repeat:"На повторение",known:"Освоено"};
    summary.textContent = `${filteredEntries.length} из ${entries.length} карточек · ${labels[statusFilter]} · освоено ${c.known}, повторить ${c.repeat}, не проверено ${c.new}`;
    progressPanel.querySelectorAll("[data-filter]").forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.filter === statusFilter)));
  }

  function makeCard(entry) {
    const card = document.createElement("article");
    card.className = "reference-card";
    card.dataset.entryId = entry.id;
    const currentStatus = statusOf(entry);
    const meta = document.createElement("p");
    meta.className = "reference-card-meta";
    meta.textContent = `§${entry.paragraphNumber || "—"} · ${entry.paragraphTitle}`;
    const question = document.createElement("h3");
    question.className = "reference-card-question";
    if (isDates) {
      question.textContent = entry.kind === "sequence"
        ? "Восстанови последовательность событий"
        : entry.event;
    } else {
      question.textContent = entry.term;
    }
    const answer = document.createElement("div");
    answer.className = "reference-card-answer";
    answer.hidden = true;
    if (isDates) {
      const date = document.createElement("strong");
      date.className = "reference-card-date";
      date.textContent = entry.date || "Последовательность";
      const description = document.createElement("p");
      description.textContent = entry.event;
      answer.append(date, description);
      if (entry.details) {
        const note = document.createElement("p");
        note.className = "reference-card-note";
        note.textContent = entry.details;
        answer.append(note);
      }
    } else {
      answer.textContent = entry.definition;
    }
    const badge = document.createElement("span");
    badge.className = "reference-status";
    badge.dataset.statusBadge = "";
    badge.textContent = statusLabel(currentStatus);
    badge.dataset.status = currentStatus;
    const actions = document.createElement("div");
    actions.className = "reference-card-actions";
    const reveal = document.createElement("button");
    reveal.type = "button";
    reveal.className = "reference-reveal";
    reveal.dataset.action = "reveal";
    reveal.textContent = "Показать ответ";
    const markKnown = document.createElement("button");
    markKnown.type = "button";
    markKnown.className = "reference-mark reference-mark-known";
    markKnown.dataset.action = "known";
    markKnown.textContent = "Знаю";
    markKnown.hidden = true;
    const markRepeat = document.createElement("button");
    markRepeat.type = "button";
    markRepeat.className = "reference-mark reference-mark-repeat";
    markRepeat.dataset.action = "repeat";
    markRepeat.textContent = "Повторить";
    markRepeat.hidden = true;
    const link = document.createElement("a");
    link.className = "reference-quiz-link";
    link.href = `./quiz.html?paragraph=${encodeURIComponent(entry.paragraphId)}&category=${category}`;
    link.textContent = "Тест по параграфу →";
    actions.append(reveal, markKnown, markRepeat, link);
    card.append(meta, question, badge, answer, actions);
    return card;
  }
  function statusLabel(status) {
    return ({known:"Освоено",repeat:"Нужно повторить",new:"Ещё не проверено"})[status] || "Ещё не проверено";
  }
  function render() {
    const query = search.value.trim().toLocaleLowerCase("ru");
    const selectedParagraph = paragraphSelect.value;
    const filtered = entries.filter((entry) => {
      const paragraphMatches = !selectedParagraph || entry.paragraphId === selectedParagraph;
      const searchable = isDates ? [entry.date, entry.event, entry.details] : [entry.term, entry.definition];
      const textMatches = !query || searchable.join(" ").toLocaleLowerCase("ru").includes(query);
      const statusMatches = statusFilter === "all" || statusOf(entry) === statusFilter;
      return paragraphMatches && textMatches && statusMatches;
    });
    root.replaceChildren();
    updateProgressPanel(filtered);
    if (!filtered.length) {
      const empty = document.createElement("p");
      empty.className = "reference-empty";
      empty.textContent = "Карточек не найдено. Измени фильтр или поисковый запрос.";
      root.append(empty);
      return;
    }
    const groups = new Map();
    filtered.forEach((entry) => {
      if (!groups.has(entry.paragraphId)) groups.set(entry.paragraphId, []);
      groups.get(entry.paragraphId).push(entry);
    });
    groups.forEach((items, paragraphId) => {
      const paragraph = paragraphs.get(paragraphId) || {title:paragraphId,number:""};
      const section = document.createElement("section");
      section.className = "reference-group";
      const heading = document.createElement("h2");
      heading.textContent = `${paragraph.number ? "§" + paragraph.number + ". " : ""}${paragraph.title}`;
      const sub = document.createElement("p");
      sub.className = "reference-group-subtitle";
      sub.textContent = `${items.length} ${isDates ? "карточек по хронологии" : "терминов"}`;
      const cards = document.createElement("div");
      cards.className = "reference-cards";
      items.forEach((entry) => cards.append(makeCard(entry)));
      section.append(heading, sub, cards);
      root.append(section);
    });
  }

  progressPanel.addEventListener("click", (event) => {
    const filterButton = event.target.closest("[data-filter]");
    if (filterButton) {
      statusFilter = filterButton.dataset.filter;
      render();
      return;
    }
    if (event.target.closest('[data-action="reset"]')) {
      if (!window.confirm("Сбросить весь прогресс в этом справочнике?")) return;
      progress = {};
      saveProgress();
      render();
    }
  });
  root.addEventListener("click", (event) => {
    const button = event.target.closest("[data-action]");
    if (!button) return;
    const card = button.closest("[data-entry-id]");
    if (!card) return;
    if (button.dataset.action === "reveal") {
      card.querySelector(".reference-card-answer").hidden = false;
      card.querySelector('[data-action="reveal"]').hidden = true;
      card.querySelector('[data-action="known"]').hidden = false;
      card.querySelector('[data-action="repeat"]').hidden = false;
      return;
    }
    const id = card.dataset.entryId;
    progress[id] = {status:button.dataset.action,updatedAt:new Date().toISOString()};
    saveProgress();
    render();
  });
  search.addEventListener("input", render);
  paragraphSelect.addEventListener("change", render);

  async function init() {
    try {
      const dataFile = isDates ? "./data/timeline.json" : "./data/glossary.json";
      const [catalogResponse,dataResponse] = await Promise.all([
        fetch("./data/history.json",{cache:"no-cache"}),
        fetch(dataFile,{cache:"no-cache"})
      ]);
      if (!catalogResponse.ok || !dataResponse.ok) throw new Error("Не удалось загрузить справочные данные.");
      const [catalog,data] = await Promise.all([catalogResponse.json(),dataResponse.json()]);
      catalog.sections.forEach((section) => section.paragraphs.forEach((paragraph) => {
        paragraphs.set(paragraph.id,{...paragraph,sectionTitle:section.title});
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
      root.innerHTML = '<p class="reference-empty">Попробуйте обновить страницу.</p>';
    }
  }
  init();
})();