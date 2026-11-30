
import { addRank, removeRank, getRanks } from "./rankStorage";
import { isSafeRewardRole } from "./rankPermissions";

export async function handleRanks(message) {
    const parts = message.content.trim().split(/\s+/);
    const command = parts[0].toLowerCase();

    const rankCommands = [
        "!rankadd",
        "!rankremove",
        "!ranks"
    ];

    if (!rankCommands.includes(command)) {
        return false;
    }

    if (!message.guild) {
        await message.reply("This command must be used in a server.");
        return true;
    }

    const serverId = message.guild.id;

    // Display available ranks
    if (command === "!ranks") {
        const ranks = getRanks(serverId);

        if (ranks.length === 0) {
            await message.reply("No ranks have been configured.");
            return true;
        }

        const lines = ranks.map(rank =>
            `Level ${rank.level}: <@&${rank.roleId}>`
        );

        await message.reply({
            content: "**Available Ranks**\n\n" + lines.join("\n"),
            allowedMentions: { parse: [], repliedUser: false }
        });

        return true;
    }

    // Only administrators can modify ranks
    if (!message.member?.permissions.has("Administrator")) {
        await message.reply("You do not have permission to modify ranks.");
        return true;
    }

    const level = Number(parts[1]);

    if (!Number.isSafeInteger(level) || level < 1) {
        await message.reply("Please enter a valid positive level.");
        return true;
    }

    // Add a rank
    if (command === "!rankadd") {
        const role = message.mentions.roles.first();

        if (parts.length !== 3 || !role) {
            await message.reply("Usage: !rankadd <level> @role");
            return true;
        }

        if (
            role.id === serverId ||
            role.managed ||
            !role.editable ||
            !isSafeRewardRole(role)
        ) {
            await message.reply(
                "Choose a manageable reward role with approved permissions."
            );
            return true;
        }

        try {
            addRank(serverId, level, role.id);

            await message.reply(
                `Successfully configured ${role.name} for Level ${level}.`
            );
        } catch (error) {
            console.error("Error adding rank:", error);

            await message.reply(
                "Unable to add rank. The level or role may already be configured."
            );
        }

        return true;
    }

    // Remove a rank configuration
    if (command === "!rankremove") {
        if (parts.length !== 2) {
            await message.reply("Usage: !rankremove <level>");
            return true;
        }

        const removed = removeRank(serverId, level);

        if (removed) {
            await message.reply(
                `Removed rank configuration for Level ${level}.`
            );
        } else {
            await message.reply(
                `No rank exists for Level ${level}.`
            );
        }

        return true;
    }

    return false;
}
