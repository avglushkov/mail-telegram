import { requireEnv } from "./env.js";

export async function sendTelegramMessage(text: string): Promise<{ messageId: number }> {
  const token = requireEnv("TELEGRAM_BOT_TOKEN");
  const chatId = requireEnv("TELEGRAM_CHAT_ID");
  const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text: text.slice(0, 4096),
    }),
  });
  const payload = (await response.json()) as {
    ok?: boolean;
    description?: string;
    result?: { message_id?: number };
  };
  if (!response.ok || !payload.ok || payload.result?.message_id === undefined) {
    throw new Error(payload.description ?? `Telegram HTTP ${response.status}`);
  }
  return { messageId: payload.result.message_id };
}
