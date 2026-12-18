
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
            `1. Use \`!daily\` in the server for five daily questions, or \`!interest <topic>\` to choose a topic and difficulty.\n` +
            `2. In DMs, click an answer button or type \`!answer 1\` through \`!answer 4\` before the 25-second clock runs out. Use \`!daily\` in the server to continue after a timeout.\n` +
            `3. Correct answers earn XP. Use \`!level @user\` to check your progress.\n` +
            `4. Want to play with others? Use \`!battle\` in a server channel or click **Join** in an open lobby, then click **Ready**.\n\n` +
            `📖 Type \`!help\` to see all commands.\n` +
            `🎮 Type \`!howtoplay\` for detailed game instructions.\n\n` +
            `Have fun playing! 🚀`,
        allowedMentions: {
            users: [userId],
        },
    };
};

export default event;
