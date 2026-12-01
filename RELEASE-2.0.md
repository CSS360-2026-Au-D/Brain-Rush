# Brain Rush 2.0 release notes

Players can save a trivia interest per server, play a five-question daily challenge in sports or science, and check their progress. Existing sports challenges and XP use the same SQLite database. Keep the deployment's data volume mounted at `/app/data` when updating the Docker container.

## Sprint 2 stories

These stories cover interest selection and curated daily challenges from [Brain-Rush #7](https://github.com/CSS360-2026-Au-D/Brain-Rush/issues/7). AI-generated questions remain future work on the parent issue.

| Story | Planned owner | Time estimate | Inputs, outputs and acceptance criteria |
| --- | --- | --- | --- |
| As a player, I want to save a trivia interest so my next challenge matches it. | NightEye1 | 45 min | Enter `!interest science` or `!interest sports`. The bot confirms the topic and remembers it across restarts in that server. An unsupported topic lists valid choices and preserves the previous preference. |
| As a player, I want to play questions about my chosen interest so I can earn XP on a topic I enjoy. | NightEye1 | 90 min | Enter `!daily` to receive five questions from the saved topic, one at a time. Reply with `!answer 1` through `!answer 4`. A correct reply earns 10 XP once. Restarting the challenge resumes progress, including after changing the preference. |
| As a player, I want to check how much of today's challenge I have finished so I know whether to keep playing. | NightEye1 | 30 min | Enter `!daily status`. Before starting, receive a prompt to begin. During play and after completion, receive the active topic and the number answered out of five. Repeated checks preserve progress and XP. |

## Private Interactive Quiz Session and User Experience Improvements

These stories focus on improving the player experience through better onboarding, command guidance, and private quiz interactions.

### Sprint 2 Stories

| Story | Planned owner | Time estimate | Inputs, outputs and acceptance criteria |
| --- | --- | --- | --- |
| [#13 — Implement New User Onboarding & Game Instructions](https://github.com/CSS360-2026-Au-D/Brain-Rush/issues/13) | MichaelHuang-bot | 1 hour | Provide clear instructions for new players through `!help` and `!howtoplay`. Display available commands and explain how to participate in daily challenges, submit answers, and understand XP and progression. |
| [#29 — Implement Unknown Command Handler](https://github.com/CSS360-2026-Au-D/Brain-Rush/issues/29) | MichaelHuang-bot | 1 hour | Handle unsupported commands and provide helpful guidance so players can discover valid commands and understand how to interact with the bot. |
| [#34 — Implement Private Interactive Quiz Session](https://github.com/CSS360-2026-Au-D/Brain-Rush/issues/34) | MichaelHuang-bot | 4–5 hours | Allow players to start a daily challenge in a server and complete it privately through DM. Players can submit answers using `!answer 1` through `!answer 4` without replying to a bot message. The bot provides answer feedback, sends the next question, and maintains individual quiz progress. |

**Total estimated time: 6–7 hours**

### New Features

**1. New User Onboarding & Game Instructions**

- `!help` displays available bot commands and their descriptions.
- `!howtoplay` provides step-by-step instructions for playing Brain Rush.
- Help content includes daily challenges, trivia interests, answers, XP progression, leaderboards, and rank rewards.
- These commands help new players understand the bot's functionality and get started.

**2. Unknown Command Handler**

- The bot handles unsupported commands.
- Players receive helpful guidance when they enter an unknown command.
- This helps players discover valid commands and improves command usability.

**3. Private Interactive Quiz Session**

- Players can start a daily challenge by entering `!daily` in a server channel.
- The bot sends quiz questions to the player's direct messages (DM).
- Players answer privately using `!answer 1`, `!answer 2`, `!answer 3`, or `!answer 4`.
- Players do not need to reply to a bot message to submit an answer.
- The bot provides feedback and sends the next question as the player progresses.
- Correct answers earn 10 XP.
- Quiz progress is maintained for the individual player.
- Private interactions reduce unnecessary messages in public server channels.

### Updated Help Commands

| Command | Description |
| --- | --- |
| `!help` | Display available commands and their descriptions. |
| `!howtoplay` | Show instructions for playing Brain Rush. |
| `!interest sports` | Save Sports as the preferred trivia interest. |
| `!interest science` | Save Science as the preferred trivia interest. |
| `!daily` | Start or resume the daily challenge. |
| `!daily sports` | Start a Sports daily challenge. |
| `!daily science` | Start a Science daily challenge. |
| `!daily status` | Check daily challenge progress. |
| `!answer 1-4` | Submit an answer to a quiz question through DM. |
| `!level @user` | Check a player's XP and level. |
| `!leaderboard` | View the server leaderboard. |
| `!ranks` | Display available server rank rewards. |
| `!rankadd <level> @role` | Configure a rank reward (Administrator only). |
| `!rankremove <level>` | Remove a rank configuration (Administrator only). |

### Discord Demonstration — User Experience Improvements

1. Enter `!help` to display the available commands.
2. Enter `!howtoplay` to demonstrate the game instructions.
3. Enter an unsupported command to demonstrate the unknown command handler.
4. Enter `!daily sports` in a server channel.
5. Show the bot's confirmation asking the player to check their DM.
6. Open the DM and demonstrate the first quiz question.
7. Submit an answer using `!answer 1`, `!answer 2`, `!answer 3`, or `!answer 4` without replying to the bot's message.
8. Show the answer feedback and the next question.
9. Demonstrate that the quiz interaction happens privately instead of filling the public server channel.

## Discord demonstration

In the deployed bot's server, use a player who has yet to start today's challenge. Send `!interest science`, then `!daily`. Reply directly to the question embed with the correct numbered answer. Send `!daily status`. Capture the topic confirmation, science prompt, XP feedback and progress in the screenshot. A second status check should show the same count.

## Reflection prompts for the submission

- Which part of integrating a second topic into the original sports flow took the most effort? Point to one code change or test you worked through.
- How did the actual time for your three stories compare with the estimates? What would you change for the AI portion of #7?

### Personal Reflection — User Experience Improvements

- The development work took approximately 7 hours. Time was spent considering how to improve user interaction and the overall experience from Version 1.0 to Version 2.0.
- One important challenge was implementing private quiz interactions so players could submit answers through DM without needing to reply to a specific bot message.
- Improving the help instructions also made the available commands and gameplay easier for players to understand.
- Communication with teammates was important during development because changes made by different team members could affect shared code and create merge conflicts. Timely communication helped coordinate changes and integration.

## Activity XP and Rank Rewards

Version 2.0 introduces additional progression features that reward members for participating in server conversations and answering trivia questions.

### Sprint 2 Stories

| Story | Owner | Estimated time |
| --- | --- | --- |
| [#36 — Implement activity-based XP](https://github.com/CSS360-2026-Au-D/Brain-Rush/issues/36) | LuisFloresACode | 2–3 hours |
| [#2 — Implement level rewards](https://github.com/CSS360-2026-Au-D/Brain-Rush/issues/2) | LuisFloresACode | 3–4 hours |
| [#37 — Implement server-specific rank configuration](https://github.com/CSS360-2026-Au-D/Brain-Rush/issues/37) | LuisFloresACode | 3–5 hours |

### New Features

- Members earn 5 XP per eligible server message.
- A 60-second cooldown prevents repeated messages from generating excessive XP.
- Members automatically unlock configured Discord rank rewards.
- Higher ranks can grant approved community permissions.
- Previous configured ranks are replaced when members advance, while unrelated roles are preserved.
- Rank configurations are stored persistently in SQLite and are independent between servers.
- Rank progression is integrated with activity XP, trivia XP, and administrative XP commands.

### New Commands

| Command | Description |
| --- | --- |
| `!ranks` | Display available server rank rewards. |
| `!rankadd <level> @role` | Configure a rank reward (Administrator only). |
| `!rankremove <level>` | Remove a rank configuration (Administrator only). |

### Deployment Requirements

- Brain Rush requires the Manage Roles permission.
- The bot's highest Discord role must be positioned above configured reward roles.
- Reward roles must contain only approved permissions.
- The existing SQLite data volume must remain mounted to preserve XP and rank configurations.

### Testing

- Five automated activity XP tests passed.
- Three existing XP and leveling tests passed.
- Application build completed successfully.
- Rank configuration and permission validation were tested through Discord.
- Mocked testing verified rank integration with DM trivia.
- Seven daily challenge tests passed, including private DM quiz interactions.
- **15 automated tests passed in total.**

### Discord Demonstration — Activity XP and Rank Rewards

Use `!level @user` to display a member's current XP and level. Send a regular server message and check the member's XP again to demonstrate activity-based progression. Send another message within 60 seconds to demonstrate cooldown enforcement.

Administrators can configure reward roles using `!rankadd`, and members can view available rewards using `!ranks`.

Use `!testxp @user <amount>` to demonstrate automatic rank advancement. Verify that the highest eligible rank is assigned, previous configured ranks are removed, and unrelated roles are preserved.

### Known Limitations

- Activity XP cooldowns reset when the bot restarts.
- Removing a rank configuration does not automatically revoke previously assigned roles.
- Dedicated automated rank progression tests remain future work.
- Activity XP cooldowns reset when the bot restarts.
- Removing a rank configuration does not automatically revoke previously assigned roles.
- Dedicated automated rank progression tests remain future work.

