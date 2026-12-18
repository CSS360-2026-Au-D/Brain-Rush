import {
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    EmbedBuilder,
    StringSelectMenuBuilder
} from "discord.js";

import { BATTLE_CONFIG } from "./battle.js";

export function buildBattleLobbyEmbed(battle, players) {
    const playerLines = players.map((player, index) => {
        const isHost = player.userId === battle.host_id;
        const status = player.ready ? "🟢 Ready" : "⏳ Not Ready";
        const hostLabel = isHost ? " 👑 Host" : "";

        return `${index + 1}. <@${player.userId}> — ${status}${hostLabel}`;
    });

    return new EmbedBuilder()
        .setTitle("⚔️ Multiplayer Battle Lobby")
        .setColor(0x5865F2)
        .setDescription(
            [
                `**Host:** <@${battle.host_id}>`,
                `**Players:** ${players.length}/${BATTLE_CONFIG.MAX_PLAYERS}`,
                "",
                ...playerLines,
                "",
                "All players must click **Ready** before the Host can start.",
                `The Battle has ${BATTLE_CONFIG.QUESTION_COUNT} questions.`
            ].join("\n")
        )
        .setFooter({
            text: "Join to participate · Ready when prepared · Host starts the Battle"
        });
}

export function buildBattleLobbyComponents(battleId, players = [], hostId = null) {
    const rows = [
        new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId(`battle:join:${battleId}`)
                .setLabel("Join")
                .setStyle(ButtonStyle.Primary),
            new ButtonBuilder()
                .setCustomId(`battle:ready:${battleId}`)
                .setLabel("Ready")
                .setStyle(ButtonStyle.Success),
            new ButtonBuilder()
                .setCustomId(`battle:start:${battleId}`)
                .setLabel("Start")
                .setStyle(ButtonStyle.Danger)
        )
    ];

    const kickablePlayers = players.filter(
        player => player.userId !== (hostId ?? player.userId)
    );

    if (kickablePlayers.length > 0) {
        const kickMenu = new StringSelectMenuBuilder()
            .setCustomId(`battle:kick:${battleId}`)
            .setPlaceholder("Host: Select a player to kick")
            .setMinValues(1)
            .setMaxValues(1)
            .addOptions(
                kickablePlayers.map(player => ({
                    label: `Player ${player.userId}`.slice(0, 100),
                    value: player.userId,
                    description: "Remove this player from the lobby"
                }))
            );

        rows.push(new ActionRowBuilder().addComponents(kickMenu));
    }

    return rows;
}
export function buildBattleQuestionEmbed(battle, question, questionIndex, players) {
    const playerLines = players.map(player =>
        `<@${player.userId}> — ${player.score} pts`
    );

    const optionLines = question.options.map((option, index) =>
        `**${String.fromCharCode(65 + index)}.** ${option}`
    );

    return new EmbedBuilder()
        .setTitle(`⚔️ Multiplayer Battle — Question ${questionIndex + 1}/${BATTLE_CONFIG.QUESTION_COUNT}`)
        .setColor(0x5865F2)
        .setDescription([
            `**${question.question}**`,
            "",
            ...optionLines,
            "",
            `⏱️ Time limit: ${BATTLE_CONFIG.QUESTION_TIME_SECONDS} seconds`,
            "",
            "**Current Scores**",
            ...playerLines
        ].join("\n"))
        .setFooter({
            text: "First correct answer earns 10 Battle Points · One answer per player"
        });
}

export function buildBattleQuestionComponents(battleId, questionIndex, question) {
    const labels = ["A", "B", "C", "D"];

    const row = new ActionRowBuilder().addComponents(
        question.options.map((option, index) =>
            new ButtonBuilder()
                .setCustomId(`battle:answer:${battleId}:${questionIndex}:${index}`)
                .setLabel(labels[index])
                .setStyle(ButtonStyle.Primary)
        )
    );

    return [row];
}

export function buildBattleResultsEmbed(players) {
    const medals = ["🥇", "🥈", "🥉"];

    const rankingLines = players.length
        ? players.map((player, index) => {
            const medal = medals[index] ?? `**${index + 1}.**`;
            return `${medal} <@${player.userId}> — **${player.score} Battle Points**`;
        })
        : ["No players recorded."];

    return new EmbedBuilder()
        .setTitle("🏆 Multiplayer Battle Results")
        .setColor(0xF1C40F)
        .setDescription([
            "**Final Rankings**",
            "",
            ...rankingLines,
            "",
            "Thanks for playing!"
        ].join("\n"))
        .setFooter({
            text: "Battle Points are separate from XP and Levels."
        });
}
