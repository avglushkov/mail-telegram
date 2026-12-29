import { defineEval } from "@grok/agent-sdk/evals";

export default defineEval({
  tags: ["smoke"],
  description: "New mail is listed and notified once.",
  async test(t) {
    await t.send("Check Gmail and notify Telegram about any new messages.");
    t.succeeded();
    t.calledTool("list_new_mail");
    t.calledTool("send_telegram");
  },
});
