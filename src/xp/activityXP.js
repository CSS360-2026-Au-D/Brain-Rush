import { awardXP } from "./xpManager";

const ACTIVITY_XP = 5;
const COOLDOWN = 60 * 1000;

const lastAward = new Map();

export function awardActivityXP(serverId, userId, now = Date.now()) {
    const key = `${serverId}:${userId}`;

    const lastTime = lastAward.get(key);

    if (lastTime !== undefined && now - lastTime < COOLDOWN) {
        return null;
    }

    const result = awardXP(serverId, userId, ACTIVITY_XP);

    lastAward.set(key, now);

    return result;
}
