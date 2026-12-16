
import {
    startDailyChallenge,
    dailyStatus,
    answerDailyQuestion
} from "./dailyChallenge.js";

import { saveInterest, validTopic } from "./interests.js";
import { updateMemberRank } from "../xp/rankManager";
import { calculateLevel } from "../xp/xpManager";
import { getXP } from "../xp/xpStorage";

// Store each user's active DM quiz session.
const activeSessions = new Map();

function buildQuestionEmbed(progress, feedback = "") {
    if (progress.complete) {
        return {
            title: "🏆 Daily Challenge Complete!",
            description:
                `${feedback ? `${feedback}\n\n` : ""}` +
                `You finished today's ${progress.total} questions!\n\n` +
                "Come back after midnight UTC for your next challenge.",
            color: 0x57F287
        };
    }

    const question = progress.question;
    const title =
        question.topic.charAt(0).toUpperCase() +
        question.topic.slice(1);

    const choices = question.options
        .map((option, index) => `${index + 1}. ${option}`)
        .join("\n");

    return {
        title: `🏆 ${title}: Question ${progress.answered + 1}/${progress.total}`,
        description:
            `${feedback ? `${feedback}\n\n` : ""}` +
            `${question.question}\n\n${choices}\n\n` +
            "**Simply type** `!answer 1`, `!answer 2`, " +
            "`!answer 3`, or `!answer 4` in this DM.",
        color: 0x5865F2,
        footer: { text: question.generated ? "AI-generated trivia" : "Brain-Rush question bank" }
    };
}

export async function handleTrivia(message, client) {
    const parts = message.content.trim().split(/\s+/);
    const command = parts[0].toLowerCase();

    if (!["!interest", "!daily", "!answer"].includes(command)) {
        return false;
    }

    try {
        // Save the user's preferred trivia topic.
        if (command === "!interest") {
            if (!message.guild) {
                await message.reply(
                    "Please set your interest in a server channel."
                );
                return true;
            }

            const topic = parts.slice(1).join(" ") || undefined;

            if (!validTopic(topic)) {
                await message.reply(
                    "Enter a topic up to 80 characters without mentions or links, like `!interest Formula 1` or `!daily ancient Egypt`."
                );
                return true;
            }

            saveInterest(
                message.guild.id,
                message.author.id,
                topic
            );

            await message.reply(
                `Saved ${topic} for your next new daily challenge in this server.`
            );

            return true;
        }

        // Start or check a daily challenge in a server.
        if (command === "!daily") {
            if (!message.guild) {
                await message.reply(
                    "Please use `!daily` in a server channel to start your challenge."
                );
                return true;
            }

            const topic = parts.slice(1).join(" ") || undefined;

            // Show today's challenge progress.
            if (topic?.toLowerCase() === "status") {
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

            if (topic && !validTopic(topic)) {
                await message.reply(
                    "Enter a topic up to 80 characters without mentions or links, like `!interest Formula 1` or `!daily ancient Egypt`."
                );
                return true;
            }

            const serverId = message.guild.id;
            const userId = message.author.id;

            const progress = await startDailyChallenge(
                serverId,
                userId,
                topic
            );

            if (!progress) {
                await message.reply("I couldn't generate a quiz for that topic. Try a different topic or retry later. Your daily attempt is still available.");
                return true;
            }

            // Send the question directly to the user's DM.
            try {
                await message.author.send({
                    embeds: [buildQuestionEmbed(progress)]
                });
            } catch (error) {
                if (error.code === 50007) {
                    await message.reply(
                        "I couldn't send you a DM. Please enable direct messages from server members and try again."
                    );
                    return true;
                }

                throw error;
            }

            // Remember the user's active question.
            if (progress.complete) {
                activeSessions.delete(userId);
            } else {
                activeSessions.set(userId, {
                    serverId,
                    questionId: progress.question.id
                });
            }

            await message.reply({
                content: "Check your DM for your daily challenge!",
                allowedMentions: { repliedUser: false }
            }).catch(error => {
                console.error(
                    "Could not send public challenge notice:",
                    error
                );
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
            ]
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
