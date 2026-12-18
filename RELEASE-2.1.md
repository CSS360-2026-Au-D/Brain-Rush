# Brain-Rush 2.1 release candidate

## Personalized daily trivia

[Team story #7](https://github.com/CSS360-2026-Au-D/Brain-Rush/issues/7) · Medium

As a player, I want five daily questions about my saved interest so I can
practice a topic I enjoy and earn XP without choosing it every day.

- Save a free-form topic per server. Gemini generates a new quiz for each player. Use `!interest <topic>` and choose Easy, Medium or Hard to switch topic or difficulty without resetting XP or the daily limit. Override the topic for a new round with `!daily <topic>`.
- Show five questions in DMs with four distinct choices and at most one answer per question. Label the source in the footer.
- Allow 25 seconds from delivery. A shrinking bar and seconds counter show time left, with a Discord relative timestamp if edits lag. Resuming or restarting keeps the deadline.
- At **Time's up!**, disable answers and count the question for zero XP. Use `!daily` in the server to present the next question and start its clock.
- Award XP once per correct answer: 5 for Easy, 7 for Medium, and 10 for Hard. Keep the same questions, answer key and progress on resume.
- Keep the daily attempt available and offer a retry if the key is absent, the request times out or the response fails validation.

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
- [ ] Review and merge against current team main. Run `npm ci`, `npm test` and `npm run build`. Verify the CycloneDX SBOM against the final lockfile.
- [ ] Tag the approved merge commit `v2.1` and publish the release notes. The current Docker workflow listens for pushes to the `release` branch. A tag alone does not deploy the bot.
- [ ] Back up and persist `/app/data`, configure runtime secrets, deploy the approved build and confirm the running revision.
- [ ] With an unused daily round, screenshot the difficulty buttons after `!interest Japanese street food` and the first DM showing four options and the AI footer. Check the question and answer for accuracy.
- [ ] Capture `!answer` feedback, `!daily status` and `!level @user`. Verify resume after a restart. Use a separate test instance without the key to verify the retry message.
- [ ] Attach production screenshots and the story link, record actual effort and add the team's demo reflection before submission.
