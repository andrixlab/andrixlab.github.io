(function (root) {
  "use strict";

  function shuffle(items, random = Math.random) {
    const result = [...items];
    for (let index = result.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(random() * (index + 1));
      [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
    }
    return result;
  }

  function validateQuestion(question) {
    if (!question.id || !question.text || !["single_choice", "multiple_choice", "true_false"].includes(question.type)) {
      throw new Error(`Вопрос ${question.id || "без ID"}: проверьте ID, текст и тип.`);
    }
    if (!Array.isArray(question.options) || question.options.length < 2) throw new Error(`Вопрос ${question.id}: нужно не менее двух вариантов.`);
    const optionIds = question.options.map((option) => option.id);
    if (new Set(optionIds).size !== optionIds.length) throw new Error(`Вопрос ${question.id}: ID вариантов должны быть уникальны.`);
    if (question.type === "true_false" && optionIds.length !== 2) {
      throw new Error(`Вопрос ${question.id}: true_false должен содержать ровно два варианта.`);
    }
    if (!Array.isArray(question.correctOptionIds) || question.correctOptionIds.length === 0 || question.correctOptionIds.some((id) => !optionIds.includes(id))) {
      throw new Error(`Вопрос ${question.id}: проверьте correctOptionIds.`);
    }
    if (question.type !== "multiple_choice" && question.correctOptionIds.length !== 1) {
      throw new Error(`Вопрос ${question.id}: у этого типа должен быть один правильный ответ.`);
    }
    return true;
  }

  function buildAttempt(questions, paragraphId, requestedCount = "all", random = Math.random) {
    const available = questions.filter((question) => question.paragraphId === paragraphId);
    if (new Set(available.map((question) => question.id)).size !== available.length) throw new Error("ID вопросов должны быть уникальны в параграфе.");
    available.forEach(validateQuestion);
    const limit = requestedCount === "all" ? available.length : Math.max(0, Number(requestedCount) || 0);
    return shuffle(available, random).slice(0, limit).map((question) => ({
      ...JSON.parse(JSON.stringify(question)),
      options: shuffle(question.options, random)
    }));
  }

  function isCorrect(question, selectedOptionIds = []) {
    const selected = new Set(selectedOptionIds);
    const expected = new Set(question.correctOptionIds);
    return selected.size === expected.size && [...expected].every((id) => selected.has(id));
  }

  function calculateResult(attempt) {
    const total = attempt.questions.length;
    let correct = 0;
    let incorrect = 0;
    let skipped = 0;
    const review = attempt.questions.map((question) => {
      const answer = attempt.answers[question.id] || [];
      const answered = answer.length > 0;
      const right = answered && isCorrect(question, answer);
      if (!answered) skipped += 1;
      else if (right) correct += 1;
      else incorrect += 1;
      return { question, answer, correct: right };
    });
    return { total, correct, incorrect, skipped, percent: total ? Math.round((correct / total) * 100) : 0, review };
  }

  root.AndrixQuizEngine = { shuffle, validateQuestion, buildAttempt, isCorrect, calculateResult };
})(typeof globalThis !== "undefined" ? globalThis : window);
