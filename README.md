[![Open in GitHub Codespaces](https://github.com/codespaces/badge.svg)](https://github.com/codespaces/new?hide_repo_select=true&ref=main&repo=542440024)

# Javascript Discord BrainRush bot with GitHub Codespaces

BrainRush is a Discord leveling bot that rewards community engagement, daily question answering, and participation with XP, levels, and server-based rewards.

## Setup

For local development, use Node 22 and run `npm ci`. The existing Docker
and Codespaces configurations still select Node 18; this release documentation
does not change those runtimes.

1. Create a bot in the Discord Developer Portal and install it in your server.
   Enable **Message Content** for text commands and **Server Members** for
   member events such as welcome messages. Give the bot access to read and
   send messages and embed links in its game channels.
2. Copy `.env-sample` to `.env` if needed. Set the bot's `TOKEN` and add
   `GEMINI_API_KEY` from the [Gemini API keys page](https://aistudio.google.com/api-keys)
   for new daily and Battle questions. Optionally set `CHANNEL_NAME` to the
   name of a text channel for welcome messages.
3. Run `npm start`. In Discord, try `!help` or `!howtoplay`. If the bot
   cannot DM you a daily question, enable DMs from server members and retry
   `!daily` in the server.

In production, inject these values as runtime secrets. Never paste keys
into Discord, screenshots, source files or container build arguments.

### Question generation

The default `GEMINI_MODEL` is `gemini-3.1-flash-lite`. The bot sends the selected
topic and fixed instructions to the Google Gemini API. No player IDs,
server names, answers or chat history are sent. Use a free-tier project for free usage within quota. Paid projects may incur charges.
New daily rounds, changes to the remaining daily questions, and new Battle lobbies use Gemini. A busy server can reach its quota.
Resuming a saved round uses no request. If generation fails, the bot invites
the player to retry without counting an attempt or substituting a prepared quiz.
Topics can be up to 80 characters. Avoid private information, links and mentions.

## Daily trivia

See the [v2.1 release notes](RELEASE-2.1.md) for the release summary.

- `!interest <topic>` opens a five-minute difficulty menu only you can use. Your Easy, Medium, or Hard choice saves the topic and difficulty for this server.
- `!daily` starts or resumes your five-question challenge. New players default to sports at Medium.
- `!daily <topic>` (for example, `!daily Formula 1`) offers a difficulty choice for a one-off custom round without changing your preference. If today's round already exists, it resumes that round instead.
- `!daily status` shows the active topic and number completed, including timeouts.
- Use `!interest <topic>` mid-quiz to change the topic or difficulty of the remaining questions without losing progress or XP. After all five questions are complete, a new preference applies to the next daily round.
- Click an answer button in your DM or type `!answer 1` through `!answer 4` for the most recently opened quiz. No message reply is required.

Each question gives you up to **25 seconds** from delivery. Each segment of the shrinking
bar represents one second. If Discord delays an update, check the relative
expiration time. Reopening the quiz or restarting the bot does not reset the clock.
At **Time's up!**, the buttons are disabled, the question counts toward your five,
and you earn no XP. Use `!daily` in the same server to continue. The next clock
starts only when the next question appears. **Midnight UTC cuts off answers
to the previous day's quiz**, even if its displayed timer has time remaining.

Correct answers earn 5 XP on Easy, 7 on Medium, and 10 on Hard. Incorrect
answers earn no XP and do not remove existing XP. Both count toward the
five-question daily limit.

Daily challenges reset at midnight UTC. Progress and XP are stored in
`data/xp.sqlite` and survive bot restarts when that database is preserved.
Deployment must retain the data folder across restarts and updates.

The old question bank remains available for rounds started before the upgrade.
Generated questions can repeat across days and may contain factual errors.
Submitting an answer to the same question again cannot award extra XP.

## Multiplayer Battle

Type `!battle` with no arguments in a server channel to create a General
Knowledge lobby. The creator is added as host. Other players click **Join**,
then everyone, including the host, clicks **Ready**. Only the host can
**Start** when all **2–10 players** are ready. Before starting, the host can
remove players from the lobby; removed players cannot rejoin that Battle.

Each Battle has **five questions**, with one answer per player and up to
**15 seconds** per question. The first correct answer earns **10 Battle
Points** and advances the game. If nobody gets it right before time runs
out, the game advances without awarding points. Final rankings appear after
question five. Battle Points are separate from XP, levels, and rank rewards.

Each channel can have only one open lobby or active Battle. Each person can
create one Battle per server per UTC day; joining does not use that allowance.
A restart cancels open lobbies and unfinished Battles rather than resuming
them, and does not restore the host's daily creation allowance.

## XP and Leveling

Brain-Rush allows Discord server members to earn XP and level up.

- `!level @user` — View a user's total XP and current level.
- `!testxp @user <amount>` — Award a positive whole number of XP for testing (administrators only).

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

- `!leaderboard` is a text command. No slash-command registration is needed.
- `/leaderboard` is the slash command. To enable it, set `CLIENT_ID`
  (Discord application ID) and `GUILD_ID` (server ID) alongside the bot's
  `TOKEN`, then run `npm run register`. Use it in the configured server.

Both show the top 10 by server XP, with names, levels, and total XP. Neither shows Battle Points.

## Testing

Run automated tests:

```bash
npm test
```

Build without starting the bot:

```bash
npm run build
```

## SBOM maintenance

The checked-in [CycloneDX SBOM](sbom.cdx.json) includes runtime and development
dependencies. When the lockfile changes, regenerate it from the repository root
with npm's built-in SBOM command (example for Bash):

```bash
npm sbom --package-lock-only --sbom-format=cyclonedx > sbom.cdx.json
```

Verify the root version and dependency inventory against the final lockfile.
This is a lockfile inventory, not a scan of the deployed container.

