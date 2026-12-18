import { randomUUID } from "node:crypto";
import { db } from "../xp/xpStorage.js";
import { generateQuestions } from "./aiQuestions.js";

export const BATTLE_CONFIG = {
    MIN_PLAYERS: 2,
    MAX_PLAYERS: 10,
    QUESTION_COUNT: 5,
    QUESTION_TIME_SECONDS: 15,
    POINTS_PER_CORRECT: 10
};

export const BATTLE_STATUS = {
    LOBBY: "lobby",
    IN_PROGRESS: "in_progress",
    COMPLETED: "completed",
    CANCELLED: "cancelled"
};

// One active Battle per Discord channel.
db.exec(`
    CREATE TABLE IF NOT EXISTS battles (
        id TEXT PRIMARY KEY,
        server_id TEXT NOT NULL,
        channel_id TEXT NOT NULL,
        host_id TEXT NOT NULL,
        status TEXT NOT NULL,
        questions TEXT NOT NULL,
        current_question INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS battle_players (
        battle_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        score INTEGER NOT NULL DEFAULT 0,
        ready INTEGER NOT NULL DEFAULT 0,
        removed INTEGER NOT NULL DEFAULT 0,
        joined_at TEXT NOT NULL,
        PRIMARY KEY (battle_id, user_id),
        FOREIGN KEY (battle_id) REFERENCES battles(id)
    );

    CREATE TABLE IF NOT EXISTS battle_daily_creations (
        server_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        day TEXT NOT NULL,
        battle_id TEXT NOT NULL,
        PRIMARY KEY (server_id, user_id, day)
    );
`);

db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS one_active_battle_per_channel
    ON battles(channel_id)
    WHERE status IN ('lobby', 'in_progress');
`);

// Safely add the question timer column to existing databases.
const battleColumns = db.prepare("PRAGMA table_info(battles)").all();

if (!battleColumns.some(column => column.name === "question_started_at")) {
    db.exec("ALTER TABLE battles ADD COLUMN question_started_at TEXT");
}

// Safely add the Discord message ID column to existing databases.
const updatedBattleColumns = db.prepare("PRAGMA table_info(battles)").all();

if (!updatedBattleColumns.some(column => column.name === "message_id")) {
    db.exec("ALTER TABLE battles ADD COLUMN message_id TEXT");
}

export function cancelUnfinishedBattles() {
    return db.prepare(`
        UPDATE battles
        SET status = ?
        WHERE status IN (?, ?)
    `).run(
        BATTLE_STATUS.CANCELLED,
        BATTLE_STATUS.LOBBY,
        BATTLE_STATUS.IN_PROGRESS
    ).changes;
}

export function saveBattleMessageId(battleId, messageId) {
    return db.prepare(`
        UPDATE battles
        SET message_id = ?
        WHERE id = ? AND status = 'lobby'
    `).run(messageId, battleId).changes === 1;
}

function todayUTC() {
    return new Date().toISOString().slice(0, 10);
}

function getDailyCreation(serverId, userId, day) {
    return db.prepare(`
        SELECT battle_id
        FROM battle_daily_creations
        WHERE server_id = ? AND user_id = ? AND day = ?
    `).get(serverId, userId, day);
}

export function getActiveBattle(channelId) {
    return db.prepare(`
        SELECT *
        FROM battles
        WHERE channel_id = ?
        AND status IN ('lobby', 'in_progress')
    `).get(channelId) ?? null;
}

export function getBattleById(battleId) {
    return db.prepare(`
        SELECT *
        FROM battles
        WHERE id = ?
    `).get(battleId) ?? null;
}

export function getBattlePlayers(battleId) {
    return db.prepare(`
        SELECT user_id AS userId, score, ready
        FROM battle_players
        WHERE battle_id = ? AND removed = 0
        ORDER BY joined_at ASC
    `).all(battleId);
}

export async function createBattle(serverId, channelId, hostId) {
    const day = todayUTC();

    // Check whether this channel already has an active Battle.
    if (getActiveBattle(channelId)) {
        return { ok: false, reason: "active_battle" };
    }

    // Check whether this host has already created a Battle today.
    if (getDailyCreation(serverId, hostId, day)) {
        return { ok: false, reason: "daily_limit" };
    }

    let questions;

    try {
        questions = await generateQuestions(
            "General Knowledge",
            day,
            "medium"
        );
    } catch (error) {
        console.error("Failed to generate Battle questions:", error);
        return { ok: false, reason: "generation_failed" };
    }

    const battleId = randomUUID();
    const createdAt = new Date().toISOString();

    // Recheck and create everything atomically.
    try {
        const createTransaction = db.transaction(() => {
            if (getActiveBattle(channelId)) {
                return { ok: false, reason: "active_battle" };
            }

            if (getDailyCreation(serverId, hostId, day)) {
                return { ok: false, reason: "daily_limit" };
            }

            db.prepare(`
                INSERT INTO battles (
                    id, server_id, channel_id, host_id,
                    status, questions, current_question, created_at
                )
                VALUES (?, ?, ?, ?, 'lobby', ?, 0, ?)
            `).run(
                battleId,
                serverId,
                channelId,
                hostId,
                JSON.stringify(questions),
                createdAt
            );

            db.prepare(`
                INSERT INTO battle_players (
                    battle_id, user_id, score, ready, removed, joined_at
                )
                VALUES (?, ?, 0, 0, 0, ?)
            `).run(battleId, hostId, createdAt);

            db.prepare(`
                INSERT INTO battle_daily_creations (
                    server_id, user_id, day, battle_id
                )
                VALUES (?, ?, ?, ?)
            `).run(serverId, hostId, day, battleId);

            return { ok: true, battleId };
        });

        return createTransaction.immediate();
    } catch (error) {
        console.error("Failed to create Battle:", error);

        if (error.code === "SQLITE_CONSTRAINT_UNIQUE") {
            return { ok: false, reason: "active_battle" };
        }

        return { ok: false, reason: "creation_failed" };
    }
}

export function joinBattle(battleId, userId) {
    const battle = db.prepare(`
        SELECT *
        FROM battles
        WHERE id = ? AND status = 'lobby'
    `).get(battleId);

    if (!battle) {
        return { ok: false, reason: "not_available" };
    }

    const existingPlayer = db.prepare(`
        SELECT removed
        FROM battle_players
        WHERE battle_id = ? AND user_id = ?
    `).get(battleId, userId);

    if (existingPlayer) {
        if (existingPlayer.removed) {
            return { ok: false, reason: "kicked" };
        }

        return { ok: false, reason: "already_joined" };
    }

    const playerCount = db.prepare(`
        SELECT COUNT(*) AS count
        FROM battle_players
        WHERE battle_id = ? AND removed = 0
    `).get(battleId).count;

    if (playerCount >= BATTLE_CONFIG.MAX_PLAYERS) {
        return { ok: false, reason: "full" };
    }

    db.prepare(`
        INSERT INTO battle_players (
            battle_id, user_id, score, ready, removed, joined_at
        )
        VALUES (?, ?, 0, 0, 0, ?)
    `).run(battleId, userId, new Date().toISOString());

    return { ok: true };
}
export function setBattleReady(battleId, userId, ready) {
    const battle = db.prepare(`
        SELECT status
        FROM battles
        WHERE id = ?
    `).get(battleId);

    if (!battle || battle.status !== BATTLE_STATUS.LOBBY) {
        return { ok: false, reason: "not_available" };
    }

    const player = db.prepare(`
        SELECT removed
        FROM battle_players
        WHERE battle_id = ? AND user_id = ?
    `).get(battleId, userId);

    if (!player) {
        return { ok: false, reason: "not_joined" };
    }

    if (player.removed) {
        return { ok: false, reason: "kicked" };
    }

    db.prepare(`
        UPDATE battle_players
        SET ready = ?
        WHERE battle_id = ? AND user_id = ? AND removed = 0
    `).run(ready ? 1 : 0, battleId, userId);

    return { ok: true, ready: Boolean(ready) };
}

export function startBattle(battleId, hostId) {
    const battle = db.prepare(`
        SELECT *
        FROM battles
        WHERE id = ?
    `).get(battleId);

    if (!battle || battle.status !== BATTLE_STATUS.LOBBY) {
        return { ok: false, reason: "not_available" };
    }

    if (battle.host_id !== hostId) {
        return { ok: false, reason: "not_host" };
    }

    const players = getBattlePlayers(battleId);

    if (players.length < BATTLE_CONFIG.MIN_PLAYERS) {
        return { ok: false, reason: "not_enough_players" };
    }

    if (players.some(player => player.ready !== 1)) {
        return { ok: false, reason: "not_all_ready" };
    }

    db.prepare(`
        UPDATE battles
        SET status = 'in_progress',
            current_question = 0,
            question_started_at = ?
        WHERE id = ? AND status = 'lobby'
    `).run(new Date().toISOString(), battleId);

    return { ok: true };
}

export function kickBattlePlayer(battleId, hostId, targetUserId) {
    const battle = db.prepare(`
        SELECT *
        FROM battles
        WHERE id = ?
    `).get(battleId);

    if (!battle || battle.status !== BATTLE_STATUS.LOBBY) {
        return { ok: false, reason: "not_available" };
    }

    if (battle.host_id !== hostId) {
        return { ok: false, reason: "not_host" };
    }

    if (hostId === targetUserId) {
        return { ok: false, reason: "cannot_kick_host" };
    }

    const target = db.prepare(`
        SELECT removed
        FROM battle_players
        WHERE battle_id = ? AND user_id = ?
    `).get(battleId, targetUserId);

    if (!target || target.removed) {
        return { ok: false, reason: "player_not_found" };
    }

    db.prepare(`
        UPDATE battle_players
        SET removed = 1, ready = 0
        WHERE battle_id = ? AND user_id = ?
    `).run(battleId, targetUserId);

    return { ok: true };
}

// Store individual answers and the first correct answer for each round.
db.exec(`
    CREATE TABLE IF NOT EXISTS battle_answers (
        battle_id TEXT NOT NULL,
        question_index INTEGER NOT NULL,
        user_id TEXT NOT NULL,
        selected_option INTEGER NOT NULL,
        is_correct INTEGER NOT NULL,
        answered_at TEXT NOT NULL,
        PRIMARY KEY (battle_id, question_index, user_id)
    );

    CREATE TABLE IF NOT EXISTS battle_round_winners (
        battle_id TEXT NOT NULL,
        question_index INTEGER NOT NULL,
        user_id TEXT NOT NULL,
        won_at TEXT NOT NULL,
        PRIMARY KEY (battle_id, question_index)
    );
`);

export function submitBattleAnswer(battleId, userId, selectedOption) {
    const submitTransaction = db.transaction(() => {
        const battle = db.prepare(`
            SELECT *
            FROM battles
            WHERE id = ? AND status = 'in_progress'
        `).get(battleId);

        if (!battle) {
            return { ok: false, reason: "not_in_progress" };
        }

        const player = db.prepare(`
            SELECT removed
            FROM battle_players
            WHERE battle_id = ? AND user_id = ?
        `).get(battleId, userId);

        if (!player || player.removed) {
            return { ok: false, reason: "not_joined" };
        }

        const questionStartedAt = Date.parse(battle.question_started_at);

        if (
            !Number.isFinite(questionStartedAt) ||
            Date.now() - questionStartedAt >= BATTLE_CONFIG.QUESTION_TIME_SECONDS * 1000
        ) {
            return { ok: false, reason: "time_expired" };
        }

        const questionIndex = battle.current_question;
        const questions = JSON.parse(battle.questions);
        const question = questions[questionIndex];

        if (!question) {
            return { ok: false, reason: "no_question" };
        }

        if (
            !Number.isInteger(selectedOption) ||
            selectedOption < 0 ||
            selectedOption >= question.options.length
        ) {
            return { ok: false, reason: "invalid_option" };
        }

        const winner = db.prepare(`
            SELECT user_id
            FROM battle_round_winners
            WHERE battle_id = ? AND question_index = ?
        `).get(battleId, questionIndex);

        if (winner) {
            return { ok: false, reason: "round_finished" };
        }

        const previousAnswer = db.prepare(`
            SELECT user_id
            FROM battle_answers
            WHERE battle_id = ?
            AND question_index = ?
            AND user_id = ?
        `).get(battleId, questionIndex, userId);

        if (previousAnswer) {
            return { ok: false, reason: "already_answered" };
        }

        const isCorrect =
            selectedOption === question.correctOptionIndex;

        db.prepare(`
            INSERT INTO battle_answers (
                battle_id, question_index, user_id,
                selected_option, is_correct, answered_at
            )
            VALUES (?, ?, ?, ?, ?, ?)
        `).run(
            battleId,
            questionIndex,
            userId,
            selectedOption,
            isCorrect ? 1 : 0,
            new Date().toISOString()
        );

        if (!isCorrect) {
            return { ok: true, correct: false, points: 0 };
        }

        db.prepare(`
            INSERT INTO battle_round_winners (
                battle_id, question_index, user_id, won_at
            )
            VALUES (?, ?, ?, ?)
        `).run(
            battleId,
            questionIndex,
            userId,
            new Date().toISOString()
        );

        db.prepare(`
            UPDATE battle_players
            SET score = score + ?
            WHERE battle_id = ? AND user_id = ?
        `).run(BATTLE_CONFIG.POINTS_PER_CORRECT, battleId, userId);

        return {
            ok: true,
            correct: true,
            won: true,
            points: BATTLE_CONFIG.POINTS_PER_CORRECT,
            userId
        };
    });

    return submitTransaction.immediate();
}

export function advanceBattleQuestion(battleId, expectedQuestionIndex) {
    const advanceTransaction = db.transaction(() => {
        const battle = db.prepare(`
            SELECT *
            FROM battles
            WHERE id = ? AND status = 'in_progress'
        `).get(battleId);

        if (!battle) {
            return { ok: false, reason: "not_in_progress" };
        }

        if (battle.current_question !== expectedQuestionIndex) {
            return { ok: false, reason: "question_changed" };
        }

        const winner = db.prepare(`
            SELECT user_id
            FROM battle_round_winners
            WHERE battle_id = ? AND question_index = ?
        `).get(battleId, expectedQuestionIndex);

        const questionStartedAt = Date.parse(battle.question_started_at);
        const timedOut =
            Number.isFinite(questionStartedAt) &&
            Date.now() - questionStartedAt >= BATTLE_CONFIG.QUESTION_TIME_SECONDS * 1000;

        if (!winner && !timedOut) {
            return { ok: false, reason: "question_still_active" };
        }

        const nextQuestion = expectedQuestionIndex + 1;

        if (nextQuestion >= BATTLE_CONFIG.QUESTION_COUNT) {
            db.prepare(`
                UPDATE battles
                SET status = 'completed'
                WHERE id = ? AND status = 'in_progress'
            `).run(battleId);

            return { ok: true, completed: true };
        }

        db.prepare(`
            UPDATE battles
            SET current_question = ?,
                question_started_at = ?
            WHERE id = ? AND status = 'in_progress'
        `).run(nextQuestion, new Date().toISOString(), battleId);

        return {
            ok: true,
            completed: false,
            currentQuestion: nextQuestion
        };
    });

    return advanceTransaction.immediate();
}

export function getBattleResults(battleId) {
    const battle = db.prepare(`
        SELECT status
        FROM battles
        WHERE id = ?
    `).get(battleId);

    if (!battle || battle.status !== BATTLE_STATUS.COMPLETED) {
        return { ok: false, reason: "not_completed" };
    }

    const players = db.prepare(`
        SELECT user_id AS userId, score
        FROM battle_players
        WHERE battle_id = ? AND removed = 0
        ORDER BY score DESC, joined_at ASC
    `).all(battleId);

    return {
        ok: true,
        players
    };
}

export function getBattleQuestion(battleId, questionIndex) {
    const battle = db.prepare(`
        SELECT questions, status
        FROM battles
        WHERE id = ?
    `).get(battleId);

    if (!battle || battle.status !== BATTLE_STATUS.IN_PROGRESS) {
        return null;
    }

    const questions = JSON.parse(battle.questions);
    return questions[questionIndex] ?? null;
}
