import {
    answerDailyQuestion, activeQuestions, expireQuestion, isCurrent,
    markPresented, questionEvents
} from "./dailyChallenge.js";
import { buildQuestionEmbed, buildQuestionComponents } from "./quizPresentation.js";

const timers = new Map();
const sessions = new Map();
const deliveries = new Map();
const keyFor = (serverId, userId) => JSON.stringify([serverId, userId]);

export function activeSession(userId) {
    return sessions.get(userId);
}

function stop(job) {
    clearTimeout(job.tick);
    clearTimeout(job.timeout);
    timers.delete(job.key);
    if (sessions.get(job.userId) === job) sessions.delete(job.userId);
}

export function clearTimers() {
    for (const job of timers.values()) stop(job);
}

function payload(progress, serverId, userId, feedback, status) {
    return {
        embeds: [buildQuestionEmbed(progress, feedback, status)],
        components: buildQuestionComponents(progress, serverId, userId, Boolean(status))
    };
}

// A final edit always follows any already-submitted animation edit.
async function closePrompt(job, status) {
    const { progress, serverId, userId } = job;
    await job.editing;
    try {
        await job.edit(payload(progress, serverId, userId, progress.feedback, status));
    } catch (error) {
        console.warn("Could not close trivia prompt:", error.code ?? error.name);
        if (status.startsWith("**Time's up!")) {
            await job.notify(status).catch(() => {});
        }
    }
}

function finish(serverId, userId, progress, status) {
    const job = timers.get(keyFor(serverId, userId));
    if (!job || job.progress.day !== progress.day || job.progress.deadline !== progress.deadline ||
        job.progress.question.id !== progress.question.id) return;
    stop(job);
    void closePrompt(job, status);
}

questionEvents.on("expired", (serverId, userId, progress) => {
    const next = progress.answered + 1 === progress.total
        ? "Daily challenge complete!" : "Use `!daily` in your server to continue.";
    finish(serverId, userId, progress, "**Time's up!** No XP. " + next);
});
questionEvents.on("replaced", (serverId, userId, progress) => {
    finish(serverId, userId, progress, "This question is no longer active.");
});
questionEvents.on("answered", (serverId, userId, questionId) => {
    const job = timers.get(keyFor(serverId, userId));
    if (job?.progress.question.id === questionId) stop(job);
});

function current(job) {
    if (timers.get(job.key) !== job) return false;
    if (isCurrent(job.serverId, job.userId, job.progress)) return true;
    finish(job.serverId, job.userId, job.progress, "This question is no longer active.");
    return false;
}

async function updateClock(job) {
    try {
        await job.edit({ embeds: [buildQuestionEmbed(job.progress)] });
    } catch (error) {
        // Deleted messages and blocked DMs won't recover on the next tick.
        if ([10008, 50007, 50001].includes(error.code)) job.visualsStopped = true;
    }
}

// Schedule only the next boundary, never a backlog of edits.
function scheduleTick(job, refresh = false) {
    const remaining = job.progress.deadline - Date.now();
    if (remaining <= 1000 || job.visualsStopped || timers.get(job.key) !== job) return;
    job.tick = setTimeout(() => {
        if (!current(job) || Date.now() >= job.progress.deadline) return;
        job.editing = updateClock(job).finally(() => {
            job.editing = null;
            scheduleTick(job);
        });
    }, refresh ? 0 : (remaining % 1000 || 1000)).unref();
}

function watch(serverId, userId, progress, edit, notify, refresh = false) {
    const key = keyFor(serverId, userId);
    const job = { key, serverId, userId, progress, edit, notify };
    timers.set(key, job);
    sessions.set(userId, job);

    function checkExpiry() {
        if (timers.get(key) !== job) return;
        const remaining = progress.deadline - Date.now();
        if (remaining <= 0) {
            if (!expireQuestion(serverId, userId, progress)) stop(job);
        } else {
            job.timeout = setTimeout(checkExpiry, remaining).unref();
        }
    }
    checkExpiry();
    scheduleTick(job, refresh);
}

export function restoreTimers(client) {
    for (const { serverId, userId, progress } of activeQuestions()) {
        if (timers.has(keyFor(serverId, userId))) continue;
        let channel;
        const edit = async data => {
            if (!channel) {
                channel = await client.users.createDM(userId);
                // Opening a DM may outlive this frame or even this question.
                if (!data.components) {
                    if (!isCurrent(serverId, userId, progress) || Date.now() >= progress.deadline) return;
                    data = { embeds: [buildQuestionEmbed(progress)] };
                }
            }
            return channel.messages.edit(progress.messageId, data);
        };
        watch(serverId, userId, progress, edit, data => client.users.send(userId, data), true);
    }
}

export async function presentQuestion(serverId, user, progress, send, feedback = "") {
    const userId = user.id;
    const key = keyFor(serverId, userId);
    if (progress.complete) return send(payload(progress, serverId, userId, feedback));
    if (!isCurrent(serverId, userId, progress)) return;
    if (progress.deadline) {
        const job = timers.get(key);
        if (job) sessions.set(userId, job);
        return;
    }

    const pending = deliveries.get(key);
    if (pending?.id === progress.question.id) return pending.promise;
    const delivery = { id: progress.question.id };
    deliveries.set(key, delivery);
    delivery.promise = (async () => {
        const sentAt = Date.now();
        const message = await send(payload(progress, serverId, userId, feedback));
        const active = markPresented(serverId, userId, progress, message?.id, feedback);
        if (!active) {
            await message?.edit?.({ components: [] }).catch(() => {});
            return;
        }
        // Correct the provisional timestamp promptly after a slow delivery.
        watch(serverId, userId, active, data => message.edit(data), data => user.send(data),
            Date.now() - sentAt >= 1000);
    })();
    try {
        await delivery.promise;
    } finally {
        if (deliveries.get(key) === delivery) deliveries.delete(key);
    }
}

export async function submitAnswer(serverId, user, questionId, index, interaction, channel) {
    const job = timers.get(keyFor(serverId, user.id));
    const result = answerDailyQuestion(serverId, user.id, questionId, index, interaction?.message?.id);
    if (result.expired) {
        if (interaction) await interaction.deferUpdate();
        return result;
    }

    const feedback = result.correct
        ? `✅ Correct! +${result.xpAwarded} XP.`
        : `❌ Incorrect. The correct answer was: ${result.correctAnswer}.`;

    async function send(data) {
        if (!interaction) {
            if (job) void closePrompt(job, "Answered.");
            return channel.send(data);
        }
        if (job?.editing) {
            await interaction.deferUpdate();
            await job.editing;
            return interaction.editReply(payload(result.progress, serverId, user.id, feedback));
        }
        await interaction.update(data);
        return interaction.message;
    }

    try {
        await presentQuestion(serverId, user, result.progress, send, feedback);
    } catch (error) {
        // A Discord failure cannot undo committed XP or skip rank processing.
        console.warn("Could not display trivia feedback:", error.code ?? error.name);
        await user.send(feedback + " Use `!daily` to resume.").catch(() => {});
    }
    return result;
}
