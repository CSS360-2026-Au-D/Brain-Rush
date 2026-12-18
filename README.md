[![Open in GitHub Codespaces](https://github.com/codespaces/badge.svg)](https://github.com/codespaces/new?hide_repo_select=true&ref=main&repo=542440024)

# Javascript Discord BrainRush bot with GitHub Codespaces

BrainRush is a Discord leveling bot that rewards community engagement, daily question answering, and participation with XP, levels, and server-based rewards.

## Version 2.1 daily challenges

Type `!interest Japanese street food` and click **Easy**, **Medium** or **Hard** to get your first question by DM. See [release notes](RELEASE-2.1.md).

### Gemini setup

Use Node 22 and run `npm ci`. For local play, copy `.env-sample` to `.env`
if needed, set the Discord `TOKEN` and add `GEMINI_API_KEY` from the
[API keys page](https://aistudio.google.com/api-keys). Restart with `npm start`.
In production, inject these values as runtime secrets. Never paste keys
into Discord, screenshots, source files or container build arguments.

The default `GEMINI_MODEL` is `gemini-3.1-flash-lite`. The bot sends the selected
topic and fixed instructions to the Google Gemini API. No player IDs,
server names, answers or chat history are sent. Use a free-tier project for free usage within quota. Paid projects may incur charges.
Each new round and mid-round topic change uses a Gemini request. A busy server can reach its quota.
Resuming a saved round uses no request. If generation fails, the bot invites
the player to retry without counting an attempt or substituting a prepared quiz.
Topics can be up to 80 characters. Avoid private information, links and mentions.

### Commands

- `!help` displays available commands and help information.
- `!howtoplay` explains how to play Brain-Rush and how to earn XP through trivia challenges.
- `!interest ancient Egyptian mythology` opens a difficulty menu for five minutes. Only you can click it. Your selection saves the topic and difficulty for this server.
- `!daily` starts today's five-question challenge in your saved topic. New players default to sports at Medium.
- `!daily Formula 1` chooses a topic for a new challenge without changing your preference.
- `!daily status` shows the active topic and number completed, including timeouts.
- Use `!interest <topic>` mid-quiz to change topic or difficulty for the remaining questions. Answered questions and XP stay intact. After five answers, the change applies tomorrow.
- Click an answer button in your DM or type `!answer 1` through `!answer 4` for the most recently opened quiz. No message reply is required.

Each question gives you **25 seconds** from delivery. Each segment of the shrinking
bar represents one second. If Discord delays an update, check the relative
expiration time. Reopening the quiz or restarting the bot does not reset the clock.
At **Time's up!**, the buttons are disabled, the question counts toward your five,
and you earn no XP. Use `!daily` in the same server to continue. The next clock
starts only when the next question appears.
- `!level @user` — view a user's XP and level.

Correct answers earn 5 XP on Easy, 7 on Medium, and 10 on Hard. Incorrect
answers earn no XP and do not remove existing XP. Both count toward the
five-question daily limit.

Daily challenges reset at midnight UTC. Progress and XP are stored in
`data/xp.sqlite` and survive bot restarts when that database is preserved.
Deployment must retain the data folder across restarts and updates.

The old question bank remains available for rounds started before the upgrade.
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

