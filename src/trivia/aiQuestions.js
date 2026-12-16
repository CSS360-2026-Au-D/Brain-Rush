import { topics } from "./interests";

const schema = {
    type: "object", additionalProperties: false, required: ["questions"],
    properties: {
        questions: {
            type: "array",
            items: {
                type: "object", additionalProperties: false,
                required: ["question", "options", "correctOptionIndex"],
                properties: {
                    question: { type: "string" },
                    options: { type: "array", items: { type: "string" } },
                    correctOptionIndex: { type: "integer", enum: [0, 1, 2, 3] }
                }
            }
        }
    }
};

function plainText(value, limit) {
    if (typeof value !== "string" || !value.trim() || value.length > limit ||
        /[\x00-\x1f@<>`]|https?:|www\./i.test(value)) {
        throw new Error("Invalid trivia text");
    }
    return value.trim().replace(/ +/g, " ");
}

function distinct(values) {
    return new Set(values.map(value => value.toLowerCase())).size === values.length;
}

export async function generateQuestions(topic, day) {
    if (!topics.includes(topic)) throw new RangeError("Unsupported topic");
    const response = await fetch("https://api.openai.com/v1/responses", {
        method: "POST",
        headers: {
            Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
            "Content-Type": "application/json"
        },
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify({
            model: process.env.OPENAI_MODEL || "gpt-4.1-mini",
            store: false,
            max_output_tokens: 1200,
            input: `Write five distinct medium difficulty ${topic} trivia questions for all ages. Use stable, verifiable facts. For each give four distinct short plain text options, exactly one unambiguous correct answer, and its zero-based correctOptionIndex. Vary the answer position. No links or Markdown.`,
            text: { format: { type: "json_schema", name: "trivia", strict: true, schema } }
        })
    });
    if (!response.ok) throw new Error("Trivia request failed");
    const result = await response.json();
    if (result.status !== "completed") throw new Error("Incomplete trivia");
    const message = result.output.find(item => item.type === "message");
    const { questions } = JSON.parse(message.content.find(item => item.type === "output_text").text);
    if (!Array.isArray(questions) || questions.length !== 5) throw new Error("Expected five questions");
    const batch = questions.map((item, index) => {
        const options = item.options.map(value => plainText(value, 100));
        if (options.length !== 4 || !distinct(options) ||
            ![0, 1, 2, 3].includes(item.correctOptionIndex)) throw new Error("Invalid choices");
        return {
            id: `ai-${day}-${topic}-${index}`, topic, difficulty: "medium",
            question: plainText(item.question, 300), options,
            correctOptionIndex: item.correctOptionIndex
        };
    });
    if (!distinct(batch.map(item => item.question))) throw new Error("Repeated question");
    return batch;
}

// Share one request per topic and UTC day, including simultaneous starts.
const batches = new Map();
export function dailyBatch(topic, day) {
    if (!process.env.OPENAI_API_KEY?.trim()) return null;
    const cached = batches.get(topic);
    if (cached?.day === day && Date.now() < cached.expires) return cached.promise;
    const entry = { day, expires: Infinity };
    entry.promise = generateQuestions(topic, day).catch(() => {
        console.warn("AI trivia unavailable. Using the local question bank.");
        entry.expires = Date.now() + 60000;
        return null;
    });
    batches.set(topic, entry);
    return entry.promise;
}
