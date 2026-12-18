import { restoreTimers } from "../trivia/questionTimer.js";
import { Events } from "discord.js";

const event = {
  name: Events.ClientReady,
  once: true,
  execute(client) {
    restoreTimers(client);
    console.log(`
    ############################################################
    #  Logged in as ${client.user.username}!
    #  Serving ${client.guilds.cache.size} servers.
    #  Serving ${client.users.cache.size} users.
    ############################################################
  `);
  },
};

export default event;
