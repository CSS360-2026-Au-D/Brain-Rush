# Brain-Rush 2.1 release candidate

## Personalized daily trivia

As a player, I want five daily questions about my saved interest so I can
practice a topic I enjoy and earn XP without choosing it every day.

- Save a free-form topic per server. Gemini generates a new quiz for each player. Use `!interest <topic>` and choose Easy, Medium or Hard to switch topic or difficulty without resetting XP or the daily limit. Override the topic for a new round with `!daily <topic>`.
- Use `!daily` in the server to start or resume the five-question round. `!daily <topic>` overrides the topic only before a round exists for the day. In DMs, click an answer button or send `!answer 1` through `!answer 4` without replying to the prompt.
- Allow up to 25 seconds from delivery. A shrinking bar and seconds counter show time left, with a Discord relative timestamp if edits lag. Resuming or restarting keeps the deadline, but midnight UTC cuts off answers to the previous day's round.
- At **Time's up!**, disable answers and count the question for zero XP. Use `!daily` in the server to present the next question and start its clock.
- Award XP once per correct answer: 5 for Easy, 7 for Medium, and 10 for Hard. Keep the same questions, answer key and progress on resume.
- Keep the daily attempt available and offer a retry if the key is absent, the request times out or the response fails validation.

## Multiplayer Battle

- Run `!battle` in a server channel to create a General Knowledge lobby. The creator is the host and is added automatically. Other players click **Join**, then everyone clicks **Ready**. Only the host can **Start** when all 2–10 players are ready, or kick players before starting. Kicked players cannot rejoin that Battle.
- Play five questions with one answer per player and up to 15 seconds per question. The first correct answer earns 10 Battle Points and advances the game; a timeout without a correct answer advances without awarding points. Final rankings are shown after question five. Battle Points do not affect XP, levels, or ranks.
- Allow one open lobby or active Battle per channel and one creation per host per server per UTC day. Joining does not use the creation allowance. Restarting cancels unfinished lobbies and games without refunding that allowance.

## XP leaderboards

`!leaderboard` works in a server without registration. Register `/leaderboard` separately with `npm run register` for the target server; see the [setup guide](README.md#server-leaderboard). Both show the server's top ten by XP, not Battle Points.

## Estimate and reflection

Estimated effort is 6 hours. Allow 1 hour for planning and prompts, 2 for
generation and validation, 1 for SQLite and Discord integration, 1 for
tests and 1 for deployment and evidence.

The v2.0 flow already let players save a topic and resume a DM challenge.
Keeping those commands makes the new feature easy to try. Saving only IDs
worked for a fixed question bank, but generated answers can change between
requests. Saving the full round lets players resume fairly after a restart.
The next review should check factual accuracy and compare response times
with the local bank.

## Release checklist

- [ ] Confirm sprint assignment and Kanban status. Story #7 was already closed before this implementation.
- [ ] Review and merge against current team main. Run `npm ci`, `npm test` and `npm run build`. Verify the CycloneDX SBOM against the final lockfile; see [SBOM maintenance](README.md#sbom-maintenance) if regeneration is needed.
- [ ] Tag the approved merge commit `v2.1` and publish the release notes. A push to the `release` branch builds and publishes the `latest` image. Neither tagging nor publishing the image rolls out a running container.
- [ ] Verify the release image and runtime, back up and persist `/app/data`, configure runtime secrets, roll out the approved image, and confirm the running revision.
- [ ] With an unused daily round, screenshot the difficulty buttons after `!interest Japanese street food` and the first DM showing four options and the AI footer. Check the question and answer for accuracy.
- [ ] Capture `!answer` feedback, `!daily status` and `!level @user`. Verify resume after a restart. Use a separate test instance without the key to verify the retry message.
- [ ] Verify Battle lobby controls, timer and scoring, final rankings, creation limits, and cancellation on restart. Check that Battle Points do not change the XP leaderboard.
- [ ] Attach production screenshots and the story link, record actual effort and add the team's demo reflection before submission.
