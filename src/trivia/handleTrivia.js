import {
    startDailyChallenge,
    dailyStatus,
    answerDailyQuestion
} from "./dailyChallenge.js";

import { saveInterest, topics } from "./interests.js";
import { updateMemberRank } from "../xp/rankManager";
import { calculateLevel } from "../xp/xpManager";
import { getXP } from "../xp/xpStorage";

async function showQuestion(message, progress) {
    if (progress.complete) {
        await message.reply(
            "You finished today's five questions! " +
            "Come back after midnight UTC for your next challenge."
        );
        return;
    }

    const question = progress.question;
    const title = question.topic[0].toUpperCase() + question.topic.slice(1);

    const choices = question.options
        .map((option, index) => `${index + 1}. ${option}`)
        .join("\n");

    await message.reply({
        embeds: [{
            title: `${title}: Question ${progress.answered + 1}/${progress.total}`,
            description:
                `${question.question}\n\n${choices}\n\n` +
                "**Reply to this message** with `!answer 1`, " +
                "`!answer 2`, `!answer 3`, or `!answer 4`.",
            color: 0x5865F2,
            footer: {
                text: `brainrush:${message.author.id}:${question.id}`
            }
        }],
        allowedMentions: { repliedUser: false }
    });
}

export async function handleTrivia(message, client) {
    const parts = message.content.trim().split(/\s+/);
    const command = parts[0].toLowerCase();

    if (!["!interest", "!daily", "!answer"].includes(command)) {
        return false;
    }

    if (!message.guild) {
        await message.reply("Use this command in a server.");
        return true;
    }

    try {
        const topic = parts[1]?.toLowerCase();
        if (command === "!interest") {
            if (parts.length !== 2 || !topics.includes(topic)) {
                await message.reply("Choose an interest with `!interest sports` or `!interest science`.");
                return true;
            }
            saveInterest(message.guild.id, message.author.id, topic);
            await message.reply(`Saved ${topic} for your next new daily challenge in this server.`);
            return true;
        }

        if (command === "!daily") {
            if (topic === "status" && parts.length === 2) {
                const status = dailyStatus(message.guild.id, message.author.id);
                await message.reply(status
                    ? `Today's ${status.topic} challenge: ${status.answered}/${status.total} answered.`
                    : "No challenge started today. Use `!daily` to begin.");
                return true;
            }
            if (parts.length > 2 || (topic && !topics.includes(topic))) {
                await message.reply("Use `!daily`, `!daily sports`, or `!daily science`.");
                return true;
            }

            const progress = startDailyChallenge(
                message.guild.id,
                message.author.id,
                topic
            );

            await showQuestion(message, progress);
            return true;
        }

        if (parts.length !== 2 || !/^[1-4]$/.test(parts[1])) {
            await message.reply(
                "Reply to your question with !answer followed by 1, 2, 3, or 4."
            );
            return true;
        }

        if (!message.reference?.messageId) {
            await message.reply(
                "Reply directly to your Brain Rush question message."
            );
            return true;
        }

        const prompt = await message.fetchReference().catch(() => null);

        if (!prompt || prompt.author.id !== client.user.id) {
            await message.reply("Reply to a question sent by this bot.");
            return true;
        }

        const footer = prompt.embeds[0]?.footer?.text || "";
        const match = /^brainrush:(\d+):([a-z]+-\d+)$/.exec(footer);

        if (!match || match[1] !== message.author.id) {
            await message.reply("Reply to your own Brain Rush question.");
            return true;
        }

        const result = answerDailyQuestion(
            message.guild.id,
            message.author.id,
            match[2],
            Number(parts[1]) - 1
        );

        const feedback = result.correct
            ? `Correct! +${result.xpAwarded} XP.`
            : `Incorrect. The answer was: ${result.correctAnswer}. No XP lost.`;

        await message.reply({
            content: feedback,
            allowedMentions: { repliedUser: false }
        });

        // Check for rank advancement after a correct answer
        if (result.correct && result.xpAwarded > 0 && message.member) {
            const xp = getXP(message.guild.id, message.author.id);
            const level = calculateLevel(xp);

            const newRank = await updateMemberRank(
                message.member,
                level
            );

            if (newRank) {
                await message.reply(
                    `🏆 Congratulations ${message.author}! ` +
                    `You have unlocked the ${newRank.name} rank!`
                );
            }
        }

        await showQuestion(message, result.progress);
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
