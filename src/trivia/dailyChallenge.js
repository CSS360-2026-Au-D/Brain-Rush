import { EventEmitter } from "node:events";
import { db } from "../xp/xpStorage";
import { awardXP } from "../xp/xpManager";
import { checkAnswer } from "./challenge.js";
import { questionBank } from "./questionBank.js";
import { getPreferences, saveInterest } from "./interests.js";
import { generateQuestions } from "./aiQuestions.js";

const XP_BY_DIFFICULTY = {
    easy: 5,
    medium: 7,
    hard: 10
};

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

export const QUESTION_SECONDS = 25;
export const questionEvents = new EventEmitter();

const columns = db.pragma("table_info(daily_challenges)");
for (const [name, type] of Object.entries({
    generated: "TEXT", deadline: "INTEGER", message_id: "TEXT", feedback: "TEXT"
})) {
    if (!columns.some(column => column.name === name)) {
        db.exec(`ALTER TABLE daily_challenges ADD COLUMN ${name} ${type}`);
    }
}

// Existing v2.0 rows continue to reference the local question bank.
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

function advance(serverId, userId) {
    db.prepare(`UPDATE daily_challenges SET answered = answered + 1,
        deadline = NULL, message_id = NULL, feedback = NULL
        WHERE server_id = ? AND user_id = ?`).run(serverId, userId);
    return displayProgress(readState(serverId, userId));
}

function matches(state, progress) {
    return state?.day === progress.day && state.deadline === progress.deadline &&
        JSON.parse(state.question_ids)[state.answered] === progress.question.id;
}

export function isCurrent(serverId, userId, progress) {
    return progress.day === todayUTC() && matches(readState(serverId, userId), progress);
}

const present = db.transaction((serverId, userId, progress, messageId, feedback) => {
    if (progress.deadline !== null || !isCurrent(serverId, userId, progress)) return null;
    db.prepare(`UPDATE daily_challenges SET deadline = ?, message_id = ?, feedback = ?
        WHERE server_id = ? AND user_id = ?`).run(
        Date.now() + QUESTION_SECONDS * 1000, messageId ?? null, feedback, serverId, userId
    );
    return displayProgress(readState(serverId, userId));
});

export function markPresented(serverId, userId, progress, messageId, feedback = "") {
    return present.immediate(serverId, userId, progress, messageId, feedback);
}

export function activeQuestions() {
    return db.prepare(`SELECT * FROM daily_challenges WHERE deadline IS NOT NULL
        ORDER BY deadline`).all().map(state => ({
        serverId: state.server_id, userId: state.user_id, progress: displayProgress(state)
    }));
}

const expire = db.transaction((serverId, userId, progress) => {
    if (!progress.deadline || Date.now() < progress.deadline ||
        !matches(readState(serverId, userId), progress)) return false;
    advance(serverId, userId);
    return true;
});

export function expireQuestion(serverId, userId, progress) {
    if (!expire.immediate(serverId, userId, progress)) return false;
    questionEvents.emit("expired", serverId, userId, progress);
    return true;
}

// Reconcile overdue prompts even when the event loop delayed the timeout.
function currentState(serverId, userId) {
    const state = readState(serverId, userId);
    if (state?.deadline && Date.now() >= state.deadline) {
        expireQuestion(serverId, userId, displayProgress(state));
        return readState(serverId, userId);
    }
    return state;
}

export function dailyStatus(serverId, userId) {
    const state = currentState(serverId, userId);
    if (!state || state.day !== todayUTC()) return null;
    const ids = JSON.parse(state.question_ids);
    const topic = questionsFor(state).find(question => question.id === ids[Math.min(state.answered, ids.length - 1)]).topic;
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
        day: state.day,
        deadline: state.deadline,
        messageId: state.message_id,
        feedback: state.feedback ?? "",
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

const startTransaction = db.transaction((serverId, userId, day, generated, newInterest) => {
    const state = readState(serverId, userId);
    if (newInterest) saveInterest(serverId, userId, newInterest, generated[0].difficulty);
    if (state?.day === day) {
        const ids = JSON.parse(state.question_ids);
        if (!newInterest || state.answered >= ids.length) return displayProgress(state);

        // Keep the answered prefix and the XP already awarded, even if an
        // answer was submitted while Gemini was generating the replacement.
        const previous = questionsFor(state);
        const answered = ids.slice(0, state.answered).map(id => previous.find(q => q.id === id));
        const updated = answered.concat(generated.slice(0, ids.length - state.answered));
        db.prepare(`UPDATE daily_challenges SET question_ids = ?, generated = ?,
            deadline = NULL, message_id = NULL, feedback = NULL
            WHERE server_id = ? AND user_id = ?`).run(
            JSON.stringify(updated.map(q => q.id)), JSON.stringify(updated), serverId, userId
        );
        return displayProgress(readState(serverId, userId));
    }
    const ids = generated.map(question => question.id);
    db.prepare(`
        INSERT INTO daily_challenges
            (server_id, user_id, day, question_ids, answered, history, generated)
        VALUES (?, ?, ?, ?, 0, '[]', ?)
        ON CONFLICT(server_id, user_id) DO UPDATE SET
            day = excluded.day,
            question_ids = excluded.question_ids,
            answered = 0, deadline = NULL, message_id = NULL, feedback = NULL,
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

// A newer interest supersedes any in-flight request for the same player.
const pending = new Map();
export async function startDailyChallenge(serverId, userId, requestedTopic, options = {}) {
    const preferences = getPreferences(serverId, userId);
    const { changeInterest = false, difficulty = preferences.difficulty } = options;
    const day = todayUTC();
    const key = JSON.stringify([serverId, userId, day]);
    const current = pending.get(key);
    if (current && (!changeInterest ||
        (current.newInterest === requestedTopic && current.difficulty === difficulty))) return current.promise;
    const state = currentState(serverId, userId);
    if (state?.day === day) {
        const progress = displayProgress(state);
        if (!changeInterest) return progress;
        if (progress.complete || (progress.question.topic.toLowerCase() === requestedTopic.toLowerCase()
            && progress.question.difficulty === difficulty)) {
            pending.delete(key);
            saveInterest(serverId, userId, requestedTopic, difficulty);
            return progress;
        }
    }
    const topic = requestedTopic ?? preferences.topic;
    const entry = { newInterest: changeInterest ? topic : undefined, difficulty };
    entry.promise = generateQuestions(topic, day, difficulty)
        .catch(() => null)
        .then(batch => {
            if (pending.get(key) !== entry) return undefined;
            if (!batch || todayUTC() !== day) return null;
            const previous = currentState(serverId, userId);
            const progress = startTransaction.immediate(serverId, userId, day, batch, entry.newInterest);
            if (previous?.deadline && !progress.deadline) {
                questionEvents.emit("replaced", serverId, userId, displayProgress(previous));
            }
            return progress;
        })
        .finally(() => {
            if (pending.get(key) === entry) pending.delete(key);
        });
    pending.set(key, entry);
    return entry.promise;
}

const answerTransaction = db.transaction(
    (serverId, userId, questionId, optionIndex, messageId) => {
        const state = readState(serverId, userId);

        if (!state || state.day !== todayUTC()) {
            throw new Error("Start today's challenge with !daily.");
        }

        const ids = JSON.parse(state.question_ids);

        if (state.answered >= ids.length) {
            throw new Error("You finished today's five questions!");
        }

        // Reject answers from old prompts or already answered questions.
        if (ids[state.answered] !== questionId || !state.deadline ||
            (messageId && state.message_id !== messageId)) {
            throw new Error("That question is no longer active.");
        }

        if (Date.now() >= state.deadline) {
            return {
                expired: true, correct: false, xpAwarded: 0, xpResult: null,
                prompt: displayProgress(state),
                progress: advance(serverId, userId)
            };
        }

        const questions = questionsFor(state);
        const result = checkAnswer(questionId, optionIndex, questions);
        const question = questions.find(item => item.id === questionId);
        const xpAwarded = result.correct ? XP_BY_DIFFICULTY[question.difficulty] : 0;

        const xpResult = result.correct
            ? awardXP(serverId, userId, xpAwarded)
            : null;

        return {
            ...result,
            xpAwarded,
            xpResult,
            progress: advance(serverId, userId)
        };
    }
);

export function answerDailyQuestion(
    serverId,
    userId,
    questionId,
    optionIndex,
    messageId
) {
    const result = answerTransaction.immediate(serverId, userId, questionId, optionIndex, messageId);
    if (result.expired) questionEvents.emit("expired", serverId, userId, result.prompt);
    else questionEvents.emit("answered", serverId, userId, questionId);
    return result;
}
