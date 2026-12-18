import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} from "discord.js";

export function buildQuestionEmbed(progress, feedback = "") {
  if (progress.complete) {
    return {
      title: "🏆 Daily Challenge Complete!",
      description: `You answered all ${progress.total} questions!`,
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
  ].filter(Boolean).join("\n\n"),
  color: 0x5865F2,
  footer: {
text: `${(question.difficulty ?? "medium").charAt(0).toUpperCase()}${(question.difficulty ?? "medium").slice(1)} difficulty${
  question.generated ? " · AI-generated" : ""
}`,
  },
};
}
export function buildQuestionComponents(progress, serverId, userId) {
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
        .setStyle(ButtonStyle.Primary)
    );
  });

  return [row];
}
