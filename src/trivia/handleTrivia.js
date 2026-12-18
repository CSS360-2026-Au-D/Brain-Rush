import {
    startDailyChallenge,
    dailyStatus,
    answerDailyQuestion
} from "./dailyChallenge.js";

import { randomUUID } from "node:crypto";
import {
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    MessageFlags
} from "discord.js";
import { difficulties, validTopic } from "./interests.js";
import { updateMemberRank } from "../xp/rankManager";
import { calculateLevel } from "../xp/xpManager";
import { getXP } from "../xp/xpStorage";
import {
    buildQuestionEmbed,
    buildQuestionComponents
} from "./quizPresentation.js";

// Store each user's active DM quiz session.
const activeSessions = new Map();

// Keep button answers and text answers synchronized.
export function updateActiveSession(userId, session) {
    if (session) {
        activeSessions.set(userId, session);
    } else {
        activeSessions.delete(userId);
    }
}

const choices = new Map();

const label = value =>
    value.charAt(0).toUpperCase() + value.slice(1);

async function offerDifficulty(message, topic, changeInterest) {
    const key = `${message.guild.id}:${message.author.id}`;
    const id = randomUUID();

    const styles = {
        easy: ButtonStyle.Success,
        medium: ButtonStyle.Primary,
        hard: ButtonStyle.Danger
    };

    const row = new ActionRowBuilder().addComponents(
        difficulties.map(level =>
            new ButtonBuilder()
                .setCustomId(`quiz:${id}:${level}`)
                .setLabel(label(level))
                .setStyle(styles[level])
        )
    );

    choices.set(key, { id, topic, changeInterest });

    setTimeout(() => {
        if (choices.get(key)?.id === id) {
            choices.delete(key);
        }
    }, 5 * 60 * 1000).unref();

    await message.reply({
        content: `Choose a difficulty for **${topic}**. Choose within 5 minutes.`,
        components: [row],
        allowedMentions: { repliedUser: false }
    });
}

export async function handleDifficulty(interaction) {
    const [, id, difficulty] = interaction.customId.split(":");
    const key = `${interaction.guildId}:${interaction.user.id}`;
    const choice = choices.get(key);

    if (
        !choice ||
        choice.id !== id ||
        !difficulties.includes(difficulty)
    ) {
        return interaction.reply({
            content: "This choice expired or belongs to another player. Use `!interest <topic>` for your own buttons.",
            flags: MessageFlags.Ephemeral
        });
    }

    // Consume before awaiting Discord so a double click cannot start a second request.
    choices.delete(key);

    const { topic, changeInterest } = choice;

    await interaction.update({
        content: `${topic} • ${label(difficulty)} — Preparing your quiz…`,
        components: []
    });

    const result = await deliverQuiz(
        interaction.guildId,
        interaction.user,
        topic,
        { changeInterest, difficulty }
    );

    await interaction.editReply({
        content: `${topic} • ${label(difficulty)} — ${result}`,
        components: []
    });
}

async function deliverQuiz(serverId, author, topic, options) {
    const progress = await startDailyChallenge(
        serverId,
        author.id,
        topic,
        options
    );

    if (progress === undefined) {
        return "A newer topic or difficulty was selected.";
    }

    if (options.changeInterest && progress?.complete) {
        return "Saved for tomorrow. You've answered all five questions today.";
    }

    if (!progress) {
        return options.changeInterest
            ? "I couldn't generate that quiz. Your progress and preferences are unchanged. Retry with `!interest <topic>`."
            : "I couldn't generate a quiz for that topic. Try again later. Your daily attempt is still available.";
    }

    try {
        await author.send({
            embeds: [buildQuestionEmbed(progress)],
            components: buildQuestionComponents(
                progress,
                serverId,
                author.id
            )
        });
    } catch (error) {
        if (error.code === 50007) {
            return "Enable direct messages from server members, then use `!daily` to resume.";
        }
        throw error;
    }

    if (progress.complete) {
        activeSessions.delete(author.id);
    } else {
        activeSessions.set(author.id, {
            serverId,
            questionId: progress.question.id
        });
    }

    return options.changeInterest
        ? `Saved ${topic}. Check your DM for question ${progress.answered + 1}/${progress.total}!`
        : "Check your DM for your daily challenge!";
}

export async function handleTrivia(message, client) {
    const parts = message.content.trim().split(/\s+/);
    const command = parts[0].toLowerCase();

    if (!["!interest", "!daily", "!answer"].includes(command)) {
        return false;
    }

    try {
        if (command === "!interest" || command === "!daily") {
            const changeInterest = command === "!interest";

            if (!message.guild) {
                await message.reply(
                    "Please use this command in a server channel."
                );
                return true;
            }

            const topic = parts.slice(1).join(" ") || undefined;

            // Show today's challenge progress.
            if (!changeInterest && topic?.toLowerCase() === "status") {
                const status = dailyStatus(
                    message.guild.id,
                    message.author.id
                );

                await message.reply(
                    status
                        ? `Today's ${status.topic} challenge: ${status.answered}/${status.total} answered.`
                        : "No challenge started today. Use `!daily` to begin."
                );

                return true;
            }

            if ((changeInterest || topic) && !validTopic(topic)) {
                await message.reply(
                    "Enter a topic up to 80 characters without mentions or links, like `!interest Formula 1` or `!daily ancient Egypt`."
                );
                return true;
            }

            const serverId = message.guild.id;
            const userId = message.author.id;

            // New interests and new daily topics offer difficulty selection.
            if (changeInterest || (topic && !dailyStatus(serverId, userId))) {
                await offerDifficulty(message, topic, changeInterest);
                return true;
            }

            if (choices.has(`${serverId}:${userId}`)) {
                await message.reply(
                    "Choose a difficulty using your latest buttons first, or use `!interest <topic>` to choose again."
                );
                return true;
            }

            const result = await deliverQuiz(
                serverId,
                message.author,
                topic,
                {}
            );

            await message.reply({
                content: result,
                allowedMentions: { repliedUser: false }
            });

            return true;
        }

        // Answers must be submitted in DM.
        if (message.guild) {
            await message.reply(
                "Please answer your daily challenge in DM. Use `!daily` in a server to start."
            );
            return true;
        }

        if (
            parts.length !== 2 ||
            !/^[1-4]$/.test(parts[1])
        ) {
            await message.reply(
                "Please type `!answer` followed by 1, 2, 3, or 4."
            );
            return true;
        }

        // Find this user's active challenge.
        const session = activeSessions.get(message.author.id);

        if (!session) {
            await message.reply(
                "No active quiz session found. Please use `!daily` in a server to start or resume your challenge."
            );
            return true;
        }

        // Submit the answer using the existing validation and XP logic.
        const result = answerDailyQuestion(
            session.serverId,
            message.author.id,
            session.questionId,
            Number(parts[1]) - 1
        );

        const feedback = result.correct
            ? `✅ Correct! +${result.xpAwarded} XP.`
            : `❌ Incorrect. The correct answer was: ${result.correctAnswer}.`;

        // Send a new DM message with feedback and the next question.
        await message.channel.send({
            embeds: [
                buildQuestionEmbed(result.progress, feedback)
            ],
            components: buildQuestionComponents(
                result.progress,
                session.serverId,
                message.author.id
            )
        });

        // Update or end the active session.
        if (result.progress.complete) {
            activeSessions.delete(message.author.id);
        } else {
            activeSessions.set(message.author.id, {
                serverId: session.serverId,
                questionId: result.progress.question.id
            });
        }

        // Check for rank advancement after a correct answer.
        if (result.correct && result.xpAwarded > 0) {
            try {
                const guild = await client.guilds.fetch(session.serverId);
                const member = await guild.members.fetch(message.author.id);

                const xp = getXP(session.serverId, message.author.id);
                const level = calculateLevel(xp);

                const newRank = await updateMemberRank(member, level);

                if (newRank) {
                    await message.reply(
                        `🏆 Congratulations ${message.author}! ` +
                        `You have unlocked the ${newRank.name} rank!`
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

        if (expectedMessages.includes(error.message)) {
            await message.reply(error.message);
        } else {
            console.error("Trivia command failed:", error);

            await message.reply(
                "Something went wrong. Please try your command again."
            );
        }
    }

    return true;
}
