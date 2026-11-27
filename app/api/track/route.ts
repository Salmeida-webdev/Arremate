import { NextResponse } from "next/server";
import { ensureDemoData, demoDb } from "../../lib/demo-data";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { code?: string };
    const code = String(body.code ?? "").trim().toUpperCase();
    if (!/^ARM-\d{4}$/.test(code)) {
      return NextResponse.json({ error: "Use um código demonstrativo como ARM-4182." }, { status: 400 });
    }
    await ensureDemoData();
    const order = await demoDb!.prepare(
      "SELECT o.id,o.public_code,o.status,o.method,o.promised_at,o.delivery_window,o.delivery_address,c.name AS customer_name FROM orders o JOIN customers c ON c.id=o.customer_id WHERE o.public_code=?",
    ).bind(code).first<Record<string, unknown>>();
    if (!order) return NextResponse.json({ error: "Código não encontrado na demonstração." }, { status: 404 });
    const [itemResult, fulfillmentResult, auditResult] = await Promise.all([
      demoDb!.prepare("SELECT p.name,p.category,p.image,i.quantity FROM order_items i JOIN products p ON p.id=i.product_id WHERE i.order_id=?").bind(order.id).all<Record<string, unknown>>(),
      demoDb!.prepare("SELECT f.status,f.method,f.pickup_code,f.tracking_code,f.window_text,u.name AS unit_name FROM fulfillments f JOIN units u ON u.id=f.unit_id WHERE f.order_id=?").bind(order.id).all<Record<string, unknown>>(),
      demoDb!.prepare("SELECT action,after_value,created_at FROM audit_logs WHERE order_id=? ORDER BY created_at DESC LIMIT 8").bind(order.id).all<Record<string, unknown>>(),
    ]);
    return NextResponse.json({
      order: {
        code: order.public_code,
        status: order.status,
        method: order.method,
        promisedAt: order.promised_at,
        deliveryWindow: order.delivery_window,
        destination: order.delivery_address,
        customerFirstName: String(order.customer_name).split(" ")[0],
        items: itemResult.results ?? [],
        fulfillments: fulfillmentResult.results ?? [],
        events: auditResult.results ?? [],
        demo: true,
      },
    }, { headers: { "Cache-Control": "no-store, max-age=0" } });
  } catch (error) {
    console.error("tracking-lookup-failed", error);
    return NextResponse.json({ error: "Falha ao consultar o rastreio demonstrativo." }, { status: 500 });
  }
}
