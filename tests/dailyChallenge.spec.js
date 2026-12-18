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
        require("../src/trivia/questionTimer").clearTimers();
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
            const storage = require(path.join(projectFolder, "src/xp/xpStorage.js"));
            assert.equal(storage.db.name, path.join(temporaryFolder, "data", "xp.sqlite"));
            ({ db, getXP } = storage);

            // Exercise the same migration as a database created before timers.
            db.exec(`CREATE TABLE daily_challenges (
                server_id TEXT, user_id TEXT, day TEXT, question_ids TEXT,
                answered INTEGER DEFAULT 0, history TEXT, PRIMARY KEY (server_id, user_id)
            )`);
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

    describe("Timed questions", function () {
        const { mock } = require("node:test");
        let timer, daily, user, server, sent, edits, message;
        let sequence = 0;
        const flush = () => new Promise(resolve => setImmediate(resolve));

        beforeEach(function () {
            timer = require("../src/trivia/questionTimer");
            daily = require("../src/trivia/dailyChallenge");
            mock.timers.enable({ apis: ["Date", "setTimeout"], now: Date.UTC(2026, 5, 10, 12) });
            server = "clock-" + ++sequence;
            db.prepare("UPDATE daily_challenges SET deadline = NULL").run();
            sent = [];
            edits = [];
            message = { id: "prompt", edit: async data => edits.push(data) };
            user = { id: "timed", send: async data => { sent.push(data); return message; } };
        });

        afterEach(function () {
            timer.clearTimers();
            mock.timers.reset();
        });

        async function show(id = server, player = user) {
            const progress = await startDailyChallenge(id, player.id);
            await timer.presentQuestion(id, player, progress, player.send);
            return startDailyChallenge(id, player.id);
        }

        it("starts only after successful delivery and coalesces concurrent resumes", async function () {
            const first = await startDailyChallenge(server, user.id);
            await assert.rejects(timer.presentQuestion(server, user, first, async () => {
                throw new Error("DM blocked");
            }));
            mock.timers.tick(30000);
            assert.deepEqual(await startDailyChallenge(server, user.id), first);
            assert.throws(() => answerDailyQuestion(server, user.id, first.question.id, 0), /no longer active/);
            const delayed = async data => {
                mock.timers.tick(5000);
                return user.send(data);
            };
            await Promise.all([1, 2].map(() => timer.presentQuestion(server, user, first, delayed)));
            const deadline = Date.now() + 25000;
            mock.timers.tick(6000);
            assert.equal((await show()).deadline, deadline);
            assert.equal(sent.length, 1);
        });

        it("shrinks the bar, skips delayed frames and expires once without starting the next timer", async function () {
            const first = await show();
            assert.match(sent[0].embeds[0].description, /━{25}  ⏱️ 25s.*\nExpires <t:\d+:R>/);
            mock.timers.tick(1000);
            await flush();
            assert.match(edits[0].embeds[0].description, /━{24}   ⏱️ 24s/);
            mock.timers.tick(9000);
            await flush();
            assert.equal(edits.length, 2);
            assert.match(edits[1].embeds[0].description, /━{15} +⏱️ 15s/);
            mock.timers.tick(15000);
            await flush();
            assert.match(edits.at(-1).embeds[0].description, /Time's up!.*!daily/);
            assert.ok(edits.at(-1).components[0].toJSON().components.every(button => button.disabled));
            assert.equal(timer.activeSession(user.id), undefined);
            assert.equal(daily.expireQuestion(server, user.id, first), false);
            mock.timers.tick(30000);
            assert.equal(edits.length, 3);
            const next = await startDailyChallenge(server, user.id);
            assert.equal(next.answered, 1);
            assert.equal(next.deadline, null);
            assert.equal(getXP(server, user.id), 0);
            assert.equal((await show()).deadline, Date.now() + 25000);
        });

        for (const delay of [24999, 25000, 25001]) {
            it(`settles an answer at ${delay} ms before a delayed timeout callback`, async function () {
                const first = await show();
                mock.timers.setTime(Date.now() + delay);
                const { id } = first.question;
                const result = answerDailyQuestion(server, user.id, id, correctOption(first.question));
                assert.equal(result.xpAwarded, delay < 25000 ? 7 : 0);
                assert.equal(Boolean(result.expired), delay >= 25000);
                assert.throws(() => answerDailyQuestion(server, user.id, id, 0), /no longer active/);
                mock.timers.tick(30000);
                assert.equal(daily.expireQuestion(server, user.id, first), false);
                assert.equal(daily.dailyStatus(server, user.id).answered, 1);
                assert.equal(getXP(server, user.id), result.xpAwarded);
            });
        }

        it("finishes on a fifth timeout after four wrong answers", async function () {
            for (let i = 0; i < 4; i++) {
                const { question } = await show();
                const result = answerDailyQuestion(server, user.id, question.id, (correctOption(question) + 1) % 4);
                assert.equal(result.xpAwarded, 0);
            }
            await show();
            mock.timers.tick(25000);
            await flush();
            assert.match(edits.at(-1).embeds[0].description, /Time's up!.*complete/);
            assert.equal((await startDailyChallenge(server, user.id)).complete, true);
            assert.equal(getXP(server, user.id), 0);
        });

        it("restores the original DM and reconciles offline expiry on startup", async function () {
            const first = await show();
            const client = { users: { createDM: async () => ({ messages: {
                edit: async (id, data) => edits.push({ id, data })
            } }) } };
            timer.clearTimers();
            mock.timers.tick(8000);
            timer.restoreTimers(client);
            assert.equal(timer.activeSession(user.id).progress.deadline, first.deadline);
            mock.timers.tick(1000);
            await flush();
            assert.equal(edits.at(-1).id, message.id);
            assert.match(edits.at(-1).data.embeds[0].description, /16s/);
            timer.clearTimers();
            mock.timers.tick(20000);
            timer.restoreTimers(client);
            await flush();
            assert.match(edits.at(-1).data.embeds[0].description, /Time's up!/);
            assert.equal((await startDailyChallenge(server, user.id)).answered, 1);
            assert.equal(timer.activeSession(user.id), undefined);
        });

        it("rejects stale callbacks after an interest change and UTC rollover", async function () {
            const old = await show();
            mock.timers.tick(4000);
            await startDailyChallenge(server, user.id, "music", { changeInterest: true, difficulty: "hard" });
            const replacement = await show();
            mock.timers.tick(21000);
            assert.equal(daily.expireQuestion(server, user.id, old), false);
            assert.equal((await startDailyChallenge(server, user.id)).deadline, replacement.deadline);
            mock.timers.setTime(Date.now() + 86400000);
            const tomorrow = await show();
            assert.equal(daily.expireQuestion(server, user.id, replacement), false);
            assert.equal(tomorrow.answered, 0);
            assert.equal((await startDailyChallenge(server, user.id)).deadline, tomorrow.deadline);
        });

        it("isolates simultaneous prompts across servers and users", async function () {
            await show();
            mock.timers.tick(5000);
            await show("other-server");
            await show(server, { ...user, id: "other-user" });
            mock.timers.tick(20000);
            assert.equal(daily.dailyStatus(server, user.id).answered, 1);
            assert.equal(daily.dailyStatus(server, "other-user").answered, 0);
            assert.equal(timer.activeSession(user.id).serverId, "other-server");
        });

        it("does not overlap animation edits or overwrite button feedback", async function () {
            let release;
            message.edit = data => new Promise(resolve => {
                edits.push(data);
                release = resolve;
            });
            const { question } = await show();
            mock.timers.tick(1000);
            mock.timers.tick(4000);
            assert.equal(edits.length, 1);
            let deferred = false;
            const answer = timer.submitAnswer(server, user, question.id, correctOption(question), {
                message, deferUpdate: async () => { deferred = true; },
                editReply: async data => { edits.push(data); return message; }
            });
            assert.ok(deferred);
            assert.equal(timer.activeSession(user.id), undefined);
            mock.timers.tick(30000);
            assert.equal(edits.length, 1);
            release();
            await answer;
            assert.match(edits[1].embeds[0].description, /Correct! \+7 XP/);
            assert.equal(timer.activeSession(user.id).progress.deadline, Date.now() + 25000);
        });

        it("settles overdue !daily once while a visual edit is stalled", async function () {
            let release;
            message.edit = data => new Promise(resolve => {
                edits.push(data);
                release = resolve;
            });
            const first = await show();
            mock.timers.tick(1000);
            mock.timers.setTime(first.deadline);
            const next = await show();
            assert.equal(next.answered, 1);
            assert.equal(next.deadline, first.deadline + 25000);
            assert.equal(edits.length, 1);
            message.edit = async data => edits.push(data);
            release();
            await flush();
            assert.match(edits[1].embeds[0].description, /Time's up!/);
            assert.equal(daily.expireQuestion(server, user.id, first), false);
            assert.equal(timer.activeSession(user.id).progress.question.id, next.question.id);
        });

        it("rejects text sent before the next DM and keeps an unseen follow-up untimed", async function () {
            const { handleTrivia } = require("../src/trivia/handleTrivia");
            const first = await show();
            const replies = [];
            let deliver;
            const text = {
                content: "!answer " + ((correctOption(first.question) + 1) % 4 + 1),
                author: user, createdTimestamp: Date.now(),
                channel: { send: () => new Promise(resolve => { deliver = resolve; }) },
                reply: async data => replies.push(data)
            };
            const answer = handleTrivia(text);
            mock.timers.tick(30000);
            await handleTrivia(text);
            assert.match(replies[0], /No active quiz/);
            assert.equal((await startDailyChallenge(server, user.id)).deadline, null);
            deliver({ ...message, id: "next" });
            await answer;
            await handleTrivia(text);
            assert.match(replies[1], /no longer active/);
            assert.equal(daily.dailyStatus(server, user.id).answered, 1);
            assert.equal(timer.activeSession(user.id).progress.deadline, Date.now() + 25000);
        });

        it("expires despite failed edits and rejects late text and button submissions", async function () {
            for (const button of [true, false]) {
                message.edit = async () => { throw new Error("rate limited"); };
                const { question } = await show();
                mock.timers.tick(1000);
                await flush();
                message.edit = async data => edits.push(data);
                mock.timers.setTime(Date.now() + 24000);
                const interaction = button ? { message, deferUpdate: async () => {} } : null;
                const result = await timer.submitAnswer(server, user, question.id, correctOption(question), interaction);
                assert.ok(result.expired);
                assert.equal(getXP(server, user.id), 0);
                assert.equal(timer.activeSession(user.id), undefined);
            }
            assert.equal(daily.dailyStatus(server, user.id).answered, 2);
        });
    });

    async function click(menu, guildId, user, level = "Medium") {
        const buttons = menu.components[0].toJSON().components;
        assert.deepEqual(buttons.map(b => b.label), ["Easy", "Medium", "Hard"]);
        const event = require("../src/events/interactionCreate.js").default;
        let result;
        await event.execute({
            isButton: () => true, guildId, user,
            customId: buttons.find(b => b.label === level).custom_id,
            update: async data => assert.deepEqual(data.components, []),
            editReply: async data => { result = data; },
            reply: async data => { result = data; }
        });
        return result;
    }

    it("parses a Discord button packet and acknowledges it before contacting Gemini", async function () {
        const { Client, Events, InteractionResponseType } = require("discord.js");
        const { handleTrivia } = require("../src/trivia/handleTrivia");
        const event = require("../src/events/interactionCreate.js").default;
        const client = new Client({ intents: [] });
        try {
            const user = { id: "111111111111111111", username: "Tester" };
            const guild = { id: "222222222222222222" };
            const channel = {
    id: "333333333333333333",
    guild_id: guild.id,
    type: 0,
    isTextBased: () => true,
    isDMBased: () => false,
    isThread: () => false,
};
            let menu, button, dm;
            await handleTrivia({ content: "!interest chess", author: user, guild,
                reply: async data => { menu = data; } });
            const row = menu.components[0].toJSON();
            client.once(Events.InteractionCreate, value => { button = value; });
            // Exercise the library's gateway parser with a plain channel object.
            client.actions.InteractionCreate.handle({
                type: 3, id: "444444444444444444", application_id: "555555555555555555",
                version: 1, token: "test", entitlements: [], guild_id: guild.id,
                authorizing_integration_owners: { 0: guild.id },
                channel, channel_id: channel.id, member: { user, permissions: "0" },
                message: { id: "666666666666666666", channel_id: channel.id, components: [row] },
                data: { component_type: 2, custom_id: row.components[2].custom_id }
            });
            assert.ok(button.isButton());
            const order = [];
            client.rest.post = async (_, options) => order.push(options.body.type);
            global.fetch = async () => { order.push("Gemini"); return mockResponse(sample); };
            button.user.send = async data => { dm = data; };
            button.editReply = async () => order.push("done");
            await event.execute(button);
            assert.deepEqual(order, [InteractionResponseType.UpdateMessage, "Gemini", "done"]);
            assert.match(dm.embeds[0].footer.text, /Hard/);
        } finally {
            await client.destroy();
        }
    });

    it("protects buttons and applies difficulty to generation, resume and the next day", async function () {
        const { MessageFlags } = require("discord.js");
        const { handleTrivia } = require("../src/trivia/handleTrivia");
        const { getPreferences } = require("../src/trivia/interests");
        const guild = { id: "levels" };
        const dms = [], prompts = [];
        const author = { id: "learner", send: async m => dms.push(m.embeds[0]) };
        global.fetch = async (_, options) => {
            prompts.push(JSON.parse(options.body).systemInstruction.parts[0].text);
            return mockResponse(sample);
        };
        async function menu() {
            let response;
            await handleTrivia({ content: "!interest chess", guild, author, reply: async m => { response = m; } });
            return response;
        }
        const old = await menu();
        const current = await menu();
        assert.equal((await click(old, guild.id, author)).flags, MessageFlags.Ephemeral);
        assert.equal((await click(current, guild.id, { id: "other" })).flags, MessageFlags.Ephemeral);
        assert.equal(prompts.length, 0);
        let reminder;
        await handleTrivia({ content: "!daily", guild, author, reply: async m => { reminder = m; } });
        assert.match(reminder, /choose a difficulty/i);
        assert.equal(prompts.length, 0);
        await click(current, guild.id, author, "Easy");
        assert.equal((await click(current, guild.id, author)).flags, MessageFlags.Ephemeral);
        assert.match(prompts[0], /easy difficulty/);
        assert.match(dms[0].footer.text, /Easy/);
        const first = await startDailyChallenge(guild.id, author.id);
        const easyAnswer = answerDailyQuestion(guild.id, author.id, first.question.id, correctOption(first.question));
        assert.equal(easyAnswer.xpAwarded, 5);
        assert.equal(getXP(guild.id, author.id), 5);
        await click(await menu(), guild.id, author, "Hard");
        assert.match(prompts[1], /hard difficulty/);
        assert.match(dms[1].title, /Question 2\/5/);
        assert.match(dms[1].footer.text, /Hard/);
        assert.equal(getXP(guild.id, author.id), 5);
        assert.deepEqual(getPreferences(guild.id, author.id), { topic: "chess", difficulty: "hard" });
        assert.equal(getPreferences("another", author.id).difficulty, "medium");
        const second = await startDailyChallenge(guild.id, author.id);
        assert.equal(second.question.difficulty, "hard");
        const hardAnswer = answerDailyQuestion(guild.id, author.id, second.question.id, correctOption(second.question));
        assert.equal(hardAnswer.xpAwarded, 10);
        assert.equal(getXP(guild.id, author.id), 15);
        assert.equal(prompts.length, 2);
        db.prepare("UPDATE daily_challenges SET day = '2001-01-01' WHERE server_id = ?").run(guild.id);
        await startDailyChallenge(guild.id, author.id);
        assert.match(prompts[2], /hard difficulty/);
    });

    function present(server, user, progress) {
        if (!progress.deadline) {
            assert.ok(require("../src/trivia/dailyChallenge").markPresented(server, user, progress, "test"));
        }
    }

    function correctOption(question) {
        return question.options.findIndex(option => option.startsWith("Answer "));
    }

    it("resumes pre-upgrade rounds without generating or replacing questions", async function () {
        const { questionBank } = require("../src/trivia/questionBank");
        const { saveInterest } = require("../src/trivia/interests");
        const ids = questionBank.slice(0, 5).map(q => q.id);
        db.prepare(`INSERT INTO daily_challenges
            (server_id, user_id, day, question_ids, answered, history)
            VALUES ('legacy', 'player', date('now'), ?, 1, '[]')`).run(JSON.stringify(ids));
        delete process.env.GEMINI_API_KEY;
        const round = await startDailyChallenge("legacy", "player");
        assert.equal(round.question.id, ids[1]);
        assert.equal(round.answered, 1);
        present("legacy", "player", round);
        saveInterest("legacy", "player", "sports", "hard");
        const result = answerDailyQuestion("legacy", "player", round.question.id, questionBank[1].correctOptionIndex);
        assert.equal(result.xpAwarded, 5);
        assert.equal(getXP("legacy", "player"), 5);
    });

    it("resumes the same challenge", async function () {
        const first = await startDailyChallenge("server", "resume-user");
        const second = await startDailyChallenge("server", "resume-user");

        assert.equal(first.question.id, second.question.id);
        assert.equal(second.answered, 0);
        assert.equal(second.total, 5);
    });

    it("awards 7 XP once for a stored Medium question and rejects a repeated answer", async function () {
        const { saveInterest } = require("../src/trivia/interests");
        const first = await startDailyChallenge("server", "correct-user");
        present("server", "correct-user", first);
        saveInterest("server", "correct-user", "sports", "easy");
        const option = correctOption(first.question);

        const result = answerDailyQuestion(
            "server", "correct-user", first.question.id, option
        );

        assert.equal(result.xpAwarded, 7);
        assert.equal(getXP("server", "correct-user"), 7);
        assert.equal(result.progress.answered, 1);

        assert.throws(() => answerDailyQuestion(
            "server", "correct-user", first.question.id, option
        ), /no longer active/);

        assert.equal(getXP("server", "correct-user"), 7);
        assert.equal((await startDailyChallenge("server", "correct-user")).answered, 1);
    });

    it("gives no XP for a wrong answer but counts the question", async function () {
        const first = await startDailyChallenge("server", "wrong-user");
        present("server", "wrong-user", first);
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
            present("server", "limit-user", progress);
            progress = answerDailyQuestion(
                "server", "limit-user", id, correctOption(progress.question)
            ).progress;
        }

        assert.equal(progress.complete, true);
        assert.equal(getXP("server", "limit-user"), 35);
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
                return { id: 'science', edit: async () => {} };
            }
        };

        async function sendServer(content) {
            await event.execute({
                content,
                author: player,
                guild: { id: "science-server" },
                reply: async response => replies.push(response)
            }, client);

            const response = replies.pop();
            return response?.components ? click(response, "science-server", player) : response;
        }

        assert.match(
            (await sendServer("!interest science")).content,
            /Saved science/
        );

        assert.match(
            await sendServer("!interest @everyone"),
            /without mentions/
        );

        const firstPrompt = dmMessages[0].embeds[0];

        assert.match(firstPrompt.title, /Science: Question 1\/5/);

        assert.match(
            await sendServer("!daily status"),
            /science.*0\/5/
        );

        const first = await startDailyChallenge("science-server", player.id);
        const next = answerDailyQuestion("science-server", player.id, first.question.id, correctOption(first.question));
        await sendServer("!interest Formula 1");
        const replacement = dmMessages[1].embeds[0];
        assert.match(replacement.title, /Formula 1: Question 2\/5/);
        assert.equal(getXP("science-server", player.id), 7);
        assert.match(await sendServer("!daily status"), /Formula 1.*1\/5/);
        assert.throws(() => answerDailyQuestion("science-server", player.id, next.progress.question.id, 0), /no longer active/);
        await sendServer("!daily");
        assert.equal(dmMessages.length, 2);
        assert.deepEqual(dmMessages[1].embeds[0], replacement);
        await event.execute({
            content: "!answer " + (replacement.description.match(/(\d)\. B\n/)[1]),
            author: player, channel: { send: async m => dmMessages.push(m) },
            reply: async r => replies.push(r)
        }, client);
        assert.match(dmMessages[2].embeds[0].title, /Formula 1: Question 3\/5/);
        assert.equal(getXP("science-server", player.id), 7);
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
                id: "smoke",
                edit: async () => {},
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

        const selected = await click(publicReplies[0], message.guild.id, player);
        assert.match(selected.content, /Medium.*Check your DM for your daily challenge!/);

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
            /Correct! \+7 XP/
        );

        assert.equal(dmReplies.length, 0);
        assert.equal(getXP("smoke-server", player.id), 7);

        // Check XP using the existing level command.
        await event.execute({
            ...message,
            content: "!level <@12345>",
            mentions: { users: { first: () => player } }
        }, client);

        assert.match(publicReplies[1], /Total XP: 7\b/);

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
        assert.ok(leaderboardReply.includes("(7 XP)"));
    });
    it("allows a player to answer a daily challenge using buttons", async function () {
        const messageEvent =
            require("../src/events/messageCreate.js").default;

        const interactionEvent =
            require("../src/events/interactionCreate.js").default;

        const player = {
            id: "button-player",
            bot: false,
            send: async response => {
                dmMessages.push(response);
            }
        };

        const dmMessages = [];
        const publicReplies = [];

        const serverId = "button-server";

        const guild = {
            id: serverId,
            roles: {
                cache: {
                    get: () => undefined
                }
            },
            members: {
                fetch: async () => member
            }
        };

        const member = {
            guild,
            roles: {
                cache: {
                    has: () => false
                },
                add: async () => {},
                remove: async () => {}
            }
        };

        const client = {
            user: { id: "99999" },
            guilds: {
                fetch: async () => guild
            }
        };

        // Start today's challenge.
// Start today's challenge and display difficulty selection.
await messageEvent.execute({
    content: "!daily sports",
    author: player,
    guild: { id: serverId },
    reply: async response => {
        publicReplies.push(response);
    }
}, client);

// Select Medium difficulty to start the quiz.
assert.equal(publicReplies.length, 1);
await click(publicReplies[0], serverId, player, "Medium");

// Verify that the quiz was delivered by DM.
assert.equal(dmMessages.length, 1);

        // Verify that four answer buttons were created.
        const firstPrompt = dmMessages[0];
        const buttons = firstPrompt.components[0].components;

        assert.equal(buttons.length, 4);

        const progress = await startDailyChallenge(serverId, player.id);
        const correctIndex = correctOption(progress.question);

        const correctButton = buttons.find(button =>
            button.toJSON().custom_id.endsWith(`:${correctIndex}`)
          );

        assert.ok(correctButton);

        // Simulate clicking the correct answer.
        let updatedPayload;
        const interactionReplies = [];

        const interaction = {
            isButton: () => true,
            customId: correctButton.toJSON().custom_id,
            guildId: null,
            user: player,

            update: async payload => {
                updatedPayload = payload;
            },

            reply: async response => {
                interactionReplies.push(response);
            }
        };

        await interactionEvent.execute(interaction, client);

        // Verify feedback and the next question.
        assert.match(
            updatedPayload.embeds[0].description,
            /Correct! \+7 XP/
        );

        assert.equal(
            updatedPayload.embeds[0].title,
            "🏆 Sports: Question 2/5"
        );

        assert.equal(updatedPayload.components[0].components.length, 4);
        assert.equal(getXP(serverId, player.id), 7);

        // Try clicking the old button again.
        await interactionEvent.execute(interaction, client);

        assert.equal(getXP(serverId, player.id), 7);
        assert.equal(interactionReplies.length, 1);

        // Verify that another player cannot use this player's button.
        const otherPlayerInteraction = {
            ...interaction,
            user: { id: "another-player" }
        };

        await interactionEvent.execute(otherPlayerInteraction, client);

        assert.equal(getXP(serverId, player.id), 7);
        assert.equal(interactionReplies.length, 2);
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
        const author = { id: user, send: async response => dms.push(response.embeds[0]) };
        const send = content => handleTrivia({
            content, guild: { id: server }, author,
            reply: async response => response.components && click(response, server, author)
        });
        await send("!interest Japanese   street food");
        await Promise.all([send("!daily"), send("!daily")]);
        assert.equal(calls, 1);
        assert.match(dms[0].footer.text, /AI-generated/);
        assert.match(dms[0].description, /Movie question 0/);
        assert.equal(dms.length, 1);
        assert.match(dms[0].description, /25s/);
        delete process.env.GEMINI_API_KEY;
        let progress = await startDailyChallenge(server, user, "sports");
        for (let i = 0; i < 5; i++) {
            assert.equal(progress.question.correctOptionIndex, undefined);
            const id = progress.question.id;
            const choice = progress.question.options.indexOf(i === 0 ? "B" : sample[i].answer);
            present(server, user, progress);
            const result = answerDailyQuestion(server, user, id, choice);
            assert.equal(result.correct, i !== 0);
            assert.equal(result.correctAnswer, sample[i].answer);
            assert.throws(() => answerDailyQuestion(server, user, id, choice));
            progress = result.progress;
        }
        assert.equal(getXP(server, user), 28);
        assert.deepEqual(dailyStatus(server, user), { topic: "Japanese street food", answered: 5, total: 5 });
        await send("!interest guitar");
        assert.equal(require("../src/trivia/interests").getInterest(server, user), "guitar");
        assert.equal(dailyStatus(server, user).answered, 5);
        assert.equal(getXP(server, user), 28);
    });

    it("keeps the prior quiz on failure and ignores late replies for superseded interests", async function () {
        const { getInterest } = require("../src/trivia/interests");
        const change = topic => startDailyChallenge("switch", "user", topic, { changeInterest: true });
        const original = await change("cricket");
        global.fetch = async () => ({ ok: false, status: 429 });
        assert.equal(await change("running"), null);
        assert.equal(getInterest("switch", "user"), "cricket");
        assert.deepEqual(await startDailyChallenge("switch", "user"), original);
        let finish;
        global.fetch = () => new Promise(resolve => { finish = resolve; });
        const slow = change("baseball");
        global.fetch = async () => mockResponse(sample);
        const latest = await change("swimming");
        finish(mockResponse(sample));
        assert.equal(await slow, undefined);
        assert.equal(getInterest("switch", "user"), "swimming");
        assert.deepEqual(await startDailyChallenge("switch", "user"), latest);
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
        const send = (content, id = "custom") => {
            const author = { id, send: async response => prompts.push(response.embeds[0]) };
            return handleTrivia({
                content, guild: { id: "custom-server" }, author,
                reply: async value => replies.push(value.components
                    ? (await click(value, "custom-server", author)).content : value)
            });
        };
        require("../src/trivia/interests").saveInterest("custom-server", "custom", "Ancient Rome");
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
