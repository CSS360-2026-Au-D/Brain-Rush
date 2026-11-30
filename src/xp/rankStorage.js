
import { db } from "./xpStorage";

db.exec(`
    CREATE TABLE IF NOT EXISTS rank_rewards (
        server_id TEXT NOT NULL,
        required_level INTEGER NOT NULL CHECK(required_level >= 1),
        role_id TEXT NOT NULL,
        PRIMARY KEY (server_id, required_level),
        UNIQUE (server_id, role_id)
    );
`);

export function addRank(serverId, level, roleId) {
    if (!Number.isSafeInteger(level) || level < 1) {
        throw new Error("Level must be a positive integer.");
    }

    db.prepare(`
        INSERT INTO rank_rewards (
            server_id, required_level, role_id
        )
        VALUES (?, ?, ?)
    `).run(serverId, level, roleId);
}

export function removeRank(serverId, level) {
    const result = db.prepare(`
        DELETE FROM rank_rewards
        WHERE server_id = ? AND required_level = ?
    `).run(serverId, level);

    return result.changes > 0;
}

export function getRanks(serverId) {
    return db.prepare(`
        SELECT required_level AS level, role_id AS roleId
        FROM rank_rewards
        WHERE server_id = ?
        ORDER BY required_level ASC
    `).all(serverId);
}

export function getEligibleRank(serverId, level) {
    return db.prepare(`
        SELECT required_level AS level, role_id AS roleId
        FROM rank_rewards
        WHERE server_id = ? AND required_level <= ?
        ORDER BY required_level DESC
        LIMIT 1
    `).get(serverId, level) || null;
}
