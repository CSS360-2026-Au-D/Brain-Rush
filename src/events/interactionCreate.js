import { MessageFlags } from "discord.js";
import {
    joinBattle,
    setBattleReady,
    startBattle,
    submitBattleAnswer,
    advanceBattleQuestion,
    kickBattlePlayer
} from "../trivia/battle.js";
import { getActiveBattle, getBattleById, getBattlePlayers, getBattleQuestion, getBattleResults } from "../trivia/battle.js";
import { buildBattleLobbyEmbed, buildBattleLobbyComponents, buildBattleQuestionEmbed, buildBattleQuestionComponents, buildBattleResultsEmbed } from "../trivia/battlePresentation.js";
import { handleDifficulty } from "../trivia/handleTrivia";

import { getLeaderboard, getXP } from "../xp/xpStorage";
import { calculateLevel } from "../xp/xpManager";
import { updateMemberRank } from "../xp/rankManager";

import { answerDailyQuestion } from "../trivia/dailyChallenge.js";
import {
    buildQuestionEmbed,
    buildQuestionComponents
} from "../trivia/quizPresentation.js";
import { updateActiveSession } from "../trivia/handleTrivia.js";

async function updateBattleMessage(client, battleId) {
    const battle = getBattleById(battleId);

    if (!battle || !battle.message_id) {
        console.error("Battle message information is missing:", battleId);
        return false;
    }

    const channel = await client.channels.fetch(battle.channel_id);
    if (!channel || !channel.messages) {
        console.error("Battle channel could not be found:", battle.channel_id);
        return false;
    }

    const message = await channel.messages.fetch(battle.message_id);

    if (battle.status === "completed") {
        const results = getBattleResults(battleId);

        if (!results.ok) {
            return false;
        }

        await message.edit({
            embeds: [buildBattleResultsEmbed(results.players)],
            components: []
        });

        return true;
    }

    if (battle.status !== "in_progress") {
        return false;
    }

    const question = getBattleQuestion(
        battleId,
        battle.current_question
    );

    if (!question) {
        return false;
    }

    const players = getBattlePlayers(battleId);

    await message.edit({
        embeds: [
            buildBattleQuestionEmbed(
                battle,
                question,
                battle.current_question,
                players
            )
        ],
        components: buildBattleQuestionComponents(
            battleId,
            battle.current_question,
            question
        )
    });

    return true;
}

function scheduleBattleTimeout(client, battleId, questionIndex) {
    client.battleTimers ??= new Map();

    const existingTimer = client.battleTimers.get(battleId);
    if (existingTimer) {
        clearTimeout(existingTimer);
    }

    const battle = getBattleById(battleId);

    if (!battle || battle.status !== "in_progress") {
        return;
    }

    const questionStartedAt = Date.parse(battle.question_started_at);
    const questionDuration = 15 * 1000;

    const elapsed = Number.isFinite(questionStartedAt)
        ? Date.now() - questionStartedAt
        : questionDuration;

    const remaining = Math.max(0, questionDuration - elapsed);

    const timer = setTimeout(async () => {
        client.battleTimers.delete(battleId);

        try {
            const result = await advanceAndUpdateBattle(
                client,
                battleId,
                questionIndex
            );

            if (!result.ok && result.reason === "question_still_active") {
                scheduleBattleTimeout(client, battleId, questionIndex);
            }
        } catch (error) {
            console.error("Battle timeout failed:", error);
        }
    }, remaining);

    client.battleTimers.set(battleId, timer);
}
async function advanceAndUpdateBattle(client, battleId, questionIndex) {
    const result = advanceBattleQuestion(battleId, questionIndex);

    if (!result.ok) {
        return result;
    }

    client.battleTimers ??= new Map();

    const existingTimer = client.battleTimers.get(battleId);
    if (existingTimer) {
        clearTimeout(existingTimer);
        client.battleTimers.delete(battleId);
    }

    if (!result.completed) {
        scheduleBattleTimeout(
            client,
            battleId,
            result.currentQuestion
        );
    }

    await updateBattleMessage(client, battleId);

    return result;
}

const event = {
    name: "interactionCreate",

    async execute(interaction, client) {
        // Handle daily quiz answer buttons.
        if (interaction.isButton?.() && interaction.customId.startsWith("daily:")) {
            const [, serverId, userId, questionId, optionIndexText] =
                interaction.customId.split(":");

            if (
                !serverId ||
                !userId ||
                userId !== interaction.user.id ||
                !questionId ||
                !/^[0-3]$/.test(optionIndexText)
            ) {
                await interaction.reply({
                    content: "This quiz button is invalid.",
                    ephemeral: true
                });
                return;
            }

            // Daily quiz answers are only allowed in DM.
            if (interaction.guildId) {
                await interaction.reply({
                    content: "Please answer your daily challenge in DM.",
                    ephemeral: true
                });
                return;
            }

            try {
                const result = answerDailyQuestion(
                    serverId,
                    interaction.user.id,
                    questionId,
                    Number(optionIndexText)
                );

                const feedback = result.correct
                    ? `✅ Correct! +${result.xpAwarded} XP.`
                    : `❌ Incorrect. The correct answer was: ${result.correctAnswer}.`;

                if (result.progress.complete) {
                    updateActiveSession(interaction.user.id, null);
                } else {
                    updateActiveSession(interaction.user.id, {
                        serverId,
                        questionId: result.progress.question.id
                    });
                }

                await interaction.update({
                    embeds: [
                        buildQuestionEmbed(result.progress, feedback)
                    ],
                    components: buildQuestionComponents(
                        result.progress,
                        serverId,
                        interaction.user.id
                    )
                });

                if (result.correct && result.xpAwarded > 0) {
                    try {
                        const guild = await client.guilds.fetch(serverId);
                        const member = await guild.members.fetch(
                            interaction.user.id
                        );

                        const xp = getXP(serverId, interaction.user.id);
                        const level = calculateLevel(xp);
                        const newRank = await updateMemberRank(member, level);

                        if (newRank) {
                            await interaction.user.send(
                                `🏆 Congratulations! You have unlocked the ${newRank.name} rank!`
                            );
                        }
                    } catch (error) {
                        console.error("Could not update trivia rank:", error);
                    }
                }
            } catch (error) {
                const expectedMessages = [
                    "Start today's challenge with !daily.",
                    "You finished today's five questions!",
                    "That question is no longer active."
                ];

                const message = expectedMessages.includes(error.message)
                    ? error.message
                    : "This answer could not be submitted. Please try the current quiz question.";

                if (!expectedMessages.includes(error.message)) {
                    console.error("Quiz button interaction failed:", error);
                }

                await interaction.reply({
                    content: message,
                    ephemeral: true
                });
            }

            return;
        }

        // Handle Multiplayer Battle kick menu.
        if (
            interaction.isStringSelectMenu?.() &&
            interaction.customId.startsWith("battle:kick:")
        ) {
            const [, , battleId] = interaction.customId.split(":");
            const targetUserId = interaction.values?.[0];

            if (!interaction.guildId || !battleId || !targetUserId) {
                await interaction.reply({
                    content: "This kick menu selection is invalid.",
                    ephemeral: true
                });
                return;
            }

            try {
                const result = kickBattlePlayer(
                    battleId,
                    interaction.user.id,
                    targetUserId
                );

                if (!result.ok) {
                    const messages = {
                        not_available: "This Battle lobby is no longer available.",
                        not_host: "Only the Host can kick players.",
                        cannot_kick_host: "The Host cannot kick themselves.",
                        player_not_found: "That player is no longer in this lobby."
                    };

                    await interaction.reply({
                        content: messages[result.reason] ??
                            "This player could not be removed.",
                        ephemeral: true
                    });
                    return;
                }

                const battle = getBattleById(battleId);
                const players = getBattlePlayers(battleId);

                await interaction.update({
                    embeds: [buildBattleLobbyEmbed(battle, players)],
                    components: buildBattleLobbyComponents(
                        battleId,
                        players,
                        battle.host_id
                    )
                });
            } catch (error) {
                console.error("Battle kick interaction failed:", error);

                if (!interaction.replied && !interaction.deferred) {
                    await interaction.reply({
                        content: "Something went wrong while removing that player.",
                        ephemeral: true
                    });
                }
            }

            return;
        }

        // Handle Multiplayer Battle buttons.
        if (interaction.isButton?.() && interaction.customId.startsWith("battle:")) {

            // Handle Battle answer buttons.
            if (interaction.customId.startsWith("battle:answer:")) {
                const [, , battleId, questionIndexText, optionIndexText] =
                    interaction.customId.split(":");

                if (
                    !interaction.guildId ||
                    !battleId ||
                    !/^\d+$/.test(questionIndexText ?? "") ||
                    !/^[0-3]$/.test(optionIndexText ?? "")
                ) {
                    await interaction.reply({
                        content: "This Battle answer button is invalid.",
                        ephemeral: true
                    });
                    return;
                }

                try {
                    const battle = getBattleById(battleId);
                    const questionIndex = Number(questionIndexText);

                    if (
                        !battle ||
                        battle.status !== "in_progress" ||
                        battle.current_question !== questionIndex
                    ) {
                        await interaction.reply({
                            content: "This question is no longer active.",
                            ephemeral: true
                        });
                        return;
                    }

                    const result = submitBattleAnswer(
                        battleId,
                        interaction.user.id,
                        Number(optionIndexText)
                    );

                    if (!result.ok) {
                        const messages = {
                            not_in_progress: "This Battle is no longer in progress.",
                            not_joined: "You are not an active player in this Battle.",
                            time_expired: "Time is up! This question has ended.",
                            no_question: "This question could not be found.",
                            invalid_option: "That answer option is invalid.",
                            round_finished: "This question has already been won.",
                            already_answered: "You have already answered this question.",
                            question_still_active: "This question is still active."
                        };

                        await interaction.reply({
                            content: messages[result.reason] ??
                                "Your answer could not be submitted.",
                            ephemeral: true
                        });
                        return;
                    }

                    if (!result.correct) {
                        await interaction.reply({
                            content: "❌ Incorrect! No Battle Points awarded.",
                            ephemeral: true
                        });
                        return;
                    }

                    await interaction.deferUpdate();

                    if (result.won) {
                        await advanceAndUpdateBattle(
                            client,
                            battleId,
                            questionIndex
                        );
                    }

                } catch (error) {
                    console.error("Battle answer failed:", error);

                    if (!interaction.replied && !interaction.deferred) {
                        await interaction.reply({
                            content: "Something went wrong while submitting your answer.",
                            ephemeral: true
                        });
                    }
                }

                return;
            }

            const [, action, battleId] = interaction.customId.split(":");

            if (
                !interaction.guildId ||
                !battleId ||
                !["join", "ready", "start"].includes(action)
            ) {
                await interaction.reply({
                    content: "This Battle button is invalid.",
                    ephemeral: true
                });
                return;
            }

            try {
                let result;

                if (action === "join") {
                    result = joinBattle(battleId, interaction.user.id);
                } else if (action === "ready") {
                    result = setBattleReady(battleId, interaction.user.id, true);
                } else {
                    result = startBattle(battleId, interaction.user.id);
                }

                if (!result.ok) {
                    const messages = {
                        not_available: "This Battle is no longer accepting changes.",
                        kicked: "You were removed from this Battle and cannot rejoin.",
                        already_joined: "You have already joined this Battle.",
                        not_joined: "Join the Battle before marking yourself Ready.",
                        full: "This Battle is full. It can have up to 10 players.",
                        not_host: "Only the Host can start this Battle.",
                        not_enough_players: "At least 2 players are required to start.",
                        not_all_ready: "Every player must click Ready before the Battle can start."
                    };

                    await interaction.reply({
                        content: messages[result.reason] ?? "Your Battle action could not be completed.",
                        ephemeral: true
                    });
                    return;
                }

                if (action === "start") {
                    const question = getBattleQuestion(battleId, 0);
                    const players = getBattlePlayers(battleId);

                    if (!question) {
                        await interaction.reply({
                            content: "The first Battle question could not be loaded.",
                            ephemeral: true
                        });
                        return;
                    }

                    const battle = {
                        id: battleId,
                        host_id: interaction.user.id
                    };

                    scheduleBattleTimeout(client, battleId, 0);

                    await interaction.update({
                        embeds: [
                            buildBattleQuestionEmbed(battle, question, 0, players)
                        ],
                        components: buildBattleQuestionComponents(
                            battleId,
                            0,
                            question
                        )
                    });
                } else {
                    const battle = getActiveBattle(interaction.channelId);

                    if (!battle || battle.id !== battleId || battle.status !== "lobby") {
                        await interaction.reply({
                            content: "This Battle lobby is no longer active.",
                            ephemeral: true
                        });
                        return;
                    }

                    const players = getBattlePlayers(battleId);

                    await interaction.update({
                        embeds: [buildBattleLobbyEmbed(battle, players)],
                        components: buildBattleLobbyComponents(battleId, players, battle.host_id)
                    });
                }
            } catch (error) {
                console.error("Battle interaction failed:", error);

                if (!interaction.replied && !interaction.deferred) {
                    await interaction.reply({
                        content: "Something went wrong while updating the Battle.",
                        ephemeral: true
                    });
                }
            }

            return;
        }

        // Handle difficulty selection buttons from the school main branch.
        if (interaction.isButton?.() && interaction.customId.startsWith("quiz:")) {
            try {
                await handleDifficulty(interaction);
            } catch (error) {
                console.error("Difficulty selection failed", error.code ?? error.name);
                if (interaction.replied) {
                    await interaction.editReply({
                        content: "Could not send the quiz. Try `!daily` to resume.",
                        components: []
                    }).catch(() => {});
                }
            }
            return;
        }

        // Keep existing slash-command behavior.
        if (!interaction.isChatInputCommand()) {
            return;
        }

        if (interaction.commandName === "leaderboard") {
            const serverId = interaction.guildId;

            if (!serverId) {
                await interaction.reply({
                    content: "This command can only be used in a server.",
                    flags: MessageFlags.Ephemeral
                });
                return;
            }

            const leaderboard = getLeaderboard(serverId, 10);

            if (leaderboard.length === 0) {
                await interaction.reply("The leaderboard is currently empty!");
                return;
            }

            const lines = await Promise.all(
                leaderboard.map(async (entry, index) => {
                    const member = await interaction.guild.members
                        .fetch(entry.userId)
                        .catch(() => null);

                    const username = member
                        ? member.displayName
                        : `Unknown User (${entry.userId})`;

                    const level = calculateLevel(entry.xp);

                    return `${index + 1}. **${username}** — Level ${level} (${entry.xp} XP)`;
                })
            );

            await interaction.reply(
                "**🏆 Server Leaderboard**\n\n" + lines.join("\n")
            );
        }
    },
};

export default event;
