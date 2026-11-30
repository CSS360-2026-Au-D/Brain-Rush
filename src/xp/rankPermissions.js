import { PermissionFlagsBits } from "discord.js";

const ALLOWED_PERMISSIONS =
    PermissionFlagsBits.EmbedLinks |
    PermissionFlagsBits.AttachFiles |
    PermissionFlagsBits.UseExternalEmojis |
    PermissionFlagsBits.UseExternalStickers |
    PermissionFlagsBits.AddReactions;

export function isSafeRewardRole(role) {
    return (
        (role.permissions.bitfield & ~ALLOWED_PERMISSIONS) === 0n
    );
}
