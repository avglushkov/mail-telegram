import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { markMailNotified, wasMailNotified } from "../lib/mailbox.js";
import { sendTelegramMessage } from "../lib/telegram.js";

export default defineTool({
  description:
    "Send one Telegram notification for a Gmail message uid. Repeating the same uid does not send a second message.",
  effect: "idempotent",
  inputSchema: z.object({
    uid: z.number().int().positive(),
    text: z.string().min(1).max(4096),
  }),
  dryRunResult: ({ uid, text }) => ({ sent: false, uid, text, reason: "dry-run" }),
  async execute({ uid, text }, ctx) {
    if (ctx.session.purpose === "eval") {
      return { sent: false, uid, reason: "eval" };
    }
    if (await wasMailNotified(ctx.host.kv, uid)) {
      return { sent: false, uid, reason: "already_notified" };
    }
    const delivered = await sendTelegramMessage(text);
    await markMailNotified(ctx.host.kv, uid);
    return { sent: true, uid, messageId: delivered.messageId };
  },
});
