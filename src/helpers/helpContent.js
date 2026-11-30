
export const helpEmbed = {
    title: "🧠 Brain-Rush Help Center",
    description: "Welcome to Brain-Rush! Here are the available commands.",
    color: 0x5865F2,
    fields: [
        {
            name: "🎮 Game Commands",
            value:
                "`!daily sports` - Start today's Sports Daily Challenge.\n" +
                "`!answer 1`, `!answer 2`, `!answer 3`, or `!answer 4` - Submit your answer by replying to a question.\n" +
                "`!level @user` - Check a player's XP and level.\n" +
                "`!leaderboard` - View the server leaderboard.\n" +
                "`!ranks` - Display available rank rewards and required levels."
        },
        {
            name: "Activity XP",
            value:
                "Earn 5 XP by participating in server conversations.\n" +
                "Activity XP can be earned once every 60 seconds.\n" +
                "Unlock rank rewards as you level up!"
        },
        {
            name: "📖 Help Commands",
            value:
                "`!help` - Display available commands.\n" +
                "`!howtoplay` - Learn how to play Brain-Rush."
        },
        {
            name: "⚙️ Admin Commands",
            value:
                "`!testxp @user amount` - Add XP to a user (Administrator only).\n" +
                "`!rankadd <level> @role` - Configure a rank reward (Admin only).\n" +
                "`!rankremove <level>` - Remove a rank configuration (Admin only)."
        }
    ],
    footer: {
        text: "Have fun playing Brain-Rush!"
    }
};

export const howToPlayEmbed = {
    title: "🎮 How to Play Brain-Rush",
    description: "Follow these steps to participate in Brain-Rush!",
    color: 0x5865F2,
    fields: [
        {
            name: "1️⃣ Start a Daily Challenge",
            value: "Type `!daily sports` to start today's Sports Daily Challenge."
        },
        {
            name: "2️⃣ Answer the Questions",
            value:
                "Each daily challenge contains 5 questions with 4 answer choices.\n" +
                "Reply directly to the bot's question message with `!answer 1`, `!answer 2`, `!answer 3`, or `!answer 4`."
        },
        {
            name: "3️⃣ Earn XP",
            value:
                "Answer questions correctly to earn XP. " +
                "Incorrect answers do not take away your XP. " +
                "The bot will tell you how much XP you earn."
        },
        {
            name: "4️⃣ Level Up",
            value:
                "Earn XP to increase your level. " +
                "Every 100 XP advances you to the next level."
        },
        {
            name: "5️⃣ Track Your Progress",
            value:
                "Use `!level @user` to check a player's progress.\n" +
                "Use `!leaderboard` to compare XP and levels with other server members."
        }
    ],
    footer: {
        text: "A new Daily Challenge is available after midnight UTC."
    }
};
