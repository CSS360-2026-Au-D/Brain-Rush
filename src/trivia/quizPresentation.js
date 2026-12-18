import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} from "discord.js";

import { QUESTION_SECONDS } from "./dailyChallenge.js";

function countdown(deadline) {
  const seconds = Math.min(QUESTION_SECONDS, Math.ceil((deadline - Date.now()) / 1000));
  if (seconds <= 0) return "**Time's up!**";
  const bar = "━".repeat(seconds).padEnd(QUESTION_SECONDS);
  return `\`${bar}  ⏱️ ${String(seconds).padStart(2)}s\`\nExpires <t:${Math.ceil(deadline / 1000)}:R>`;
}

export function buildQuestionEmbed(progress, feedback = progress.feedback, status) {
  if (progress.complete) {
    return {
      title: "🏆 Daily Challenge Complete!",
      description: [feedback, `You completed all ${progress.total} questions!`].filter(Boolean).join("\n\n"),
      color: 0x57F287,
    };
  }

  const question = progress.question;
  const topic =
    question.topic.charAt(0).toUpperCase() + question.topic.slice(1);

  const choices = question.options
    .map((option, index) => `${index + 1}. ${option}`)
    .join("\n");

return {
  title: `🏆 ${topic}: Question ${progress.answered + 1}/${progress.total}`,
  description: [
    feedback,
    question.question,
    choices,
    status ?? countdown(progress.deadline ?? Date.now() + QUESTION_SECONDS * 1000),
  ].filter(Boolean).join("\n\n"),
  color: 0x5865F2,
  footer: {
text: `${(question.difficulty ?? "medium").charAt(0).toUpperCase()}${(question.difficulty ?? "medium").slice(1)} difficulty${
  question.generated ? " · AI-generated" : ""
}`,
  },
};
}
export function buildQuestionComponents(progress, serverId, userId, disabled = false) {
  if (progress.complete) {
    return [];
  }
  const question = progress.question;

  const row = new ActionRowBuilder();

  question.options.forEach((option, index) => {
    const label = `${String.fromCharCode(65 + index)}. ${option}`;

    row.addComponents(
      new ButtonBuilder()
        .setCustomId(`daily:${serverId}:${userId}:${question.id}:${index}`)
        .setLabel(label.length > 80 ? `${label.slice(0, 77)}...` : label)
        .setDisabled(disabled)
        .setStyle(ButtonStyle.Primary)
    );
  });

  return [row];
}
