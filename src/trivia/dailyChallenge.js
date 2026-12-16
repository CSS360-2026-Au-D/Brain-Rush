import { db } from "../xp/xpStorage";
import { awardXP } from "../xp/xpManager";
import { checkAnswer } from "./challenge.js";
import { questionBank } from "./questionBank.js";
import { getInterest } from "./interests.js";
import { generateQuestions } from "./aiQuestions.js";

const XP_PER_CORRECT = 10;

db.exec(`
    CREATE TABLE IF NOT EXISTS daily_challenges (
        server_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        day TEXT NOT NULL,
        question_ids TEXT NOT NULL,
        answered INTEGER NOT NULL DEFAULT 0,
        history TEXT NOT NULL,
        PRIMARY KEY (server_id, user_id)
    );
`);

// Existing v2.0 rows continue to reference the local question bank.
if (!db.pragma("table_info(daily_challenges)").some(column => column.name === "generated")) {
    db.exec("ALTER TABLE daily_challenges ADD COLUMN generated TEXT");
}

function questionsFor(state) {
    return state.generated ? JSON.parse(state.generated) : questionBank;
}

function todayUTC() {
    return new Date().toISOString().slice(0, 10);
}

function readState(serverId, userId) {
    return db.prepare(`
        SELECT * FROM daily_challenges
        WHERE server_id = ? AND user_id = ?
    `).get(serverId, userId);
}

export function dailyStatus(serverId, userId) {
    const state = readState(serverId, userId);
    if (!state || state.day !== todayUTC()) return null;
    const ids = JSON.parse(state.question_ids);
    const topic = questionsFor(state).find(question => question.id === ids[0]).topic;
    return { topic, answered: state.answered, total: ids.length };
}

function displayProgress(state) {
    const ids = JSON.parse(state.question_ids);

    if (state.answered >= ids.length) {
        return {
            complete: true,
            answered: state.answered,
            total: ids.length
        };
    }

    const item = questionsFor(state).find(
        question => question.id === ids[state.answered]
    );

    return {
        complete: false,
        answered: state.answered,
        total: ids.length,
        question: {
            generated: Boolean(state.generated),
            id: item.id,
            question: item.question,
            options: [...item.options],
            difficulty: item.difficulty,
            topic: item.topic
        }
    };
}

const startTransaction = db.transaction((serverId, userId, day, generated) => {
    const state = readState(serverId, userId);
    if (state?.day === day) return displayProgress(state);
    const ids = generated.map(question => question.id);
    db.prepare(`
        INSERT INTO daily_challenges
            (server_id, user_id, day, question_ids, answered, history, generated)
        VALUES (?, ?, ?, ?, 0, '[]', ?)
        ON CONFLICT(server_id, user_id) DO UPDATE SET
            day = excluded.day,
            question_ids = excluded.question_ids,
            answered = 0,
            generated = excluded.generated
    `).run(
        serverId,
        userId,
        day,
        JSON.stringify(ids),
        JSON.stringify(generated)
    );

    return displayProgress(readState(serverId, userId));
});

// Coalesce simultaneous starts for one player, even if the second command changes topic.
const pending = new Map();
export async function startDailyChallenge(serverId, userId, requestedTopic) {
    const day = todayUTC();
    const state = readState(serverId, userId);
    if (state?.day === day) return displayProgress(state);
    const key = JSON.stringify([serverId, userId, day]);
    if (pending.has(key)) return pending.get(key);
    const topic = requestedTopic ?? getInterest(serverId, userId);
    const request = generateQuestions(topic, day)
        .catch(() => null)
        .then(batch => {
            if (!batch || todayUTC() !== day) return null;
            return startTransaction.immediate(serverId, userId, day, batch);
        })
        .finally(() => pending.delete(key));
    pending.set(key, request);
    return request;
}

const answerTransaction = db.transaction(
    (serverId, userId, questionId, optionIndex) => {
        const state = readState(serverId, userId);

        if (!state || state.day !== todayUTC()) {
            throw new Error("Start today's challenge with !daily.");
        }

        const ids = JSON.parse(state.question_ids);

        if (state.answered >= ids.length) {
            throw new Error("You finished today's five questions!");
        }

        // Reject answers from old prompts or already answered questions.
        if (ids[state.answered] !== questionId) {
            throw new Error("That question is no longer active.");
        }

        const result = checkAnswer(questionId, optionIndex, questionsFor(state));

        const xpResult = result.correct
            ? awardXP(serverId, userId, XP_PER_CORRECT)
            : null;

        db.prepare(`
            UPDATE daily_challenges
            SET answered = answered + 1
            WHERE server_id = ? AND user_id = ?
        `).run(serverId, userId);

        return {
            ...result,
            xpAwarded: result.correct ? XP_PER_CORRECT : 0,
            xpResult,
            progress: displayProgress(readState(serverId, userId))
        };
    }
);

export function answerDailyQuestion(
    serverId,
    userId,
    questionId,
    optionIndex
) {
    return answerTransaction.immediate(
        serverId,
        userId,
        questionId,
        optionIndex
    );
}
