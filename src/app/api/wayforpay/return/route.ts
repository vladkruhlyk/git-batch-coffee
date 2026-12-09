import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { SITE_URL } from "@/lib/site";

/**
 * GET /api/wayforpay/return
 *
 * WayForPay redirects the customer's browser here after they're done
 * with the hosted form (success OR failure). We look up the payment
 * by `orderReference`, find the parent order, and redirect to the
 * customer-facing /order/[number]?token=... page.
 *
 * This endpoint doesn't trust anything from the URL beyond the
 * reference — the actual paid/declined state comes from the webhook,
 * which signs its payload. This handler just gets the customer back
 * to a meaningful page.
 */

export const runtime = "nodejs";

/** Shared handler — pull orderReference from query OR form body, look
 *  up the order, redirect the browser to /order/[number]. WayForPay
 *  sometimes uses POST (form-urlencoded) instead of GET for the
 *  return URL, so we accept both. */
/** WayForPay may POST the return as urlencoded, multipart or JSON. */
async function refFromBody(req: NextRequest): Promise<string | null> {
  const type = req.headers.get("content-type") ?? "";
  try {
    if (type.includes("application/json")) {
      const j = (await req.json()) as { orderReference?: unknown };
      return typeof j.orderReference === "string" ? j.orderReference : null;
    }
    if (type.includes("form")) {
      const v = (await req.formData()).get("orderReference");
      return typeof v === "string" ? v : null;
    }
    const text = await req.text();
    try {
      const j = JSON.parse(text) as { orderReference?: unknown };
      if (typeof j.orderReference === "string") return j.orderReference;
    } catch {
      /* not JSON */
    }
    return new URLSearchParams(text).get("orderReference");
  } catch {
    return null;
  }
}

/** Always 303: WayForPay often POSTs here, and the browser must follow
 *  with a plain GET. With the default 307 it re-POSTs the form to the
 *  target page, which Next answers with "Server action not found". */
function to(path: string): Response {
  return NextResponse.redirect(new URL(path, SITE_URL), { status: 303 });
}

async function handleReturn(req: NextRequest): Promise<Response> {
  const url = new URL(req.url);
  let ref = url.searchParams.get("orderReference");
  if (!ref && req.method === "POST") ref = await refFromBody(req);
  if (!ref) {
    console.error("wayforpay/return: no orderReference in request");
    return to("/account/orders");
  }

  const supabase = createSupabaseAdminClient();
  const { data: payment, error: payErr } = await supabase
    .from("payments")
    .select("order_id")
    .eq("provider_order_ref", ref)
    .maybeSingle();
  // Distinguish a DB error from a genuine not-found: on an error the
  // customer HAS paid (or is mid-flow), so bouncing them to the homepage
  // is the worst outcome. Log it and send them to their order list,
  // where a logged-in customer can still find the order.
  if (payErr) {
    console.error("wayforpay/return payment lookup failed:", payErr);
    return to("/account/orders");
  }
  if (!payment) {
    return to("/");
  }

  const { data: order, error: orderErr } = await supabase
    .from("orders")
    .select("number, view_token")
    .eq("id", payment.order_id)
    .maybeSingle();
  if (orderErr) {
    console.error("wayforpay/return order lookup failed:", orderErr);
    return to("/account/orders");
  }
  if (!order) {
    return to("/");
  }

  const target = new URL(`/order/${order.number}`, SITE_URL);
  target.searchParams.set("token", order.view_token);
  // Force GET on the redirect — even when WayForPay POSTs us with form
  // data, the customer's browser should follow with a plain navigation.
  return NextResponse.redirect(target, { status: 303 });
}

export async function GET(req: NextRequest) {
  return handleReturn(req);
}

export async function POST(req: NextRequest) {
  return handleReturn(req);
}
