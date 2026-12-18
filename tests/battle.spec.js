const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

describe("Multiplayer Battle", function () {
    let db;
    let temporaryFolder;
    let BATTLE_CONFIG, BATTLE_STATUS, joinBattle, getBattleById, getBattlePlayers;
    let setBattleReady, startBattle, kickBattlePlayer, submitBattleAnswer;
    let advanceBattleQuestion, getBattleResults;
    let battleId;
    let serverId;
    let channelId;
    let hostId;
    let playerId;

    // These modules initialize or retain the storage connection on import.
    const storageModules = [
        "../src/xp/xpStorage.js",
        "../src/trivia/interests.js",
        "../src/trivia/aiQuestions.js",
        "../src/trivia/battle.js"
    ];

    before(function () {
        const projectFolder = process.cwd();
        temporaryFolder = fs.mkdtempSync(path.join(os.tmpdir(), "brain-rush-battle-"));
        process.chdir(temporaryFolder);
        try {
            for (const modulePath of storageModules) delete require.cache[require.resolve(modulePath)];
            ({ db } = require("../src/xp/xpStorage.js"));
            ({
                BATTLE_CONFIG, BATTLE_STATUS, joinBattle, getBattleById, getBattlePlayers,
                setBattleReady, startBattle, kickBattlePlayer, submitBattleAnswer,
                advanceBattleQuestion, getBattleResults
            } = require("../src/trivia/battle.js"));
        } finally {
            process.chdir(projectFolder);
        }
    });

    after(function () {
        if (db) db.close();
        for (const modulePath of storageModules) delete require.cache[require.resolve(modulePath)];
        if (temporaryFolder) fs.rmSync(temporaryFolder, { recursive: true, force: true });
    });

    const questions = Array.from({ length: 5 }, (_, i) => ({
        question: `Test question ${i + 1}`,
        options: ["Correct", "Wrong", "Wrong", "Wrong"],
        correctOptionIndex: 0
    }));

    function seedBattle() {
        const now = new Date().toISOString();

        db.prepare(`
            INSERT INTO battles (
                id, server_id, channel_id, host_id,
                status, questions, current_question,
                created_at, question_started_at
            )
            VALUES (?, ?, ?, ?, 'lobby', ?, 0, ?, ?)
        `).run(
            battleId,
            serverId,
            channelId,
            hostId,
            JSON.stringify(questions),
            now,
            now
        );

        for (const userId of [hostId, playerId]) {
            db.prepare(`
                INSERT INTO battle_players (
                    battle_id, user_id, score, ready, removed, joined_at
                )
                VALUES (?, ?, 0, 0, 0, ?)
            `).run(battleId, userId, now);
        }
    }

    function makeReadyAndStart() {
        assert.equal(setBattleReady(battleId, hostId, true).ok, true);
        assert.equal(setBattleReady(battleId, playerId, true).ok, true);
        assert.equal(startBattle(battleId, hostId).ok, true);
    }

    beforeEach(function () {
        battleId = randomUUID();
        serverId = `test-server-${battleId}`;
        channelId = `test-channel-${battleId}`;
        hostId = `test-host-${battleId}`;
        playerId = `test-player-${battleId}`;
        seedBattle();
    });

    afterEach(function () {
        db.prepare("DELETE FROM battle_answers WHERE battle_id = ?").run(battleId);
        db.prepare("DELETE FROM battle_round_winners WHERE battle_id = ?").run(battleId);
        db.prepare("DELETE FROM battle_players WHERE battle_id = ?").run(battleId);
        db.prepare("DELETE FROM battle_daily_creations WHERE battle_id = ?").run(battleId);
        db.prepare("DELETE FROM battles WHERE id = ?").run(battleId);
    });

    it("starts only when every player is ready", function () {
        assert.deepEqual(startBattle(battleId, hostId), {
            ok: false,
            reason: "not_all_ready"
        });

        assert.equal(setBattleReady(battleId, hostId, true).ok, true);
        assert.deepEqual(startBattle(battleId, hostId), {
            ok: false,
            reason: "not_all_ready"
        });

        assert.equal(setBattleReady(battleId, playerId, true).ok, true);
        assert.equal(startBattle(battleId, hostId).ok, true);
        assert.equal(getBattleById(battleId).status, BATTLE_STATUS.IN_PROGRESS);
    });

    it("rejects non-host starts and battles with too few players", function () {
        assert.deepEqual(startBattle(battleId, playerId), {
            ok: false,
            reason: "not_host"
        });

        db.prepare("DELETE FROM battle_players WHERE battle_id = ? AND user_id = ?")
            .run(battleId, playerId);

        assert.deepEqual(startBattle(battleId, hostId), {
            ok: false,
            reason: "not_enough_players"
        });
    });

    it("enforces the 10-player limit", function () {
        for (let i = 0; i < BATTLE_CONFIG.MAX_PLAYERS - 2; i++) {
            assert.equal(joinBattle(battleId, `extra-${i}`).ok, true);
        }

        assert.equal(getBattlePlayers(battleId).length, 10);

        assert.deepEqual(joinBattle(battleId, "eleventh-player"), {
            ok: false,
            reason: "full"
        });
    });

    it("allows the host to kick players but prevents kicked players from rejoining", function () {
        assert.equal(kickBattlePlayer(battleId, hostId, playerId).ok, true);

        assert.deepEqual(joinBattle(battleId, playerId), {
            ok: false,
            reason: "kicked"
        });

        assert.deepEqual(kickBattlePlayer(battleId, hostId, hostId), {
            ok: false,
            reason: "cannot_kick_host"
        });

        assert.deepEqual(kickBattlePlayer(battleId, playerId, hostId), {
            ok: false,
            reason: "not_host"
        });

        assert.equal(getBattlePlayers(battleId).length, 1);
    });

    it("awards 10 points to the first correct answer only", function () {
        makeReadyAndStart();

        const answer = submitBattleAnswer(battleId, hostId, 0);

        assert.equal(answer.ok, true);
        assert.equal(answer.correct, true);
        assert.equal(answer.won, true);
        assert.equal(answer.points, 10);

        assert.equal(getBattlePlayers(battleId).find(p => p.userId === hostId).score, 10);

        assert.deepEqual(submitBattleAnswer(battleId, playerId, 0), {
            ok: false,
            reason: "round_finished"
        });

        assert.deepEqual(advanceBattleQuestion(battleId, 0), {
            ok: true,
            completed: false,
            currentQuestion: 1
        });
    });

    it("gives no points for wrong answers and prevents answering twice", function () {
        makeReadyAndStart();

        const answer = submitBattleAnswer(battleId, hostId, 1);

        assert.equal(answer.ok, true);
        assert.equal(answer.correct, false);
        assert.equal(answer.points, 0);

        assert.deepEqual(submitBattleAnswer(battleId, hostId, 0), {
            ok: false,
            reason: "already_answered"
        });

        assert.equal(getBattlePlayers(battleId).find(p => p.userId === hostId).score, 0);
    });

    it("rejects invalid answer options", function () {
        makeReadyAndStart();

        assert.deepEqual(submitBattleAnswer(battleId, hostId, 5), {
            ok: false,
            reason: "invalid_option"
        });
    });

    it("does not advance an active question or accept an outdated question index", function () {
        makeReadyAndStart();

        assert.deepEqual(advanceBattleQuestion(battleId, 0), {
            ok: false,
            reason: "question_still_active"
        });

        assert.deepEqual(advanceBattleQuestion(battleId, 1), {
            ok: false,
            reason: "question_changed"
        });
    });

    it("advances after timeout and completes after five questions", function () {
        makeReadyAndStart();

        for (let i = 0; i < BATTLE_CONFIG.QUESTION_COUNT; i++) {
            db.prepare(`
                UPDATE battles
                SET question_started_at = ?
                WHERE id = ?
            `).run(
                new Date(Date.now() - 16000).toISOString(),
                battleId
            );

            const result = advanceBattleQuestion(battleId, i);

            if (i < BATTLE_CONFIG.QUESTION_COUNT - 1) {
                assert.equal(result.ok, true);
                assert.equal(result.completed, false);
                assert.equal(result.currentQuestion, i + 1);
            } else {
                assert.deepEqual(result, {
                    ok: true,
                    completed: true
                });
            }
        }

        assert.equal(getBattleById(battleId).status, BATTLE_STATUS.COMPLETED);
        assert.equal(getBattleResults(battleId).ok, true);
        assert.equal(getBattleResults(battleId).players.length, 2);
    });

    it("does not expose results before the Battle is completed", function () {
        assert.deepEqual(getBattleResults(battleId), {
            ok: false,
            reason: "not_completed"
        });
    });
});
