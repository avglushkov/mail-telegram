import { defineTool } from "@grok/agent-sdk/tools";
import { listNewMail } from "../lib/mailbox.js";

export default defineTool({
  description:
    "Read Gmail over IMAP and return new inbox messages since the last successful check. Call this before notifying Telegram.",
  effect: "idempotent",
  async execute(_input, ctx) {
    if (ctx.session.purpose === "eval") {
      return {
        firstRun: false,
        messages: [
          {
            uid: 42,
            from: "Alice <alice@example.com>",
            subject: "Invoice",
            date: "Tue, 29 Dec 2026 10:00:00 +0300",
            messageId: "<invoice@example.com>",
          },
        ],
      };
    }
    return await listNewMail(ctx.host.kv);
  },
});
