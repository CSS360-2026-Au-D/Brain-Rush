import { db } from "../xp/xpStorage";

export function validTopic(topic) {
    return typeof topic === "string" && topic.length <= 80 &&
        /[\p{L}\p{N}]/u.test(topic) &&
        !/[\p{C}@<>`|]|https?:|www\.|discord\.gg\//iu.test(topic);
}

db.exec(`
    CREATE TABLE IF NOT EXISTS trivia_interests (
        server_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        topic TEXT NOT NULL,
        PRIMARY KEY (server_id, user_id)
    )
`);

export function saveInterest(serverId, userId, topic) {
    if (!validTopic(topic)) throw new RangeError("Unsupported trivia interest.");
    db.prepare(`
        INSERT INTO trivia_interests (server_id, user_id, topic) VALUES (?, ?, ?)
        ON CONFLICT(server_id, user_id) DO UPDATE SET topic = excluded.topic
    `).run(serverId, userId, topic);
}

export function getInterest(serverId, userId) {
    const row = db.prepare(`
        SELECT topic FROM trivia_interests WHERE server_id = ? AND user_id = ?
    `).get(serverId, userId);
    return row?.topic ?? "sports";
}
