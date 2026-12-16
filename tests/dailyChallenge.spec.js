const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

describe("Daily trivia challenges", function () {
    let db;
    let startDailyChallenge;
    let answerDailyQuestion;
    let getXP;
    let temporaryFolder;
    const originalKey = process.env.GEMINI_API_KEY;
    const originalFetch = global.fetch;

    beforeEach(function () {
        process.env.GEMINI_API_KEY = "dummy";
        global.fetch = async () => mockResponse(sample);
    });

    afterEach(function () {
        global.fetch = originalFetch;
        if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
        else process.env.GEMINI_API_KEY = originalKey;
    });

    before(function () {
        const projectFolder = process.cwd();
        temporaryFolder = fs.mkdtempSync(
            path.join(os.tmpdir(), "brain-rush-test-")
        );

        // Open a separate test database, not the bot's real database.
        process.chdir(temporaryFolder);

        try {
            ({ db, getXP } = require(
                path.join(projectFolder, "src/xp/xpStorage.js")
            ));

            ({ startDailyChallenge, answerDailyQuestion } = require(
                path.join(projectFolder, "src/trivia/dailyChallenge.js")
            ));

        } finally {
            process.chdir(projectFolder);
        }
    });

    after(function () {
        if (db) db.close();
        if (temporaryFolder) {
            fs.rmSync(temporaryFolder, { recursive: true, force: true });
        }
    });

    function correctOption(question) {
        return question.options.findIndex(option => option.startsWith("Answer "));
    }

    it("resumes pre-upgrade rounds without generating or replacing questions", async function () {
        const { questionBank } = require("../src/trivia/questionBank");
        const ids = questionBank.slice(0, 5).map(q => q.id);
        db.prepare(`INSERT INTO daily_challenges
            (server_id, user_id, day, question_ids, answered, history)
            VALUES ('legacy', 'player', date('now'), ?, 1, '[]')`).run(JSON.stringify(ids));
        delete process.env.GEMINI_API_KEY;
        const round = await startDailyChallenge("legacy", "player");
        assert.equal(round.question.id, ids[1]);
        assert.equal(round.answered, 1);
    });

    it("resumes the same challenge", async function () {
        const first = await startDailyChallenge("server", "resume-user");
        const second = await startDailyChallenge("server", "resume-user");

        assert.equal(first.question.id, second.question.id);
        assert.equal(second.answered, 0);
        assert.equal(second.total, 5);
    });

    it("awards 10 XP once and rejects a repeated answer", async function () {
        const first = await startDailyChallenge("server", "correct-user");
        const option = correctOption(first.question);

        const result = answerDailyQuestion(
            "server", "correct-user", first.question.id, option
        );

        assert.equal(result.xpAwarded, 10);
        assert.equal(getXP("server", "correct-user"), 10);
        assert.equal(result.progress.answered, 1);

        assert.throws(() => answerDailyQuestion(
            "server", "correct-user", first.question.id, option
        ), /no longer active/);

        assert.equal(getXP("server", "correct-user"), 10);
    });

    it("gives no XP for a wrong answer but counts the question", async function () {
        const first = await startDailyChallenge("server", "wrong-user");
        const wrongOption = (correctOption(first.question) + 1) % 4;

        const result = answerDailyQuestion(
            "server", "wrong-user", first.question.id, wrongOption
        );

        assert.equal(result.correct, false);
        assert.equal(result.xpAwarded, 0);
        assert.equal(getXP("server", "wrong-user"), 0);
        assert.equal(result.progress.answered, 1);
    });

    it("stops after five questions, even when started again", async function () {
        let progress = await startDailyChallenge("server", "limit-user");

        for (let i = 0; i < 5; i++) {
            const id = progress.question.id;
            progress = answerDailyQuestion(
                "server", "limit-user", id, correctOption(progress.question)
            ).progress;
        }

        assert.equal(progress.complete, true);
        assert.equal(getXP("server", "limit-user"), 50);
        assert.equal(
            (await startDailyChallenge("server", "limit-user")).complete,
            true
        );

        assert.throws(() => answerDailyQuestion(
            "server", "limit-user", "sports-01", 0
        ), /finished/);
    });

    it("keeps different users and servers separate", async function () {
        assert.equal(
            (await startDailyChallenge("server", "another-user")).answered,
            0
        );

        assert.equal(
            (await startDailyChallenge("another-server", "correct-user")).answered,
            0
        );

        assert.equal(getXP("another-server", "correct-user"), 0);
    });
    it("supports science interests and daily challenge status", async function () {
        const event = require("../src/events/messageCreate.js").default;
        const client = { user: { id: "99999" } };
        const replies = [];
        const dmMessages = [];

        const player = {
            id: "science-user",
            bot: false,
            send: async response => {
                dmMessages.push(response);
            }
        };

        async function sendServer(content) {
            await event.execute({
                content,
                author: player,
                guild: { id: "science-server" },
                reply: async response => replies.push(response)
            }, client);

            return replies.pop();
        }

        assert.match(
            await sendServer("!interest science"),
            /Saved science/
        );

        assert.match(
            await sendServer("!interest @everyone"),
            /without mentions/
        );

        assert.match(
            await sendServer("!daily status"),
            /No challenge started/
        );

        await sendServer("!daily");

        const firstPrompt = dmMessages[0].embeds[0];

        assert.match(firstPrompt.title, /Science: Question 1\/5/);

        assert.match(
            await sendServer("!daily status"),
            /science.*0\/5/
        );

        // Changing interest should not replace an existing challenge.
        await sendServer("!interest sports");
        await sendServer("!daily");

        const resumedPrompt = dmMessages[1].embeds[0];

        assert.equal(resumedPrompt.title, firstPrompt.title);
        assert.match(resumedPrompt.title, /Science/);
    });

    it("lets a player answer a private challenge without replying to a message", async function () {
        const event = require("../src/events/messageCreate.js").default;

        const client = {
            user: { id: "99999" },
            guilds: { fetch: async id => ({ members: { fetch: async () => ({ guild: { id } }) } }) }
        };
        const publicReplies = [];
        const dmReplies = [];
        const dmMessages = [];

        const player = {
            id: "12345",
            bot: false,
            send: async response => ({
                author: client.user,
                channelId: "dm-12345",
                embeds: response.embeds
            })
        };

        const message = {
            content: "!daily sports",
            author: player,
            guild: {
                id: "smoke-server",
                members: { fetch: async () => player }
            },
            reply: async response => {
                publicReplies.push(response);
            }
        };

        await event.execute(message, client);

        assert.equal(
            publicReplies[0].content,
            "Check your DM for your daily challenge!"
        );

        const firstProgress = await startDailyChallenge(
            "smoke-server",
            player.id
        );

        assert.equal(firstProgress.answered, 0);

        const answerNumber =
            correctOption(firstProgress.question) + 1;

        await event.execute({
            content: `!answer ${answerNumber}`,
            author: player,
            channelId: "dm-12345",
            channel: {
                send: async response => {
                    dmMessages.push(response);
                }
            },
            reply: async response => {
                dmReplies.push(response);
            }
        }, client);

        assert.equal(dmMessages.length, 1);

        assert.equal(
            dmMessages[0].embeds[0].title,
            "🏆 Sports: Question 2/5"
        );

        assert.match(
            dmMessages[0].embeds[0].description,
            /Correct! \+10 XP/
        );

        assert.equal(dmReplies.length, 0);
        assert.equal(getXP("smoke-server", player.id), 10);

        // Check XP using the existing level command.
        await event.execute({
            ...message,
            content: "!level <@12345>",
            mentions: { users: { first: () => player } }
        }, client);

        assert.match(publicReplies[1], /Total XP: 10\b/);

        // Check that the leaderboard still works.
        const leaderboardEvent =
            require("../src/events/interactionCreate.js").default;

        let leaderboardReply;

        await leaderboardEvent.execute({
            isChatInputCommand: () => true,
            commandName: "leaderboard",
            guildId: message.guild.id,
            guild: {
                members: {
                    fetch: async id => {
                        assert.equal(id, player.id);
                        return { displayName: "Smoke Player" };
                    }
                }
            },
            reply: async response => {
                leaderboardReply = response;
            }
        });

        assert.match(leaderboardReply, /Server Leaderboard/);
        assert.ok(leaderboardReply.includes("1. **Smoke Player**"));
        assert.ok(leaderboardReply.includes("(10 XP)"));
    });

    function mockResponse(questions) {
        return {
            ok: true,
            json: async () => ({
                candidates: [{
                    finishReason: "STOP",
                    content: { parts: [{ text: JSON.stringify({ questions }) }] }
                }]
            })
        };
    }

    const sample = Array.from({ length: 5 }, (_, i) => ({
        question: `Movie question ${i}?`, answer: `Answer ${i}`, distractors: ["A", "B", "C"]
    }));

    it("coalesces duplicate requests from one player, resumes the saved AI round and grades all five answers", async function () {
        const { handleTrivia } = require("../src/trivia/handleTrivia");
        const { dailyStatus } = require("../src/trivia/dailyChallenge");
        process.env.GEMINI_API_KEY = "dummy";
        let calls = 0;
        global.fetch = async (url, options) => {
            calls++;
            assert.match(url, /^https:\/\/generativelanguage\.googleapis\.com\/v1beta\/models\/[^/]+:generateContent$/);
            assert.equal(options.headers["x-goog-api-key"], "dummy");
            assert.doesNotMatch(url + options.body, /dummy/);
            const config = JSON.parse(options.body).generationConfig;
            assert.equal(config.responseMimeType, "application/json");
            assert.equal(config.responseJsonSchema.properties.questions.minItems, 5);
            const body = JSON.parse(options.body);
            assert.deepEqual(JSON.parse(body.contents[0].parts[0].text), { topic: "Japanese street food" });
            assert.doesNotMatch(JSON.stringify(body.systemInstruction), /Japanese street food/);
            assert.doesNotMatch(options.body, /private-user|private-server/);
            return mockResponse(sample);
        };
        const server = "private-server";
        const user = "private-user";
        const dms = [];
        const send = content => handleTrivia({
            content, guild: { id: server }, reply: async () => {},
            author: { id: user, send: async response => dms.push(response.embeds[0]) }
        });
        await send("!interest Japanese   street food");
        await Promise.all([send("!daily"), send("!daily")]);
        assert.equal(calls, 1);
        assert.match(dms[0].footer.text, /AI-generated/);
        assert.match(dms[0].description, /Movie question 0/);
        assert.deepEqual(dms[0], dms[1]);
        delete process.env.GEMINI_API_KEY;
        let progress = await startDailyChallenge(server, user, "sports");
        for (let i = 0; i < 5; i++) {
            assert.equal(progress.question.correctOptionIndex, undefined);
            const id = progress.question.id;
            const choice = progress.question.options.indexOf(i === 0 ? "B" : sample[i].answer);
            const result = answerDailyQuestion(server, user, id, choice);
            assert.equal(result.correct, i !== 0);
            assert.equal(result.correctAnswer, sample[i].answer);
            assert.throws(() => answerDailyQuestion(server, user, id, choice));
            progress = result.progress;
        }
        assert.equal(getXP(server, user), 40);
        assert.deepEqual(dailyStatus(server, user), { topic: "Japanese street food", answered: 5, total: 5 });
    });

    it("rejects malformed, ambiguous or unsafe question batches", async function () {
        const { generateQuestions } = require("../src/trivia/aiQuestions");
        for (const invalid of [
            sample.slice(1), sample.map(() => sample[0]),
            ...[{ distractors: ["A", "B", "a"] }, { answer: " b " }, { answer: "" },
                { distractors: ["A"] }, { question: "@everyone" }].map(change =>
                [{ ...sample[0], ...change }, ...sample.slice(1)])
        ]) {
            global.fetch = async () => mockResponse(invalid);
            await assert.rejects(generateQuestions("movies", "test"));
        }
    });

    it("rejects blocked, truncated and invalid Gemini output", async function () {
        const { generateQuestions } = require("../src/trivia/aiQuestions");
        for (const body of [
            { promptFeedback: { blockReason: "SAFETY" } },
            { candidates: [{ finishReason: "MAX_TOKENS" }] },
            { candidates: [{ finishReason: "STOP", content: { parts: [{ text: "{" }] } }] }
        ]) {
            global.fetch = async () => ({ ok: true, json: async () => body });
            await assert.rejects(generateQuestions("science", "test"));
        }
    });

    it("never starts a prewritten quiz when generation fails", async function () {
        const { dailyStatus } = require("../src/trivia/dailyChallenge");
        delete process.env.GEMINI_API_KEY;
        for (const topic of ["movies", "gaming", "sports", "science"]) {
            if (topic !== "movies") process.env.GEMINI_API_KEY = "dummy";
            global.fetch = async () => {
                if (topic === "sports") throw new Error("timeout");
                return topic === "gaming" ? { ok: false, status: 429 } : mockResponse([]);
            };
            assert.equal(await startDailyChallenge("offline", topic, topic), null);
            assert.equal(dailyStatus("offline", topic), null);
        }
    });

    it("supports one-off custom topics, retries and separate generation per player", async function () {
        const { handleTrivia } = require("../src/trivia/handleTrivia");
        const { getInterest } = require("../src/trivia/interests");
        const replies = [], prompts = [], requests = [];
        global.fetch = async (_, options) => {
            requests.push(JSON.parse(JSON.parse(options.body).contents[0].parts[0].text).topic);
            return requests.length === 1 ? { ok: false, status: 429 } : mockResponse(sample);
        };
        const send = (content, id = "custom") => handleTrivia({
            content, guild: { id: "custom-server" }, reply: async value => replies.push(value),
            author: { id, send: async response => prompts.push(response.embeds[0]) }
        });
        await send("!interest Ancient Rome");
        await send("!daily https://example.com");
        await send("!daily " + "a".repeat(81));
        assert.equal(requests.length, 0);
        await send("!daily Formula 1");
        assert.match(replies.at(-1), /attempt is still available/);
        assert.equal(prompts.length, 0);
        await send("!daily Formula 1");
        await send("!daily Formula 1", "other");
        assert.deepEqual(requests, Array(3).fill("Formula 1"));
        assert.match(prompts[0].title, /Formula 1/);
        assert.equal(getInterest("custom-server", "custom"), "Ancient Rome");
    });
});
