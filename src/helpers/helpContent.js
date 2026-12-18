
export const helpEmbed = {
    title: "🧠 Brain-Rush Help Center",
    description: "Welcome to Brain-Rush! Here are the available commands.",
    color: 0x5865F2,
    fields: [
        {
            name: "🎮 Daily Challenge Commands",
            value:
                "`!interest <topic>` - Pick Easy, Medium or Hard and get a question by DM.\n" +
                "`!daily` - Start or continue after a 25-second timeout.\n" +
                "`!daily <topic>` - Override your interest for a new round.\n" +
                "`!daily status` - Check your daily challenge progress.\n" +
                "`!answer 1`, `!answer 2`, `!answer 3`, or `!answer 4` - Submit your answer in DM."
        },
        {
            name: "⚔️ Multiplayer Battle",
            value:
                "`!battle` - Create a multiplayer trivia battle.\n" +
                "Join a Battle using the Join button in the lobby.\n" +
                "Click Ready when you are ready to play.\n" +
                "The Host can start the game when all players are ready.\n" +
                "Compete with 2–10 players and earn Battle Points!"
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
                "Try `!interest ancient Egypt` or choose your own topic (up to 80 characters). Gemini receives the topic, so leave out private information."
        },
        {
            name: "2️⃣ Start a Daily Challenge",
            value:
                "Use `!daily` to start or resume. Repeat `!interest <topic>` to change difficulty without losing XP or your place. Use `!daily Formula 1` to override your choice. The DM footer identifies AI-generated questions."
        },
        {
            name: "3️⃣ Answer the Questions",
            value:
                "Click a DM button or type `!answer 1` through `!answer 4` within 25 seconds. Watch the shrinking bar or expiration timestamp. Reopening does not reset the timer."
        },
        {
            name: "4️⃣ Check Your Progress",
            value:
                "Time's up? Buttons turn off and the question counts for zero XP. Use `!daily` in your server to continue or `!daily status` to check progress."
        },
        {
            name: "5️⃣ Earn XP and Level Up",
            value:
                "Correct answers earn 5 XP on Easy, 7 on Medium, and 10 on Hard. You can also earn 5 XP through regular server conversations, with a 60-second cooldown. Every 100 XP advances you to the next level."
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
        },
        {
            name: "8️⃣ Play Multiplayer Battle",
            value:
                "Use `!battle` to create a Battle lobby. Other members can click Join to participate. All players, including the Host, must click Ready before the Host can start the game. The Host can kick players before the game starts.\n\n" +
                "Each Battle has five questions with four answer choices and a 15-second time limit per question. The first player to answer correctly earns 10 Battle Points. At the end, a leaderboard shows the final scores.\n\n" +
                "Battle Points are separate from your regular XP and levels."
        }
    ],
    footer: {
        text: "A new Daily Challenge is available after midnight UTC."
    }
};
