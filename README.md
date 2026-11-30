[![Open in GitHub Codespaces](https://github.com/codespaces/badge.svg)](https://github.com/codespaces/new?hide_repo_select=true&ref=main&repo=542440024)

# Javascript Discord BrainRush bot with GitHub Codespaces

BrainRush is a Discord leveling bot that rewards community engagement, daily question answering, and participation with XP, levels, and server-based rewards.

## Version 2.0 daily challenges

Choose from 15 sports questions or 10 science questions. Both topics use
curated multiple-choice questions.

### Commands

- `!help` displays available commands and help information.
- `!howtoplay` explains how to play Brain-Rush and how to earn XP through trivia challenges.
- `!interest science` or `!interest sports` saves your preference for this server.
- `!daily` starts today's five-question challenge in your saved topic. Sports is the default.
- `!daily sports` or `!daily science` chooses a topic for a new challenge.
- `!daily status` shows the active topic and number answered without consuming an attempt.
- Once started, today's challenge always resumes in its original topic.
- Check your Discord DM and type `!answer 1` through `!answer 4` directly. No message reply is required.
- `!level @user` — view a user's XP and level.

Correct answers earn 10 XP. Incorrect answers earn no XP and do not
remove existing XP. Both count toward the five-question daily limit.

Daily challenges reset at midnight UTC. Progress and XP are stored in
`data/xp.sqlite` and survive bot restarts when that database is preserved.
Deployment must retain the data folder across restarts and updates.

Questions do not repeat until the selected topic's question bank is
exhausted. Previously answered question messages cannot award XP again.

## XP and Leveling

Brain-Rush allows Discord server members to earn XP and level up.

- `!level @user` — View a user's total XP and current level.
- `!testxp @user amount` — Award XP to a user for testing purposes (administrators only).

Users begin at Level 1 with 0 XP and gain one level for every 100 XP earned.

XP is stored using SQLite and tracked separately for each user and Discord server. XP persists between bot restarts as long as the database is preserved.

### Activity XP and Rank Rewards

Members earn XP by participating in server conversations and correctly answering trivia questions.

- Earn 5 XP per eligible message, with a 60-second cooldown per user per server.
- Bot messages and commands do not earn activity XP.
- Members gain one level for every 100 XP earned.
- XP and rank configurations are stored persistently using SQLite.
- Administrators can configure custom Discord roles as level rewards.
- Members automatically receive their highest eligible rank, replacing their previous configured rank while retaining unrelated roles.
- Reward roles support approved community permissions, such as attaching files, embedding links, and using external emojis and stickers.

#### Rank Commands

| Command | Description |
|---|---|
| `!ranks` | Display configured rank rewards and their required levels. |
| `!rankadd <level> @role` | Configure a rank reward (Administrator only). |
| `!rankremove <level>` | Remove a rank configuration (Administrator only). |

#### Server Configuration

Brain Rush requires the Manage Roles permission to assign rank rewards. The bot's highest role must be positioned above all configured reward roles.

Reward roles cannot contain administrative or moderation permissions.

Removing a rank configuration does not automatically revoke previously assigned roles.

## Server Leaderboard

Brain-Rush includes a leaderboard that ranks server members based on their total XP.

### Command

`!leaderboard` — Display the top 10 users in the server, ranked by XP.

The leaderboard displays each user's name, current level, and total XP.

Slash Command Setup
The leaderboard uses a Discord slash command, which must be registered before use.

Add the following variables to your .env file:

TOKEN — Discord bot token.
CLIENT_ID — Discord application ID.
GUILD_ID — Discord server ID.

Register the command by running:

npm run register

Once registered, use /leaderboard in the configured Discord server.

The leaderboard uses the same XP database as the leveling and trivia systems.

## Testing

Run automated tests:

```bash
npm test
```

Build and start the bot:

```bash
npm start
```

Use a `.env` file containing the bot's `TOKEN`. Never commit that file.

