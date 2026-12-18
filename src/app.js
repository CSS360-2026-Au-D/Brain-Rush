
import { Client, GatewayIntentBits, Partials, Collection } from "discord.js";
import { loadEvents } from "./helpers";
import path from "path";
import { cancelUnfinishedBattles } from "./trivia/battle.js";

const TOKEN = process.env.TOKEN;

const {
  Guilds,
  GuildMembers,
  GuildMessages,
  MessageContent,
  DirectMessages
} = GatewayIntentBits;

const { User, Message, GuildMember, ThreadMember, Channel } = Partials;

const client = new Client({
  intents: [
    Guilds,
    GuildMembers,
    GuildMessages,
    MessageContent,
    DirectMessages
  ],
  partials: [User, Message, GuildMember, ThreadMember, Channel],
});

client.events = new Collection();

const cancelledBattles = cancelUnfinishedBattles();
console.log(`Cancelled ${cancelledBattles} unfinished Battle(s) from the previous session.`);

loadEvents(client, path.join(__dirname, "events"));

client.login(TOKEN);
