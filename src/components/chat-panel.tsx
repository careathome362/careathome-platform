"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Send } from "lucide-react";
import {
  loadChatMessages,
  markChatRead,
  sendChatMessage,
} from "@/modules/chat/actions";
import { looksLikePhoneNumber } from "@/modules/chat/phone";
import { chatPollDelay, unseen } from "@/modules/chat/poll";
import { useI18n } from "@/i18n/client";
import type { ChatMessage } from "@/modules/care/types";

type Outgoing = { key: string; body: string; failed?: string };

/** Adds new messages once each, kept in sending order. */
function merge(current: ChatMessage[], fresh: ChatMessage[]): ChatMessage[] {
  const byId = new Map(current.map((m) => [m.id, m]));
  for (const m of fresh) byId.set(m.id, m);
  return [...byId.values()].sort(
    (a, b) =>
      a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id),
  );
}

/**
 * Chat for one visit or care course. While the page is visible it checks for new messages every 5 seconds
 * during a conversation and more slowly while it is quiet (see chatPollDelay); hidden pages do not check.
 */
export function ChatPanel({
  thread,
  readOnly,
  initial,
  timezone,
}: {
  thread: string;
  readOnly: boolean;
  initial: ChatMessage[];
  timezone: string;
}) {
  const { t, text, locale } = useI18n();
  const [messages, setMessages] = useState<ChatMessage[]>(initial);
  const [outgoing, setOutgoing] = useState<Outgoing[]>([]);
  const [draft, setDraft] = useState("");
  const [reconnecting, setReconnecting] = useState(false);
  const latest = useRef<string | undefined>(initial.at(-1)?.created_at);
  const list = useRef<HTMLDivElement>(null);
  // Checks in a row that found nothing, and a way to return to the quick rhythm when someone is active.
  const quiet = useRef(0);
  const wake = useRef<() => void>(() => undefined);
  const known = useRef<ReadonlySet<string>>(new Set(initial.map((m) => m.id)));

  useEffect(() => {
    latest.current = messages.at(-1)?.created_at;
    known.current = new Set(messages.map((m) => m.id));
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [messages, outgoing]);

  useEffect(() => {
    markChatRead(thread).catch(() => undefined);
    if (readOnly) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    function schedule() {
      clearTimeout(timer);
      if (active && document.visibilityState === "visible")
        timer = setTimeout(poll, chatPollDelay(quiet.current));
    }
    async function poll() {
      if (!active || document.visibilityState !== "visible") return;
      try {
        const fresh = unseen(await loadChatMessages(thread, latest.current), known.current);
        if (!active) return;
        setReconnecting(false);
        if (fresh.length) {
          quiet.current = 0;
          setMessages((current) => merge(current, fresh));
          markChatRead(thread).catch(() => undefined);
        } else quiet.current += 1;
      } catch {
        if (!active) return;
        quiet.current += 1; // back off while the connection is down too
        setReconnecting(true);
      }
      schedule();
    }
    // Someone is active: return to quick checks (reschedules only when currently slow).
    wake.current = () => {
      const slow = chatPollDelay(quiet.current) > chatPollDelay(0);
      quiet.current = 0;
      if (slow) schedule();
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        quiet.current = 0;
        void poll();
      } else clearTimeout(timer);
    };
    document.addEventListener("visibilitychange", onVisible);
    schedule();
    return () => {
      active = false;
      clearTimeout(timer);
      wake.current = () => undefined;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [thread, readOnly]);

  async function send(body: string, key: string) {
    setOutgoing((list) => [
      ...list.filter((x) => x.key !== key),
      { key, body },
    ]);
    const result = await sendChatMessage(thread, body);
    if (result.error) {
      setOutgoing((list) =>
        list.map((x) => (x.key === key ? { ...x, failed: result.error } : x)),
      );
      return;
    }
    const fresh = await loadChatMessages(thread, latest.current).catch(
      () => [],
    );
    setOutgoing((list) => list.filter((x) => x.key !== key));
    setMessages((current) => merge(current, fresh));
    wake.current(); // a reply is likely soon
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    const body = draft.trim();
    if (!body) return;
    setDraft("");
    void send(body, crypto.randomUUID());
  }
  const time = (iso: string) =>
        new Intl.DateTimeFormat(locale, {
      timeZone: timezone,
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));

  return (
    <section className="chat-panel" id="chat" aria-label={t("chatp.label")}>
      <div className="chat-list" ref={list} aria-live="polite">
        {messages.length === 0 && outgoing.length === 0 && (
          <p className="muted text-xs">
            {t("chatp.empty")}
          </p>
        )}
        {messages.map((m) => (
          <div
            key={m.id}
            className={"chat-bubble " + (m.mine ? "mine" : "theirs")}
          >
            <p dir="auto">{m.body}</p>
            <small>
              {m.mine ? "You" : m.sender_name} · {time(m.created_at)}
            </small>
          </div>
        ))}
        {outgoing.map((x) => (
          <div key={x.key} className="chat-bubble mine sending">
            <p dir="auto">{x.body}</p>
            {x.failed ? (
              <small role="alert">
                                {text(x.failed)}{" "}
                <button
                  type="button"
                  className="text-button"
                  onClick={() => void send(x.body, x.key)}
                >
                  {t("chatp.retry")}
                </button>
              </small>
            ) : (
              <small>{t("otp.sending")}</small>
            )}
          </div>
        ))}
      </div>
      {reconnecting && (
        <p className="notice" role="status">
          {t("chatp.reconnecting")}
        </p>
      )}
      {readOnly ? (
        <p className="notice">{t("chatp.closed")}</p>
      ) : (
        <form onSubmit={submit} className="chat-form">
          <label className="sr-only" htmlFor={"chat-" + thread}>
            Message
          </label>
          <textarea
            id={"chat-" + thread}
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              wake.current();
            }}
            maxLength={2000}
            rows={2}
            dir="auto"
            placeholder={t("chatp.placeholder")}
          />
          {looksLikePhoneNumber(draft) && (
            <p className="hint">
              {t("chatp.phoneHint")}
            </p>
          )}
          <button className="primary-link" disabled={!draft.trim()}>
                        <Send size={16} className="flip-rtl" />
            {t("chatp.send")}
          </button>
        </form>
      )}
    </section>
  );
}
