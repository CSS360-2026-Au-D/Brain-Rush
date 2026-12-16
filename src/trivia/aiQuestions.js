import { topics } from "./interests";

const schema = {
    type: "object", additionalProperties: false, required: ["questions"],
    properties: {
        questions: {
            type: "array", minItems: 5, maxItems: 5,
            items: {
                type: "object", additionalProperties: false,
                required: ["question", "answer", "distractors"],
                properties: {
                    question: { type: "string" },
                    answer: { type: "string" },
                    distractors: { type: "array", minItems: 3, maxItems: 3, items: { type: "string" } }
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
    const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.1-flash-lite";
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const prompt = `Write five distinct medium difficulty ${topic} trivia questions for all ages.
Use stable facts with one unambiguous, verifiable answer. Avoid records that change over time.
For each question give the correct answer as text and three distinct, plausible but incorrect distractors.
Check that the answer is true and none of the distractors could be correct.
Use short plain text without choice labels, links or Markdown.`;
    const response = await fetch(endpoint, {
        method: "POST",
        redirect: "error",
        headers: {
            "x-goog-api-key": process.env.GEMINI_API_KEY?.trim(),
            "Content-Type": "application/json"
        },
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
                maxOutputTokens: 2048,
                responseMimeType: "application/json",
                responseJsonSchema: schema
            }
        })
    });
    if (!response.ok) throw new Error(`Gemini HTTP ${response.status}`);
    const result = await response.json();
    const candidate = result.candidates?.[0];
    if (candidate?.finishReason !== "STOP") throw new Error("Incomplete trivia");
    const text = candidate.content.parts.filter(part => !part.thought).map(part => part.text).join("");
    const { questions } = JSON.parse(text);
    if (!Array.isArray(questions) || questions.length !== 5) throw new Error("Expected five questions");
    const batch = questions.map((item, index) => {
        const options = item.distractors.map(value => plainText(value, 100));
        // Assign the answer position locally so the model cannot miscount the index.
        const correctOptionIndex = Math.floor(Math.random() * 4);
        options.splice(correctOptionIndex, 0, plainText(item.answer, 100));
        if (options.length !== 4 || !distinct(options)) throw new Error("Invalid choices");
        return {
            id: `ai-${day}-${topic}-${index}`, topic, difficulty: "medium",
            question: plainText(item.question, 300), options,
            correctOptionIndex
        };
    });
    if (!distinct(batch.map(item => item.question))) throw new Error("Repeated question");
    return batch;
}

// Share one request per topic and UTC day, including simultaneous starts.
const batches = new Map();
export function dailyBatch(topic, day) {
    if (!process.env.GEMINI_API_KEY?.trim()) return null;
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
