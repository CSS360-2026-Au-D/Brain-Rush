
import { userMention } from "discord.js";

const CHANNEL_NAME = process.env.CHANNEL_NAME;

const event = {
    name: "guildMemberAdd",

    async execute(member) {
        const channel = member.guild.channels.cache.find(
            (channel) => channel.name === CHANNEL_NAME
        );

        if (!channel || !channel.isTextBased()) {
            console.log("Welcome channel not found!");
            return;
        }

        const welcomeMessage = getWelcomeMessage(member.id);
        await channel.send(welcomeMessage);
    },
};

const getWelcomeMessage = (userId) => {
    return {
        content:
            `👋 Welcome ${userMention(userId)} to Brain-Rush!\n\n` +
            `🧠 Ready to test your knowledge and earn XP?\n\n` +
            `**Getting Started:**\n` +
            `1. Type \`!daily sports\` and click Easy, Medium or Hard.\n` +
            `2. Reply to each question with \`!answer 1\`, \`!answer 2\`, \`!answer 3\`, or \`!answer 4\`.\n` +
            `3. Earn XP by answering questions correctly!\n` +
            `4. Use \`!level @user\` to check your progress.\n\n` +
            `📖 Type \`!help\` to see all commands.\n` +
            `🎮 Type \`!howtoplay\` for detailed game instructions.\n\n` +
            `Have fun playing! 🚀`,
        allowedMentions: {
            users: [userId],
        },
    };
};

export default event;
