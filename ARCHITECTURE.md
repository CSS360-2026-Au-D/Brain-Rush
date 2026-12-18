## 1. Discord Bot & Interaction (Michael)

### 1.1 Overview

This section describes the system context of Brain-Rush and how users communicate with the bot through Discord. It outlines the boundary between our application and external platforms, followed by a detailed explanation of the event-driven architecture that handles incoming interactions (such as slash commands and message commands).

### 1.2 System Context Diagram

The following diagram illustrates how Brain-Rush interacts with the external environment as a black-box system.

```mermaid
flowchart LR
    %% External Entities
    U[Discord User]
    DC[Discord Platform]
    
    %% Core System Boundary
    subgraph Brain-Rush System
        BOT[src/app.js]
    end
    
    %% External Dependencies
    DB[(Local SQLite)]
    QG[Gemini API]

    %% Data Flows
    U -- "1. Slash Commands / Message Commands" --> DC
    DC -- "2. Gateway Events (WebSocket)" --> BOT
    BOT -- "3. REST API Responses" --> DC
    DC -- "4. Render UI/Embed" --> U
    
    BOT -- "5. Read/write XP, ranks, and game state" --> DB
    BOT -- "6. Request a generated question set" --> QG
```
System Boundary Explanation:

Discord Platform acts as the middleman. Users can interact via Slash Commands (handled by `interactionCreate.js`) or Prefix Message Commands like !level (handled by `messageCreate.js`). The bot relies on Discord's Gateway and REST API.

Brain-Rush System (`src/app.js`) is the core system boundary. It receives events, processes them, and sends responses.

SQLite stores local state. Gemini is an external service used to generate new question sets; saved questions do not require another request to grade.

### 1.3 Event Handling Explanation
To translate user inputs (like /leaderboard) into bot actions, Brain-Rush uses an Event-Driven Architecture. The lifecycle of an event operates as follows:

1. Command Registration (REST API)
To enable `/leaderboard` in a server, `src/registerCommands.js` registers it with Discord. Text commands such as `!leaderboard` do not need registration.

2. Event Reception (Gateway WebSocket)
Once logged in via `src/app.js`, the bot maintains a persistent WebSocket connection to the Discord Gateway. Discord sends message events for text commands and interaction events for slash commands, buttons, and menus.

3. Event Loading and Routing
During startup, helper scripts (`src/helpers/loadEvents.js` and `loadFiles.js`) automatically scan and load all event listeners from the `src/events/` directory.
The `src/events/interactionCreate.js` file acts as the central router. It listens for the INTERACTION_CREATE event and routes the payload based on the interaction type (e.g., ChatInputCommand or Button) and the commandName (e.g., matching it to the leaderboard handler).

4. Asynchronous Response
The handler then executes the business logic. For example, it will request data from the XP module (Person 3). Once the data is retrieved, it constructs a Discord Embed and sends it back via the REST API. This WebSocket-in / REST-out mechanism ensures the bot remains highly responsive and can handle concurrent interactions across multiple servers.

### 1.4 Extension Guide

**How to add a new slash command:**
1. Define the command's data and execution logic in the codebase.
2. Run the registration script to sync the new command to Discord.
3. Add the routing logic in `src/events/interactionCreate.js` by matching the new commandName. The core `app.js` configuration does not need to be modified.

**How to add a new message (prefix) command:**
If you want to add a command that is triggered by normal messages (e.g., !level):
1. Write the execution logic and add it to the `src/events/messageCreate.js` file.
2. Add a condition to check if the message content starts with your prefix and command name.
3. *Note: Unlike slash commands, message commands do NOT need to be registered with Discord via the REST API.*

> *Note: For the data flow of the /leaderboard command and XP calculations, please refer to Section 3.*


## 2. Trivia Generation and Gameplay (Subodh)

### Shared question generation

[aiQuestions.js](src/trivia/aiQuestions.js) requests five questions from Gemini for a topic and difficulty. It validates the response and four distinct choices per question, shuffles the correct answer into the choices, and assigns IDs locally. Discord displays the question and choices, not the answer key. Generation failure does not consume a daily round or a Battle creation. Legacy daily rounds without saved generated questions still resolve their IDs against the local question bank; new rounds do not fall back to it.

### Daily trivia and persisted deadlines

| Component | Responsibility |
| --- | --- |
| [handleTrivia.js](src/trivia/handleTrivia.js) | Routes server commands, difficulty choices and DM text answers. |
| [interests.js](src/trivia/interests.js) | Validates custom topics and stores topic and difficulty preferences per server and user. |
| [dailyChallenge.js](src/trivia/dailyChallenge.js) | Stores the UTC day, ordered question IDs, generated questions and answer keys, completed count, active deadline, Discord message ID, and feedback. |
| [questionTimer.js](src/trivia/questionTimer.js) and [quizPresentation.js](src/trivia/quizPresentation.js) | Present prompts, animate the countdown, close expired prompts, and coordinate edits with button and text answers. |
| [ready.js](src/events/ready.js) | Restores active daily timers from SQLite and reconciles deadlines that passed while the bot was offline. |

A same-day resume reuses the saved round and active deadline. A successful interest change replaces only the unfinished questions. After Discord acknowledges a presented question, the bot persists its 25-second deadline and message reference; a failed send does not start the clock. Scheduled edits derive their display from the deadline rather than decrementing an independent counter. Discord may delay edits, so the embed also shows a relative expiration timestamp.

Both answer paths use the same SQLite transaction. It checks the UTC day, current question and deadline. A correct answer awards 5, 7, or 10 XP for the stored Easy, Medium, or Hard question. A wrong answer or timeout advances progress without XP; repeat answers cannot award XP again. XP and progression commit together, independent of Discord edits. A successful answer presents the next question when one remains. After a timeout, the bot attempts to disable the expired buttons and waits for the player to use `!daily` before starting the next clock. Answers for an earlier UTC day are rejected even if its displayed deadline has not passed.

### Multiplayer Battle

[messageCreate.js](src/events/messageCreate.js) handles the server-only `!battle` command. [battle.js](src/trivia/battle.js) generates a Medium General Knowledge set, creates the lobby and host entry, and enforces one open or active Battle per channel and one creation per host per server per UTC day. [battlePresentation.js](src/trivia/battlePresentation.js) renders the lobby, questions, and results. [interactionCreate.js](src/events/interactionCreate.js) routes Join, Ready, Start, kick, and answer interactions and schedules round timeouts.

A lobby requires 2–10 ready players, including the host, before the host can start; only the host can kick players before play. Each of the five questions allows one answer per player and lasts up to 15 seconds. The first correct answer earns 10 Battle Points and advances play; otherwise timeout advances without points. Final rankings sort by score, then join time. Scores are stored separately from regular XP. On startup, [app.js](src/app.js) cancels lobbies and in-progress Battles rather than restoring them. Creation records remain in SQLite.


## 3. XP, Levels & Database (Luis)

### Overview

The XP system manages how users earn experience points, level up, and have their progress saved. Brain Rush uses SQLite to store XP persistently so users do not lose their progress when the bot restarts. The system separates XP calculations from database operations, allowing other features, such as daily trivia and the leaderboard, to access the same data.

### Data Flow Diagram

The following diagram illustrates how XP is awarded, stored, and retrieved throughout the bot.

<img width="2436" height="1206" alt="image" src="https://github.com/user-attachments/assets/0651ebc5-7517-47b4-8519-441b82933201" />

Correct daily answers award 5 XP on Easy, 7 on Medium, or 10 on Hard. The XP system adds the reward to the user's existing server XP, calculates their level, and saves the new total to SQLite. Battle Points are not part of this total.

The leaderboard can retrieve stored XP records independently to rank users. It does not need to communicate directly with the XP-awarding process.

### XP and Database Implementation

The XP system is divided into two main modules:

- **`src/xp/xpManager.js`:** Handles XP awards and level calculations through functions such as `awardXP()` and `calculateLevel()`.
- **`src/xp/xpStorage.js`:** Handles persistent storage, including saving and loading user XP using SQLite.

XP records are associated with a user's Discord ID and server ID, allowing progress to be tracked separately across servers. Levels are calculated from accumulated XP rather than requiring a separate leveling system.
