---
cron: "0 * * * *"
---

Check Gmail for new inbox messages. Call `list_new_mail` first.

If `firstRun` is true, stop and do not send Telegram.

If there are no messages, stop.

For each message, oldest first, call `send_telegram` with that `uid` and a short Russian note that includes the sender, subject, and date.

Do not invent mail. Do not notify the same uid twice.
