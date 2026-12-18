"use server";
import { featureOffMessage } from "@/lib/brand";
import { z } from "zod";
import { requireAccount } from "@/modules/accounts/session";
import type { ChatMessage } from "@/modules/care/types";

const allowed = [
  "Chat is not available here",
  "Chat opens once the professional accepts",
  "This chat is closed",
  "Write a message of up to 2,000 characters",
  "You are sending messages too quickly. Please wait a little",
  "Not permitted",
];
const thread = z.uuid();

export async function sendChatMessage(
  threadId: string,
  body: string,
): Promise<{ id?: string; error?: string }> {
  if (!thread.safeParse(threadId).success) return { error: allowed[0] };
  const { client } = await requireAccount();
  const { data, error } = await client.rpc("send_message", {
    p_thread: threadId,
    p_body: body,
  });
  if (error)
    return {
      error:
        featureOffMessage(error.message) ??
        (allowed.includes(error.message)
          ? error.message
          : "Your message was not sent. Check your connection and try again."),
    };
  return { id: String(data) };
}

/** Messages after the given time (or the latest 200). Throws so the panel can show it is reconnecting. */
export async function loadChatMessages(
  threadId: string,
  after?: string,
): Promise<ChatMessage[]> {
  if (!thread.safeParse(threadId).success) return [];
  const since =
    after && z.string().datetime({ offset: true }).safeParse(after).success
      ? after
      : undefined;
  const { client } = await requireAccount();
  const { data, error } = await client.rpc(
    "chat_messages_for",
    since ? { p_thread: threadId, p_after: since } : { p_thread: threadId },
  );
  if (error || !Array.isArray(data))
    throw new Error("Messages could not be loaded");
  return data as ChatMessage[];
}

export async function markChatRead(threadId: string): Promise<void> {
  if (!thread.safeParse(threadId).success) return;
  const { client } = await requireAccount();
  await client.rpc("mark_chat_read", { p_thread: threadId });
}
