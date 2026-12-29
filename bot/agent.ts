import { defineAgent } from "@grok/agent-sdk";

export default defineAgent({
  model: {
    id: "grok-4.7",
    params: [
      { id: "reasoning_effort", value: "high" },
      { id: "fast", value: "true" },
    ],
  },
  hosting: {
    egressDomains: ["imap.gmail.com:993", "api.telegram.org"],
    secretNames: [
      "GMAIL_USER",
      "GMAIL_APP_PASSWORD",
      "TELEGRAM_BOT_TOKEN",
      "TELEGRAM_CHAT_ID",
    ],
  },
});
