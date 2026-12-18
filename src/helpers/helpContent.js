
export const helpEmbed = {
    title: "🧠 Brain-Rush Help Center",
    description: "Welcome to Brain-Rush! Here are the available commands.",
    color: 0x5865F2,
    fields: [
        {
            name: "🎮 Daily Challenge Commands",
            value:
                "`!interest <topic>` - Save a custom topic and Easy, Medium or Hard difficulty.\n" +
                "`!daily` - Start or resume today's five-question quiz from a server channel.\n" +
                "`!daily <topic>` - Pick a one-off topic before starting today's round.\n" +
                "`!daily status` - Check your daily challenge progress.\n" +
                "Click a DM answer button or type `!answer 1` through `!answer 4`. " +
                "You have up to 25 seconds per question. After a timeout, use `!daily` to continue."
        },
        {
            name: "⚔️ Multiplayer Battle",
            value:
                "`!battle` - Create a lobby in a server channel. Click **Join**, then **Ready**. " +
                "The host joins automatically and can kick players before starting. Only the host can start, with all 2–10 players ready.\n" +
                "Five questions, 15 seconds each. First correct answer earns 10 Battle Points. Final rankings are separate from XP.\n" +
                "One active lobby or game per channel; one creation per host per server per UTC day. Restart cancels unfinished Battles without refunding creation."
        },
        {
            name: "🏆 Progression Commands",
            value:
                "`!level @user` - Check a player's XP and level.\n" +
                "`!leaderboard` - View the server XP leaderboard without registration.\n" +
                "`/leaderboard` - Same XP rankings, if the slash command is registered for the server.\n" +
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
                "Use `!daily` in a server to start or resume the five-question round. Use `!daily Formula 1` for a one-off topic before today's round starts. Use `!interest <topic>` to change the topic or difficulty for remaining questions without losing progress or XP."
        },
        {
            name: "3️⃣ Answer the Questions",
            value:
                "Click a DM button or type `!answer 1` through `!answer 4`; no reply to the prompt is needed. Watch the 25-second countdown bar or expiration timestamp. Reopening does not reset the timer, and midnight UTC cuts off the previous day's answers."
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
                "Use `!level @user` to check a player's progress and `!leaderboard` or the registered `/leaderboard` to compare server XP and levels."
        },
        {
            name: "8️⃣ Play Multiplayer Battle",
            value:
                "Use `!battle` in a server channel. Other members click **Join**. All 2–10 players, including the host, click **Ready** before the host can start. The host can kick players before starting; they cannot rejoin that Battle.\n\n" +
                "Each Battle has five questions with four answer choices and a 15-second time limit per question. The first player to answer correctly earns 10 Battle Points. At the end, a leaderboard shows the final scores.\n\n" +
                "Battle Points are separate from XP and levels. Each channel allows one open lobby or live Battle. Each host can create one per server per UTC day; joining does not use that allowance. A restart cancels unfinished Battles without refunding creation."
        }
    ],
    footer: {
        text: "A new Daily Challenge is available after midnight UTC."
    }
};
