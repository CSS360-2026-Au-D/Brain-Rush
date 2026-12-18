import { MessageFlags } from "discord.js";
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
