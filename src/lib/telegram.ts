/**
 * Minimal Telegram Bot API sender — fire-and-forget, never throws, own 5s
 * timeout. Shared across the app (order notifications already have their own
 * inline copy; this is used by the cooperation form).
 *
 * Reads TELEGRAM_BOT_TOKEN. The chat is the `chatId` argument, or
 * TELEGRAM_CHAT_ID when omitted. Returns whether Telegram accepted it.
 */
export async function sendTelegram(
  text: string,
  chatId?: string,
): Promise<boolean> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chat = chatId || process.env.TELEGRAM_CHAT_ID;
  if (!token || !chat) return false;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(
      `https://api.telegram.org/bot${token}/sendMessage`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          chat_id: chat,
          text,
          parse_mode: "HTML",
          disable_web_page_preview: true,
        }),
        signal: controller.signal,
      },
    );
    return res.ok;
  } catch (err) {
    console.error("sendTelegram failed (non-fatal):", err);
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/** Escape the HTML-sensitive chars for Telegram parse_mode: "HTML". */
export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/** "27.11.2026 15:49" in Kyiv time. */
export function kyivTimestamp(): string {
  const parts = new Intl.DateTimeFormat("uk-UA", {
    timeZone: "Europe/Kyiv",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date());
  const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
  return `${p.day}.${p.month}.${p.year} ${p.hour}:${p.minute}`;
}
