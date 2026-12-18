import { db } from "../xp/xpStorage";

export const difficulties = ["easy", "medium", "hard"];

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

if (!db.pragma("table_info(trivia_interests)").some(column => column.name === "difficulty")) {
    db.exec("ALTER TABLE trivia_interests ADD COLUMN difficulty TEXT NOT NULL DEFAULT 'medium'");
}

export function saveInterest(serverId, userId, topic, difficulty = "medium") {
    if (!validTopic(topic)) throw new RangeError("Unsupported trivia interest.");
    if (!difficulties.includes(difficulty)) throw new RangeError("Unsupported difficulty.");
    db.prepare(`
        INSERT INTO trivia_interests (server_id, user_id, topic, difficulty) VALUES (?, ?, ?, ?)
        ON CONFLICT(server_id, user_id) DO UPDATE SET topic = excluded.topic, difficulty = excluded.difficulty
    `).run(serverId, userId, topic, difficulty);
}

export function getPreferences(serverId, userId) {
    return db.prepare(`
        SELECT topic, difficulty FROM trivia_interests WHERE server_id = ? AND user_id = ?
    `).get(serverId, userId) ?? { topic: "sports", difficulty: "medium" };
}

export function getInterest(serverId, userId) {
    return getPreferences(serverId, userId).topic;
}
