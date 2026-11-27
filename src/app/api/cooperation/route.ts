import { NextResponse, type NextRequest } from "next/server";
import { sendTelegram, escapeHtml, kyivTimestamp } from "@/lib/telegram";

/**
 * POST /api/cooperation
 *
 * Receives a B2B partnership enquiry from the /cooperation page (4 fields)
 * and forwards it to the working Telegram chat. The chat is
 * TELEGRAM_COOP_CHAT_ID if set, otherwise the same TELEGRAM_CHAT_ID used for
 * orders. No database write — the spec asks only for the Telegram ping.
 */

interface Body {
  business?: string;
  name?: string;
  phone?: string;
  interest?: string;
}

export async function POST(req: NextRequest) {
  let body: Body;
  try {
    body = (await req.json()) as Body;
  } catch {
    return NextResponse.json({ error: "Некоректний запит" }, { status: 400 });
  }

  const business = (body.business ?? "").trim();
  const name = (body.name ?? "").trim();
  const phone = (body.phone ?? "").trim();
  const interest = (body.interest ?? "").trim();

  // All four fields are required.
  if (!business || !name || !phone || !interest) {
    return NextResponse.json(
      { error: "Усі поля обов'язкові" },
      { status: 400 },
    );
  }
  // Defensive length caps — a form, not an essay.
  if (
    business.length > 200 ||
    name.length > 120 ||
    phone.length > 32 ||
    interest.length > 1000
  ) {
    return NextResponse.json({ error: "Задовге значення" }, { status: 400 });
  }

  const text = [
    "🤝 <b>Нова заявка на співпрацю</b>",
    "",
    `🏠 Заклад: ${escapeHtml(business)}`,
    `👤 Ім'я: ${escapeHtml(name)}`,
    `📞 Телефон: ${escapeHtml(phone)}`,
    `❓ Цікавить: ${escapeHtml(interest)}`,
    "",
    `🕐 ${kyivTimestamp()}`,
  ].join("\n");

  const delivered = await sendTelegram(
    text,
    process.env.TELEGRAM_COOP_CHAT_ID || undefined,
  );

  if (!delivered) {
    // Don't silently swallow a lost lead — let the form show a retry hint.
    console.error(
      "cooperation: Telegram not delivered (check TELEGRAM_BOT_TOKEN / chat id)",
    );
    return NextResponse.json(
      { error: "Не вдалося надіслати заявку" },
      { status: 502 },
    );
  }

  return NextResponse.json({ ok: true });
}
