# Brain Rush 2.0 release notes

Players can save a trivia interest per server, play a five-question daily challenge in sports or science, and check their progress. Existing sports challenges and XP use the same SQLite database. Keep the deployment's data volume mounted at `/app/data` when updating the Docker container.

## Sprint 2 stories

These stories cover interest selection and curated daily challenges from [Brain-Rush #7](https://github.com/CSS360-2026-Au-D/Brain-Rush/issues/7). AI-generated questions remain future work on the parent issue.

| Story | Planned owner | Time estimate | Inputs, outputs and acceptance criteria |
| --- | --- | --- | --- |
| As a player, I want to save a trivia interest so my next challenge matches it. | NightEye1 | 45 min | Enter `!interest science` or `!interest sports`. The bot confirms the topic and remembers it across restarts in that server. An unsupported topic lists valid choices and preserves the previous preference. |
| As a player, I want to play questions about my chosen interest so I can earn XP on a topic I enjoy. | NightEye1 | 90 min | Enter `!daily` to receive five questions from the saved topic, one at a time. Reply with `!answer 1` through `!answer 4`. A correct reply earns 10 XP once. Restarting the challenge resumes progress, including after changing the preference. |
| As a player, I want to check how much of today's challenge I have finished so I know whether to keep playing. | NightEye1 | 30 min | Enter `!daily status`. Before starting, receive a prompt to begin. During play and after completion, receive the active topic and the number answered out of five. Repeated checks preserve progress and XP. |

## Discord demonstration

In the deployed bot's server, use a player who has yet to start today's challenge. Send `!interest science`, then `!daily`. Reply directly to the question embed with the correct numbered answer. Send `!daily status`. Capture the topic confirmation, science prompt, XP feedback and progress in the screenshot. A second status check should show the same count.

## Reflection prompts for the submission

- Which part of integrating a second topic into the original sports flow took the most effort? Point to one code change or test you worked through.
- How did the actual time for your three stories compare with the estimates? What would you change for the AI portion of #7?
