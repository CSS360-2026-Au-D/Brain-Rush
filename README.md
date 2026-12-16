[![Open in GitHub Codespaces](https://github.com/codespaces/badge.svg)](https://github.com/codespaces/new?hide_repo_select=true&ref=main&repo=542440024)

# Javascript Discord BrainRush bot with GitHub Codespaces

BrainRush is a Discord leveling bot that rewards community engagement, daily question answering, and participation with XP, levels, and server-based rewards.

## Version 2.1 daily challenges

Choose sports, science, gaming or movies. The DM footer shows whether
questions came from AI or the built-in bank. See [release notes](RELEASE-2.1.md).

### Optional Gemini setup

Use Node 22 and run `npm ci`. For local play, copy `.env-sample` to `.env`
if needed, set the Discord `TOKEN` and add `GEMINI_API_KEY` from the
[API keys page](https://aistudio.google.com/api-keys). Restart with `npm start`.
In production, inject these values as runtime secrets. Never paste keys
into Discord, screenshots, source files or container build arguments.

The default `GEMINI_MODEL` is `gemini-3.1-flash-lite`. The bot sends the selected
topic and fixed instructions to the Google Gemini API. No player IDs,
server names, answers or chat history are sent. Use a free-tier project for free usage within quota. Paid projects may incur charges.
Each bot process shares a successful batch per topic until midnight UTC.
If a request fails, new rounds use local questions for 60 seconds before
the next attempt. Missing keys keep the bot in local mode.

### Commands

- `!help` displays available commands and help information.
- `!howtoplay` explains how to play Brain-Rush and how to earn XP through trivia challenges.
- `!interest gaming` saves your preference for this server. Substitute any supported topic.
- `!daily` starts today's five-question challenge in your saved topic. Sports is the default.
- `!daily movies` chooses a topic for a new challenge without changing your preference.
- `!daily status` shows the active topic and number answered without consuming an attempt.
- Once started, today's challenge always resumes in its original topic.
- Check your Discord DM and type `!answer 1` through `!answer 4` directly. No message reply is required.
- `!level @user` — view a user's XP and level.

Correct answers earn 10 XP. Incorrect answers earn no XP and do not
remove existing XP. Both count toward the five-question daily limit.

Daily challenges reset at midnight UTC. Progress and XP are stored in
`data/xp.sqlite` and survive bot restarts when that database is preserved.
Deployment must retain the data folder across restarts and updates.

Local rounds reuse questions once fewer than five unseen questions remain.
Generated questions can repeat across days and may contain factual errors.
Previously answered question IDs cannot award XP again.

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

