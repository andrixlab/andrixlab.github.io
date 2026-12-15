const corsHeaders = {
  "Access-Control-Allow-Origin": "https://andrixlab.github.io",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store"
};

const STUDENT_ID = "student-1";
const QUESTION_BANK_URL = "https://raw.githubusercontent.com/andrixlab/andrixlab.github.io/main/learning/data/questions.json";

function response(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: corsHeaders });
}

function bearer(request) {
  return request.headers.get("Authorization") || "";
}

function authorized(request, env, secretName) {
  return Boolean(env[secretName]) && bearer(request) === `Bearer ${env[secretName]}`;
}

function isCorrect(selected, correct) {
  const a = [...new Set(Array.isArray(selected) ? selected : [])].sort();
  const b = [...new Set(Array.isArray(correct) ? correct : [])].sort();
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

async function loadQuestionBank() {
  const result = await fetch(QUESTION_BANK_URL, { cf: { cacheTtl: 60, cacheEverything: true } });
  if (!result.ok) throw new Error("Question bank unavailable");
  const data = await result.json();
  if (!Array.isArray(data.questions)) throw new Error("Invalid question bank");
  return new Map(data.questions.map((question) => [question.id, question]));
}

async function getAttempts(env, includeAnswers) {
  const rows = await env.DB.prepare(`
    SELECT a.id, a.client_attempt_key, a.paragraph_id, p.title AS paragraph_title,
      a.started_at, a.completed_at, a.total_questions, a.correct_count,
      a.percent, a.status, a.category_id, a.source, a.parent_attempt_id
    FROM attempts a
    LEFT JOIN paragraphs p ON p.id = a.paragraph_id
    WHERE a.student_id = ?
    ORDER BY a.completed_at DESC
  `).bind(STUDENT_ID).all();

  const attempts = [];
  for (const row of rows.results) {
    const item = { ...row };
    if (includeAnswers) {
      const answerRows = await env.DB.prepare(`
        SELECT question_id, question_text, selected_answer, correct_answer,
          is_correct, question_type, options_snapshot
        FROM attempt_answers WHERE attempt_id = ? ORDER BY id
      `).bind(row.id).all();
      item.answers = answerRows.results;
    }
    attempts.push(item);
  }
  return attempts;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (request.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

    try {
      if (path === "/health" && request.method === "GET") {
        return response({ status: "ok" });
      }

      if (path === "/db-check" && request.method === "GET") {
        const result = await env.DB.prepare("SELECT 1 AS connection_test").first();
        return response({ status: "ok", database: "connected", result });
      }

      if (path === "/api/progress" && request.method === "GET") {
        // Общий прогресс строится только по полным тестам.
        // Категориальные тесты показываются отдельно, работа над ошибками исключается.
        const result = await env.DB.prepare(`
          SELECT paragraph_id, category_id, percent, correct_count,
            total_questions, completed_at, source
          FROM attempts
          WHERE student_id = ? AND status = 'completed'
          ORDER BY completed_at DESC
        `).bind(STUDENT_ID).all();

        const grouped = new Map();
        for (const row of result.results) {
          if (!grouped.has(row.paragraph_id)) {
            grouped.set(row.paragraph_id, {
              paragraph_id: row.paragraph_id,
              full_test: { attempts_count: 0, latest_percent: null, best_percent: null, last_completed_at: null },
              categories: {}
            });
          }
          const item = grouped.get(row.paragraph_id);
          if (row.source === "review") continue;

          const target = row.category_id
            ? (item.categories[row.category_id] ||= { attempts_count: 0, latest_percent: null, best_percent: null, last_completed_at: null })
            : item.full_test;

          target.attempts_count += 1;
          if (target.latest_percent === null) {
            target.latest_percent = row.percent;
            target.last_completed_at = row.completed_at;
          }
          target.best_percent = target.best_percent === null
            ? row.percent
            : Math.max(target.best_percent, row.percent);
        }

        return response({ progress: [...grouped.values()] });
      }

      if (path === "/api/attempts" && request.method === "POST") {
        if (!authorized(request, env, "STUDENT_TOKEN")) {
          return response({ error: "Unauthorized" }, 401);
        }

        const body = await request.json();
        const { id, paragraphId, categoryId = null, source = "full",
          parentAttemptId = null, startedAt, finishedAt, durationMs, questions, answers } = body || {};

        if (!id || !paragraphId || !Array.isArray(questions) || !questions.length ||
            !answers || typeof answers !== "object" ||
            !["full", "review"].includes(source) ||
            (categoryId !== null && !["knowledge", "terms", "chronology", "analysis"].includes(categoryId))) {
          return response({ error: "Некорректные данные попытки" }, 400);
        }

        const existing = await env.DB.prepare(
          "SELECT id FROM attempts WHERE client_attempt_key = ?"
        ).bind(id).first();
        if (existing) return response({ status: "already_saved", attemptId: existing.id });

        const bank = await loadQuestionBank();
        let correctCount = 0;
        const answerRows = [];

        for (const submitted of questions) {
          const question = bank.get(submitted?.id);
          if (!question || question.paragraphId !== paragraphId ||
              (categoryId && question.category !== categoryId)) {
            return response({ error: "Вопрос не найден в доверенном банке или не относится к указанной категории" }, 400);
          }

          const selected = Array.isArray(answers[question.id]) ? answers[question.id] : [];
          const allowedIds = new Set((question.options || []).map((option) => option.id));
          if (selected.some((optionId) => !allowedIds.has(optionId))) {
            return response({ error: "Ответ содержит неизвестный вариант" }, 400);
          }

          const right = selected.length > 0 && isCorrect(selected, question.correctOptionIds || []);
          if (right) correctCount++;

          answerRows.push({
            questionId: question.id,
            questionText: question.text,
            selected: selected.length ? JSON.stringify(selected) : null,
            correct: JSON.stringify(question.correctOptionIds || []),
            isCorrect: right ? 1 : 0,
            questionType: question.type || null,
            options: JSON.stringify(question.options || [])
          });
        }

        if (source === "review" && !parentAttemptId) {
          return response({ error: "Работа над ошибками должна ссылаться на исходную попытку" }, 400);
        }
        if (parentAttemptId) {
          const parent = await env.DB.prepare(
            "SELECT id FROM attempts WHERE (id = ? OR client_attempt_key = ?) AND student_id = ?"
          ).bind(parentAttemptId, parentAttemptId, STUDENT_ID).first();
          if (!parent) return response({ error: "Исходная попытка не найдена" }, 400);
        }

        const attemptId = crypto.randomUUID();
        const total = questions.length;
        const percent = Math.round(correctCount / total * 100);
        const completed = finishedAt || new Date().toISOString();
        const statements = [
          env.DB.prepare(`
            INSERT INTO attempts (
              id, student_id, paragraph_id, client_attempt_key, started_at,
              completed_at, total_questions, correct_count, percent, status,
              category_id, source, parent_attempt_id
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'completed', ?, ?, ?)
          `).bind(attemptId, STUDENT_ID, paragraphId, id,
            startedAt || completed, completed, total, correctCount, percent,
            categoryId, source, parentAttemptId)
        ];

        for (const answer of answerRows) {
          statements.push(env.DB.prepare(`
            INSERT INTO attempt_answers (
              attempt_id, question_id, question_text, selected_answer,
              correct_answer, is_correct, answered_at, duration_ms,
              question_type, options_snapshot
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).bind(attemptId, answer.questionId, answer.questionText,
            answer.selected, answer.correct, answer.isCorrect, completed,
            Number.isFinite(durationMs) ? Math.round(durationMs / total) : null,
            answer.questionType, answer.options));
        }

        await env.DB.batch(statements);
        return response({ status: "saved", attemptId, total, correct: correctCount, percent }, 201);
      }

      if (path === "/api/student/attempts" && request.method === "GET") {
        if (!authorized(request, env, "STUDENT_TOKEN")) {
          return response({ error: "Unauthorized" }, 401);
        }
        return response({ attempts: await getAttempts(env, true) });
      }

      if (path === "/api/parent/attempts" && request.method === "GET") {
        if (!authorized(request, env, "PARENT_TOKEN")) {
          return response({ error: "Unauthorized" }, 401);
        }
        return response({ attempts: await getAttempts(env, true) });
      }

      return response({ error: "Not found" }, 404);
    } catch (error) {
      console.error("Andrix Learning API error:", error);
      return response({ error: "Internal server error" }, 500);
    }
  }
};
