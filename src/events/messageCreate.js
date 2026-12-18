import {
    helpEmbed,
    howToPlayEmbed
} from "../helpers/helpContent";
import { getLeaderboard } from "../xp/xpStorage";
import { handleTrivia } from "../trivia/handleTrivia";
import { awardXP, calculateLevel } from "../xp/xpManager";
import { getXP } from "../xp/xpStorage";
import { awardActivityXP } from "../xp/activityXP";
import { createBattle, getActiveBattle, getBattlePlayers, saveBattleMessageId } from "../trivia/battle.js";
import { buildBattleLobbyEmbed, buildBattleLobbyComponents } from "../trivia/battlePresentation.js";
import { handleRanks } from "../xp/handleRanks";
import { updateMemberRank } from "../xp/rankManager";

const event = {
    name: "messageCreate",

    async execute(message, client) {
        if (message.author.bot) {
            return;
        }

        if (await handleTrivia(message, client)) {
            return;
        }

        if (await handleRanks(message)) {
            return;
        }

        const parts = message.content.trim().split(/\s+/);

        // !battle - Create a multiplayer Battle lobby.
        if (parts[0].toLowerCase() === "!battle") {
            if (!message.guild) {
                await message.reply("Multiplayer Battle can only be created in a server.");
                return;
            }

            if (parts.length !== 1) {
                await message.reply("Usage: `!battle`");
                return;
            }

            const result = await createBattle(
                message.guild.id,
                message.channel.id,
                message.author.id
            );

            if (!result.ok) {
                const messages = {
                    active_battle: "⚔️ There is already an active Battle in this channel.",
                    daily_limit: "⏳ You have already created a Battle today. You can create another one tomorrow (UTC).",
                    generation_failed: "❌ I couldn't generate Battle questions right now. Please try again later.",
                    creation_failed: "❌ The Battle could not be created. Please try again."
                };

                await message.reply(
                    messages[result.reason] ?? "❌ Something went wrong while creating the Battle."
                );
                return;
            }

            const battle = getActiveBattle(message.channel.id);
            const players = getBattlePlayers(result.battleId);

            const lobbyMessage = await message.channel.send({
                embeds: [buildBattleLobbyEmbed(battle, players)],
                components: buildBattleLobbyComponents(result.battleId, players, battle.host_id)
            });

            const savedMessage = saveBattleMessageId(
                result.battleId,
                lobbyMessage.id
            );

            if (!savedMessage) {
                console.error(
                    `Could not save Lobby message ID for Battle ${result.battleId}.`
                );
            }

            console.log(
                `Battle ${result.battleId} created in channel ${message.channel.id}. Lobby message: ${lobbyMessage.id}`
            );

            return;
        }


    
    // Award XP for regular server messages
    if (
        message.guild &&
        message.content.trim().length > 0 &&
        !parts[0].startsWith("!")
    ) {
        const result = awardActivityXP(
            message.guild.id,
            message.author.id
        );

        if (result) {
            if (result.leveledUp) {
                await message.reply(
                    `🎉 Congratulations ${message.author}! ` +
                    `You reached Level ${result.level}!`
                );
            }

            if (message.member) {
                const newRank = await updateMemberRank(
                    message.member,
                    result.level
                );

                if (newRank) {
                    await message.reply(
                        `🏆 Congratulations ${message.author}! ` +
                        `You have unlocked the ${newRank.name} rank!`
                    );
                }
            }
        }

        return;
    }



        // !help
        if (parts[0].toLowerCase() === "!help") {
            await message.reply({
                embeds: [helpEmbed],
                allowedMentions: { repliedUser: false }
            });

            return;
        }

        // !howtoplay
        if (parts[0].toLowerCase() === "!howtoplay") {
            await message.reply({
                embeds: [howToPlayEmbed],
                allowedMentions: { repliedUser: false }
            });

            return;
        }
        
        // !leaderboard
        if (parts[0] === "!leaderboard") {
            if (!message.guild) {
                await message.reply("This command can only be used in a server.");
                return;
            }

            const leaderboard = getLeaderboard(message.guild.id, 10);

            if (leaderboard.length === 0) {
                await message.reply("The leaderboard is currently empty!");
                return;
            }

            const lines = await Promise.all(
                leaderboard.map(async (entry, index) => {
                    const member = await message.guild.members
                        .fetch(entry.userId)
                        .catch(() => null);

                    const username = member
                        ? member.displayName
                        : `Unknown User (${entry.userId})`;

                    const level = calculateLevel(entry.xp);

                    return `${index + 1}. **${username}** — Level ${level} (${entry.xp} XP)`;
                })
            );

            await message.reply(
                "**🏆 Server Leaderboard**\n\n" + lines.join("\n")
            );

            return;
        }

        if (parts[0] === "!testxp") {
            if (!message.guild || !message.member) {
                console.log("This command must be used in a serve!");
                return;
            }

            if (!message.member.permissions.has("Administrator")) {
                console.log("You don't have permission to be use this command!");
                return;
            }

            const user = message.mentions.users.first();

            if (!user) {
                console.log("No user was mentioned!");
                return;
            }

            const amountText = parts[2];

            if (parts.length !== 3 || !/^\d+$/.test(amountText)) {
                console.log("Invalid XP amount!");
                return;
            }

            const amount = Number(amountText);

            if (!Number.isSafeInteger(amount) || amount <= 0) {
                console.log("Invalid XP amount!");
                return;
            }

            const member = await message.guild.members.fetch(user.id).catch(() => null);

            if (!member) {
                await message.reply("That user is not a member of this server!");
                return;
            }

            try {
                const result = awardXP(message.guild.id, user.id, amount);

                let response = `Added ${amount} XP to ${user}!\n`;
                response += `Total XP: ${result.xp}\n`;
                response += `Current Level: ${result.level}`;

                if (result.leveledUp) {
                    response += `\n🎉 ${user} leveled up!`;
                }

                const newRank = await updateMemberRank(
                    member,
                    result.level
                );

                if (newRank) {  
                    response += `\n🏆 New rank unlocked: ${newRank.name}!`;
                }


                await message.reply(response);
            } catch (error) {
                console.error("Error awarding XP: ", error);
                await message.reply("Something went wrong while awarding XP.");
            }
        }

        if (parts[0] === "!level") {
            if (!message.guild) {
                return;
            }

            const user = message.mentions.users.first();

            if (parts.length !== 2 || !user) {
                await message.reply("Usage : !level @user");
                return;
            }

            const member = await message.guild.members.fetch(user.id);

            if (!member) {
                await message.reply("That user is not in this serevr!");
                return;
            }

            const xp = getXP(message.guild.id, user.id);
            const level = calculateLevel(xp);
            const xpNeeded = level * 100 - xp;

            await message.reply(
                `${user}'s Progress: \n` +
                `Level: ${level}\n` +
                `Total XP: ${xp}\n` +
                `XP until next level: ${xpNeeded}`
            );
        }
        
        // Unknown command handler
        const knownCommands = [
            "!battle",
            "!daily",
            "!answer",
            "!help",
            "!howtoplay",
            "!leaderboard",
            "!testxp",
            "!level"
        ];

        if (
            parts[0].startsWith("!") &&
            !knownCommands.includes(parts[0].toLowerCase())
        ) {
            await message.reply({
                content:
                    "⚠️ Unknown command! Your command may be incorrect.\n" +
                    "Need help? Type `!help` or `!howtoplay` to see available commands and game instructions.",
                allowedMentions: { repliedUser: false }
            });
        }
    },
};

export default event;
