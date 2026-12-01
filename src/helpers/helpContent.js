
export const helpEmbed = {
    title: "🧠 Brain-Rush Help Center",
    description: "Welcome to Brain-Rush! Here are the available commands.",
    color: 0x5865F2,
    fields: [
        {
            name: "🎮 Daily Challenge Commands",
            value:
                "`!interest sports` - Choose Sports as your trivia interest.\n" +
                "`!interest science` - Choose Science as your trivia interest.\n" +
                "`!daily` - Start today's five-question challenge based on your saved interest.\n" +
                "`!daily sports` - Start today's Sports challenge.\n" +
                "`!daily science` - Start today's Science challenge.\n" +
                "`!daily status` - Check your daily challenge progress.\n" +
                "`!answer 1`, `!answer 2`, `!answer 3`, or `!answer 4` - Submit your answer in DM."
        },
        {
            name: "🏆 Progression Commands",
            value:
                "`!level @user` - Check a player's XP and level.\n" +
                "`!leaderboard` - View the server leaderboard.\n" +
                "`!ranks` - Display available rank rewards and required levels."
        },
        {
            name: "💬 Activity XP",
            value:
                "Earn 5 XP by participating in server conversations.\n" +
                "Activity XP can be earned once every 60 seconds.\n" +
                "Unlock rank rewards as you level up!"
        },
        {
            name: "⚙️ Admin Commands",
            value:
                "`!testxp @user <amount>` - Add XP to a user (Administrator only).\n" +
                "`!rankadd <level> @role` - Configure a rank reward (Administrator only).\n" +
                "`!rankremove <level>` - Remove a rank configuration (Administrator only)."
        },
        {
            name: "📖 Help Commands",
            value:
                "`!help` - Display available commands.\n" +
                "`!howtoplay` - Learn how to play Brain-Rush."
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
            name: "1️⃣ Choose Your Trivia Interest",
            value:
                "Use `!interest sports` or `!interest science` to select your preferred trivia topic."
        },
        {
            name: "2️⃣ Start a Daily Challenge",
            value:
                "Type `!daily` to start a five-question challenge based on your saved interest. You can also use `!daily sports` or `!daily science` to choose a topic directly."
        },
        {
            name: "3️⃣ Answer the Questions",
            value:
                "Reply in DM with `!answer 1`, `!answer 2`, `!answer 3`, or `!answer 4` to submit your answer."
        },
        {
            name: "4️⃣ Check Your Progress",
            value:
                "Use `!daily status` to see how many questions you have answered today."
        },
        {
            name: "5️⃣ Earn XP and Level Up",
            value:
                "Correct answers earn 10 XP. You can also earn 5 XP through regular server conversations, with a 60-second cooldown. Every 100 XP advances you to the next level."
        },
        {
            name: "6️⃣ Unlock Rank Rewards",
            value:
                "Earn levels to unlock configured Discord rank rewards. Use `!ranks` to see available rewards."
        },
        {
            name: "7️⃣ Track Your Progress",
            value:
                "Use `!level @user` to check a player's progress and `!leaderboard` to compare XP and levels with other server members."
        }
    ],
    footer: {
        text: "A new Daily Challenge is available after midnight UTC."
    }
}