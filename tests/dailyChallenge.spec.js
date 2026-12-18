const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

describe("Daily sports challenges", function () {
    let db;
    let startDailyChallenge;
    let answerDailyQuestion;
    let getXP;
    let questionBank;
    let temporaryFolder;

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

            ({ questionBank } = require(
                path.join(projectFolder, "src/trivia/questionBank.js")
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

    function correctOption(questionId) {
        return questionBank.find(q => q.id === questionId)
            .correctOptionIndex;
    }

    it("resumes the same challenge", function () {
        const first = startDailyChallenge("server", "resume-user");
        const second = startDailyChallenge("server", "resume-user");

        assert.equal(first.question.id, second.question.id);
        assert.equal(second.answered, 0);
        assert.equal(second.total, 5);
    });

    it("awards 10 XP once and rejects a repeated answer", function () {
        const first = startDailyChallenge("server", "correct-user");
        const option = correctOption(first.question.id);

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

    it("gives no XP for a wrong answer but counts the question", function () {
        const first = startDailyChallenge("server", "wrong-user");
        const wrongOption = (correctOption(first.question.id) + 1) % 4;

        const result = answerDailyQuestion(
            "server", "wrong-user", first.question.id, wrongOption
        );

        assert.equal(result.correct, false);
        assert.equal(result.xpAwarded, 0);
        assert.equal(getXP("server", "wrong-user"), 0);
        assert.equal(result.progress.answered, 1);
    });

    it("stops after five questions, even when started again", function () {
        let progress = startDailyChallenge("server", "limit-user");

        for (let i = 0; i < 5; i++) {
            const id = progress.question.id;
            progress = answerDailyQuestion(
                "server", "limit-user", id, correctOption(id)
            ).progress;
        }

        assert.equal(progress.complete, true);
        assert.equal(getXP("server", "limit-user"), 50);
        assert.equal(
            startDailyChallenge("server", "limit-user").complete,
            true
        );

        assert.throws(() => answerDailyQuestion(
            "server", "limit-user", "sports-01", 0
        ), /finished/);
    });

    it("keeps different users and servers separate", function () {
        assert.equal(
            startDailyChallenge("server", "another-user").answered,
            0
        );

        assert.equal(
            startDailyChallenge("another-server", "correct-user").answered,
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
            await sendServer("!interest music"),
            /interest sports.*interest science/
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

        const client = { user: { id: "99999" } };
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

        const firstProgress = startDailyChallenge(
            "smoke-server",
            player.id
        );

        assert.equal(firstProgress.answered, 0);

        const answerNumber =
            correctOption(firstProgress.question.id) + 1;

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
        await messageEvent.execute({
            content: "!daily sports",
            author: player,
            guild: { id: serverId },
            reply: async response => {
                publicReplies.push(response);
            }
        }, client);

        assert.equal(dmMessages.length, 1);

        // Verify that four answer buttons were created.
        const firstPrompt = dmMessages[0];
        const buttons = firstPrompt.components[0].components;

        assert.equal(buttons.length, 4);

        const progress = startDailyChallenge(serverId, player.id);
        const correctIndex = correctOption(progress.question.id);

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
            /Correct! \+10 XP/
        );

        assert.equal(
            updatedPayload.embeds[0].title,
            "🏆 Sports: Question 2/5"
        );

        assert.equal(updatedPayload.components[0].components.length, 4);
        assert.equal(getXP(serverId, player.id), 10);

        // Try clicking the old button again.
        await interactionEvent.execute(interaction, client);

        assert.equal(getXP(serverId, player.id), 10);
        assert.equal(interactionReplies.length, 1);

        // Verify that another player cannot use this player's button.
        const otherPlayerInteraction = {
            ...interaction,
            user: { id: "another-player" }
        };

        await interactionEvent.execute(otherPlayerInteraction, client);

        assert.equal(getXP(serverId, player.id), 10);
        assert.equal(interactionReplies.length, 2);
    });
});

