
import {
    startDailyChallenge,
    answerDailyQuestion
} from "./dailyChallenge.js";

// Store each user's active challenge while the bot is running.
const activeSessions = new Map();

function buildQuestionEmbed(progress, feedback = "") {
    if (progress.complete) {
        return {
            title: "🏆 Daily Sports Challenge Complete!",
            description:
                `${feedback ? `${feedback}\n\n` : ""}` +
                `You finished today's ${progress.total} questions!\n\n` +
                "Come back after midnight UTC for your next challenge.",
            color: 0x57F287
        };
    }

    const question = progress.question;

    const choices = question.options
        .map((option, index) => `${index + 1}. ${option}`)
        .join("\n");

    return {
        title: `🏆 Sports: Question ${progress.answered + 1}/${progress.total}`,
        description:
            `${feedback ? `${feedback}\n\n` : ""}` +
            `${question.question}\n\n${choices}\n\n` +
            "**Simply type** `!answer 1`, `!answer 2`, " +
            "`!answer 3`, or `!answer 4` in this DM.",
        color: 0x5865F2
    };
}

export async function handleTrivia(message, client) {
    const parts = message.content.trim().split(/\s+/);
    const command = parts[0].toLowerCase();

    if (command !== "!daily" && command !== "!answer") {
        return false;
    }

    try {
        // Start or resume a daily challenge in a server.
        if (command === "!daily") {
            if (!message.guild) {
                await message.reply(
                    "Please use `!daily sports` in a server channel to start your challenge."
                );
                return true;
            }

            if (
                parts.length !== 2 ||
                parts[1].toLowerCase() !== "sports"
            ) {
                await message.reply("Usage: !daily sports");
                return true;
            }

            const serverId = message.guild.id;
            const userId = message.author.id;

            const progress = startDailyChallenge(serverId, userId);

            // Send the first question to the user's DM.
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

            // Remember this user's active challenge.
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
                console.error("Could not send public challenge notice:", error);
            });

            return true;
        }

        // Answers must be submitted in DM.
        if (message.guild) {
            await message.reply(
                "Please answer your daily challenge in DM. Use `!daily sports` to start."
            );
            return true;
        }

        if (parts.length !== 2 || !/^[1-4]$/.test(parts[1])) {
            await message.reply(
                "Please type `!answer` followed by 1, 2, 3, or 4."
            );
            return true;
        }

        // Find this user's active challenge.
        const session = activeSessions.get(message.author.id);

        if (!session) {
            await message.reply(
                "No active quiz session found. Please use `!daily sports` in a server to start or resume your challenge."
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

        // Send a NEW DM message with feedback and the next question.
        await message.channel.send({
            embeds: [
                buildQuestionEmbed(result.progress, feedback)
            ]
        });

        // Update or end the user's active session.
        if (result.progress.complete) {
            activeSessions.delete(message.author.id);
        } else {
            activeSessions.set(message.author.id, {
                serverId: session.serverId,
                questionId: result.progress.question.id
            });
        }

    } catch (error) {
        const expectedMessages = [
            "Start today's challenge with !daily sports.",
            "You finished today's five questions!",
            "That question is no longer active."
        ];

        if (expectedMessages.includes(error.message)) {
            await message.reply(error.message);
        } else {
            console.error("Trivia command failed:", error);

            await message.reply(
                "Something went wrong. Use `!daily sports` in a server to resume your challenge."
            );
        }
    }

    return true;
}
