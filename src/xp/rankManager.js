
import { getRanks, getEligibleRank } from "./rankStorage";
import { isSafeRewardRole } from "./rankPermissions";

export async function updateMemberRank(member, level) {
    const serverId = member.guild.id;

    const ranks = getRanks(serverId);
    const eligibleRank = getEligibleRank(serverId, level);

    if (!eligibleRank) {
        return null;
    }

    const newRole = member.guild.roles.cache.get(
        eligibleRank.roleId
    );

    // Verify that the reward role is safe to assign.
    if (
        !newRole ||
        newRole.id === serverId ||
        newRole.managed ||
        !newRole.editable ||
        !isSafeRewardRole(newRole)
    ) {
        return null;
    }

    const alreadyHasRank = member.roles.cache.has(
        newRole.id
    );

    // Find previous rank roles.
    const previousRoles = ranks.filter(rank =>
        rank.roleId !== newRole.id &&
        member.roles.cache.has(rank.roleId)
    );

    try {
        // Assign the new rank first.
        if (!alreadyHasRank) {
            await member.roles.add(newRole.id);
        }

        // Remove previous configured rank roles.
        for (const rank of previousRoles) {
            await member.roles.remove(rank.roleId);
        }

        if (alreadyHasRank) {
            return null;
        }

        return newRole;
    } catch (error) {
        console.error("Error updating member rank:", error);
        return null;
    }
}
