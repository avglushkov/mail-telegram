import type { HostKvApi } from "@grok/agent-sdk";
import { requireEnv } from "./env.js";
import { parseHeaders } from "./headers.js";
import { ImapClient } from "./imap.js";

const CURSOR_KEY = "gmail.cursor";
const NOTIFIED_KEY = "gmail.notified";
const PENDING_KEY = "gmail.pending";
const MAX_MESSAGES = 20;

export type MailMessage = {
  uid: number;
  from: string;
  subject: string;
  date: string;
  messageId: string;
};

export type NewMailResult = {
  firstRun: boolean;
  messages: MailMessage[];
};

export async function listNewMail(kv: HostKvApi): Promise<NewMailResult> {
  const client = await openInbox();
  try {
    const allUids = (await client.uidSearch("ALL")).sort((a, b) => a - b);
    const cursor = asNumber(await kv.get(CURSOR_KEY));
    if (cursor === undefined) {
      const baseline = allUids.at(-1) ?? 0;
      await kv.put(CURSOR_KEY, baseline);
      await kv.put(NOTIFIED_KEY, []);
      await kv.put(PENDING_KEY, []);
      return { firstRun: true, messages: [] };
    }

    const notified = new Set(asNumberArray(await kv.get(NOTIFIED_KEY)));
    const fresh = allUids.filter((uid) => uid > cursor && !notified.has(uid));
    const selected = fresh.slice(0, MAX_MESSAGES);
    await kv.put(PENDING_KEY, selected);

    const headers = await client.uidFetchHeaders(selected);
    const messages = selected.map((uid) => {
      const parsed = parseHeaders(headers.get(uid) ?? "");
      return {
        uid,
        from: parsed.from ?? "",
        subject: parsed.subject ?? "(без темы)",
        date: parsed.date ?? "",
        messageId: parsed["message-id"] ?? "",
      };
    });
    return { firstRun: false, messages };
  } finally {
    await client.logout();
  }
}

export async function markMailNotified(kv: HostKvApi, uid: number): Promise<void> {
  const notified = new Set(asNumberArray(await kv.get(NOTIFIED_KEY)));
  notified.add(uid);
  const pending = asNumberArray(await kv.get(PENDING_KEY));
  const cursor = asNumber(await kv.get(CURSOR_KEY)) ?? 0;
  const remaining = pending.filter((pendingUid) => !notified.has(pendingUid));
  await kv.put(NOTIFIED_KEY, [...notified].filter((notifiedUid) => notifiedUid > cursor));
  if (pending.length > 0 && remaining.length === 0) {
    const nextCursor = Math.max(cursor, ...pending);
    await kv.put(CURSOR_KEY, nextCursor);
    await kv.put(PENDING_KEY, []);
    await kv.put(
      NOTIFIED_KEY,
      [...notified].filter((notifiedUid) => notifiedUid > nextCursor),
    );
    return;
  }
  await kv.put(PENDING_KEY, remaining);
}

export async function wasMailNotified(kv: HostKvApi, uid: number): Promise<boolean> {
  return asNumberArray(await kv.get(NOTIFIED_KEY)).includes(uid);
}

async function openInbox(): Promise<ImapClient> {
  const client = await ImapClient.connect("imap.gmail.com", 993);
  await client.login(requireEnv("GMAIL_USER"), requireEnv("GMAIL_APP_PASSWORD"));
  await client.examineInbox();
  return client;
}

function asNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function asNumberArray(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  return value.filter((entry): entry is number => typeof entry === "number");
}
