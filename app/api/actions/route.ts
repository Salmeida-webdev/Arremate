import { NextResponse } from "next/server";
import { z } from "zod";
import { demoDb, ensureDemoData } from "../../lib/demo-data";

export const dynamic = "force-dynamic";

const unitMethod = z.enum(["store_pickup", "local_delivery", "ship_from_unit"]);
const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("suggest_unit"), order_id: z.string().min(1).max(32) }),
  z.object({ action: z.literal("assign_unit"), order_id: z.string().min(1).max(32), unit_id: z.string().min(1).max(32) }),
  z.object({ action: z.literal("advance"), order_id: z.string().min(1).max(32) }),
  z.object({ action: z.literal("advance_part"), order_id: z.string().min(1).max(32), fulfillment_id: z.string().min(1).max(50) }),
  z.object({ action: z.literal("cancel_order"), order_id: z.string().min(1).max(32), reason: z.string().min(4).max(160) }),
  z.object({ action: z.literal("pickup_confirm"), order_id: z.string().min(1).max(32), code: z.string().regex(/^\d{6}$/), receiver: z.string().min(2).max(80) }),
  z.object({ action: z.literal("split_order"), order_id: z.string().min(1).max(32), allocations: z.array(z.object({ item_id: z.string().min(1).max(50), unit_id: z.string().min(1).max(32) })).min(1).max(20) }),
  z.object({ action: z.literal("report_divergence"), order_id: z.string().min(1).max(32), item_id: z.string().min(1).max(50), picked_quantity: z.number().int().min(0).max(99), description: z.string().min(4).max(240) }),
  z.object({ action: z.literal("register_return"), order_id: z.string().min(1).max(32), reason: z.string().min(4).max(120), condition: z.string().min(3).max(80), unit_id: z.string().min(1).max(32), notes: z.string().max(240).default("") }),
  z.object({ action: z.literal("update_return"), return_id: z.string().min(1).max(40), next_status: z.enum(["received", "inspection", "completed", "rejected"]), notes: z.string().max(240).default("") }),
  z.object({ action: z.literal("create_order"), method: unitMethod, product_id: z.string().min(1).max(32), quantity: z.number().int().min(1).max(5), customer_city: z.string().min(2).max(60), customer_state: z.string().length(2) }),
  z.object({ action: z.literal("checkout_order"), method: unitMethod, customer_name: z.string().min(2).max(80), customer_city: z.string().min(2).max(60), customer_state: z.string().length(2), delivery_address: z.string().min(5).max(180), lines: z.array(z.object({ product_id: z.string().min(1).max(32), quantity: z.number().int().min(1).max(5) })).min(1).max(12) }),
]);

const now = () => new Date().toISOString();
const id = (prefix: string) => `${prefix}-${crypto.randomUUID()}`;
const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store, max-age=0" } });

async function audit(orderId: string, action: string, beforeValue = "", afterValue = "") {
  await demoDb!.prepare(
    "INSERT INTO audit_logs (id,order_id,actor,action,before_value,after_value,created_at) VALUES (?,?,?,?,?,?,?)",
  ).bind(id("LOG"), orderId, "Operador demonstração", action, beforeValue, afterValue, now()).run();
}

async function suggestUnit(orderId: string) {
  const order = await demoDb!.prepare("SELECT o.id,o.method,c.city,c.state FROM orders o JOIN customers c ON c.id=o.customer_id WHERE o.id=?").bind(orderId).first<{ id: string; method: string; city: string; state: string }>();
  if (!order) return { error: "Pedido não encontrado." };
  const [linesResult, unitsResult, inventoryResult] = await Promise.all([
    demoDb!.prepare("SELECT i.id AS item_id,i.product_id,i.quantity,p.name AS product_name FROM order_items i JOIN products p ON p.id=i.product_id WHERE i.order_id=?").bind(orderId).all<{ item_id: string; product_id: string; quantity: number; product_name: string }>(),
    demoDb!.prepare("SELECT * FROM units WHERE active=1").all<{ id: string; name: string; city: string; state: string; capacity: number; active_orders: number; preparation_hours: number }>(),
    demoDb!.prepare("SELECT unit_id,product_id,available,reserved FROM inventory").all<{ unit_id: string; product_id: string; available: number; reserved: number }>(),
  ]);
  const lines = linesResult.results ?? [];
  const units = unitsResult.results ?? [];
  const stocks = inventoryResult.results ?? [];
  const options = units.map((unit) => {
    const coverage = lines.reduce((sum, line) => {
      const stock = stocks.find((item) => item.unit_id === unit.id && item.product_id === line.product_id);
      return sum + Math.min(line.quantity, Math.max(0, (stock?.available ?? 0) - (stock?.reserved ?? 0)));
    }, 0);
    const needed = lines.reduce((sum, line) => sum + line.quantity, 0);
    const coversAll = coverage === needed;
    const sameCity = unit.city.toLowerCase() === order.city.toLowerCase();
    const sameState = unit.state.toLowerCase() === order.state.toLowerCase();
    const capacityLeft = unit.capacity - unit.active_orders;
    const score = (coversAll ? 100 : 0) + (coverage / Math.max(1, needed)) * 30 + (sameCity ? 24 : sameState ? 12 : 0) + Math.max(0, capacityLeft) * 1.5 - unit.active_orders * 0.4 - unit.preparation_hours * 2;
    return { unit, coverage, needed, coversAll, sameCity, capacityLeft, score };
  }).sort((a, b) => b.score - a.score);
  const best = options[0];
  if (best?.coversAll && best.capacityLeft > 0) {
    return { kind: "single", unit: best.unit, score: Math.round(best.score), reason: `${best.unit.city} atende todos os itens e tem ${best.capacityLeft} vaga(s) de capacidade.` };
  }

  const remaining = new Map(lines.map((line) => [line.item_id, line.quantity]));
  const parts: Array<{ item_id: string; product_name: string; unit_id: string; unit_name: string; quantity: number }> = [];
  const splitUnits = [...options].sort((a, b) => b.score - a.score);
  for (const line of lines) {
    let unassigned = remaining.get(line.item_id) ?? 0;
    for (const candidate of splitUnits) {
      if (candidate.capacityLeft <= 0 || unassigned <= 0) continue;
      const stock = stocks.find((item) => item.unit_id === candidate.unit.id && item.product_id === line.product_id);
      const available = Math.max(0, (stock?.available ?? 0) - (stock?.reserved ?? 0));
      const quantity = available >= unassigned ? unassigned : 0;
      if (quantity > 0) {
        parts.push({ item_id: line.item_id, product_name: line.product_name, unit_id: candidate.unit.id, unit_name: candidate.unit.name, quantity });
        unassigned -= quantity;
      }
    }
    remaining.set(line.item_id, unassigned);
  }
  const complete = [...remaining.values()].every((quantity) => quantity === 0);
  return {
    kind: complete ? "split" : "manual",
    parts,
    unassigned: lines.filter((line) => (remaining.get(line.item_id) ?? 0) > 0).map((line) => ({ product_name: line.product_name, quantity: remaining.get(line.item_id) })),
    reason: complete ? "Nenhuma unidade atende tudo sozinha; a distribuição parcial mantém os itens disponíveis." : "Há itens sem estoque suficiente nas unidades ativas. Ajuste o pedido ou aguarde reposição.",
  };
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return json({ error: "Origem não permitida." }, 403);
  try {
    await ensureDemoData();
    const body = actionSchema.parse(await request.json());
    const db = demoDb!;

    if (body.action === "suggest_unit") {
      const suggestion = await suggestUnit(body.order_id);
      return "error" in suggestion ? json(suggestion, 404) : json({ suggestion });
    }

    if (body.action === "assign_unit") {
      const [order, unit] = await Promise.all([
        db.prepare("SELECT id,method,status,assigned_unit_id FROM orders WHERE id=?").bind(body.order_id).first<{ id: string; method: string; status: string; assigned_unit_id: string | null }>(),
        db.prepare("SELECT id,name FROM units WHERE id=? AND active=1").bind(body.unit_id).first<{ id: string; name: string }>(),
      ]);
      if (!order || !unit) return json({ error: "Pedido ou unidade não encontrado." }, 404);
      if (["delivered", "returned", "cancelled"].includes(order.status)) return json({ error: "Pedidos encerrados não podem ser redistribuídos." }, 409);
      const currentLoad = await db.prepare("SELECT capacity,active_orders FROM units WHERE id=?").bind(unit.id).first<{ capacity: number; active_orders: number }>();
      const existing = await db.prepare("SELECT id,unit_id FROM fulfillments WHERE order_id=? LIMIT 1").bind(order.id).first<{ id: string; unit_id: string }>();
      const previousUnitId = existing?.unit_id ?? order.assigned_unit_id;
      const capacityLeft = (currentLoad?.capacity ?? 0) - (currentLoad?.active_orders ?? 0) + (previousUnitId === unit.id ? 1 : 0);
      if (capacityLeft <= 0) return json({ error: "A unidade escolhida está sem capacidade disponível." }, 409);
      const lineResult = await db.prepare("SELECT product_id,quantity FROM order_items WHERE order_id=?").bind(order.id).all<{ product_id: string; quantity: number }>();
      for (const line of lineResult.results ?? []) {
        const stock = await db.prepare("SELECT available,reserved FROM inventory WHERE unit_id=? AND product_id=?").bind(unit.id,line.product_id).first<{ available: number; reserved: number }>();
        if (!stock || stock.available - stock.reserved < line.quantity) return json({ error: "A unidade escolhida não tem estoque para todos os itens." }, 409);
      }
      const fulfillmentId = existing?.id ?? id("FUL");
      const stamp = now();
      const statements = [
        db.prepare("UPDATE orders SET assigned_unit_id=?,updated_at=? WHERE id=?").bind(unit.id, stamp, order.id),
        existing
          ? db.prepare("UPDATE fulfillments SET unit_id=?,updated_at=? WHERE id=?").bind(unit.id, stamp, fulfillmentId)
          : db.prepare("INSERT INTO fulfillments (id,order_id,unit_id,method,status,pickup_code,tracking_code,window_text,delivered_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)").bind(fulfillmentId,order.id,unit.id,order.method,order.status,String(Math.floor(100000 + Math.random()*900000)),`SIM-${order.id.slice(-4)}-${unit.id.slice(0,2).toUpperCase()}`,"A definir",null,stamp,stamp),
        db.prepare("UPDATE order_items SET fulfillment_id=? WHERE order_id=? AND fulfillment_id IS NULL").bind(fulfillmentId, order.id),
        db.prepare("INSERT INTO audit_logs (id,order_id,actor,action,before_value,after_value,created_at) VALUES (?,?,?,?,?,?,?)").bind(id("LOG"),order.id,"Operador demonstração","Unidade atribuída","Aguardando decisão",unit.name,stamp),
      ];
      if (previousUnitId !== unit.id) {
        if (previousUnitId) statements.push(db.prepare("UPDATE units SET active_orders=MAX(0,active_orders-1) WHERE id=?").bind(previousUnitId));
        statements.push(db.prepare("UPDATE units SET active_orders=active_orders+1 WHERE id=?").bind(unit.id));
      }
      await db.batch(statements);
      return json({ ok: true, message: `${unit.name} atribuída ao pedido.` });
    }

    if (body.action === "advance") {
      const order = await db.prepare("SELECT status,method FROM orders WHERE id=?").bind(body.order_id).first<{ status: string; method: string }>();
      if (!order) return json({ error: "Pedido não encontrado." }, 404);
      if (["delivered", "returned", "cancelled"].includes(order.status)) return json({ error: "Este pedido já está encerrado." }, 409);
      if (["new", "picking"].includes(order.status)) {
        const assigned = await db.prepare("SELECT COUNT(*) AS count FROM fulfillments WHERE order_id=?").bind(body.order_id).first<{ count: number }>();
        if (!assigned?.count) return json({ error: "Defina uma unidade antes de avançar o pedido." }, 409);
      }
      const exception = await db.prepare("SELECT COUNT(*) AS count FROM order_items WHERE order_id=? AND status='exception'").bind(body.order_id).first<{ count: number }>();
      if (order.status === "picking" && (exception?.count ?? 0) > 0) return json({ error: "Resolva as divergências de separação antes de avançar." }, 409);
      const next = order.status === "new" ? "picking" : order.status === "picking" ? (order.method === "store_pickup" ? "ready_pickup" : "in_transit") : order.status === "in_transit" ? "delivered" : null;
      if (!next) return json({ error: "Use a confirmação de código para concluir uma retirada." }, 409);
      const stamp = now();
      const statements = [
        db.prepare("UPDATE orders SET status=?,preparation_started_at=CASE WHEN ?='picking' THEN ? ELSE preparation_started_at END,prepared_at=CASE WHEN ? IN ('ready_pickup','in_transit') THEN ? ELSE prepared_at END,updated_at=? WHERE id=?").bind(next,next,stamp,next,stamp,stamp,body.order_id),
        db.prepare("UPDATE fulfillments SET status=?,updated_at=? WHERE order_id=?").bind(next,stamp,body.order_id),
        db.prepare("UPDATE order_items SET status=CASE WHEN status='exception' THEN status ELSE ? END,picked_quantity=CASE WHEN ? IN ('ready_pickup','in_transit') THEN quantity ELSE picked_quantity END WHERE order_id=?").bind(next,next,body.order_id),
        db.prepare("INSERT INTO audit_logs (id,order_id,actor,action,before_value,after_value,created_at) VALUES (?,?,?,?,?,?,?)").bind(id("LOG"),body.order_id,"Operador demonstração","Status atualizado",order.status,next,stamp),
      ];
      if (next === "delivered") {
        const assignedUnits = await db.prepare("SELECT DISTINCT unit_id FROM fulfillments WHERE order_id=?").bind(body.order_id).all<{ unit_id: string }>();
        for (const part of assignedUnits.results ?? []) statements.push(db.prepare("UPDATE units SET active_orders=MAX(0,active_orders-1) WHERE id=?").bind(part.unit_id));
      }
      await db.batch(statements);
      return json({ ok: true, status: next });
    }

    if (body.action === "advance_part") {
      const [order, part] = await Promise.all([
        db.prepare("SELECT id,method,status FROM orders WHERE id=?").bind(body.order_id).first<{ id: string; method: string; status: string }>(),
        db.prepare("SELECT id,unit_id,status FROM fulfillments WHERE id=? AND order_id=?").bind(body.fulfillment_id,body.order_id).first<{ id: string; unit_id: string; status: string }>(),
      ]);
      if (!order || !part) return json({ error: "Parte do pedido não encontrada." }, 404);
      if (["delivered", "returned", "cancelled"].includes(order.status)) return json({ error: "Este pedido já está encerrado." }, 409);
      const next = part.status === "new" ? "picking" : part.status === "picking" ? (order.method === "store_pickup" ? "ready_pickup" : "in_transit") : part.status === "in_transit" ? "delivered" : null;
      if (!next) return json({ error: "Esta parte não possui uma próxima etapa automática." }, 409);
      const exception = await db.prepare("SELECT COUNT(*) AS count FROM order_items WHERE fulfillment_id=? AND status='exception'").bind(part.id).first<{ count: number }>();
      if (part.status === "picking" && (exception?.count ?? 0) > 0) return json({ error: "Resolva as divergências desta parte antes de avançar." }, 409);
      const stamp = now();
      const itemStatus = next === "in_transit" || next === "ready_pickup" ? "picked" : next;
      const picked = next === "in_transit" || next === "ready_pickup";
      const statuses = await db.prepare("SELECT id,status FROM fulfillments WHERE order_id=?").bind(order.id).all<{ id: string; status: string }>();
      const projected = (statuses.results ?? []).map((row) => row.id === part.id ? next : row.status);
      const aggregate = projected.every((status) => status === "delivered") ? "delivered" : projected.some((status) => status === "new") ? "new" : projected.some((status) => status === "picking") ? "picking" : projected.every((status) => status === "ready_pickup") ? "ready_pickup" : "in_transit";
      const statements = [
        db.prepare("UPDATE fulfillments SET status=?,updated_at=? WHERE id=?").bind(next,stamp,part.id),
        db.prepare("UPDATE order_items SET status=CASE WHEN status='exception' THEN status ELSE ? END,picked_quantity=CASE WHEN ? THEN quantity ELSE picked_quantity END WHERE fulfillment_id=?").bind(itemStatus,picked ? 1 : 0,part.id),
        db.prepare("UPDATE orders SET status=?,preparation_started_at=CASE WHEN ?='picking' AND preparation_started_at IS NULL THEN ? ELSE preparation_started_at END,prepared_at=CASE WHEN ? IN ('in_transit','ready_pickup') THEN ? ELSE prepared_at END,updated_at=? WHERE id=?").bind(aggregate,next,stamp,next,stamp,stamp,order.id),
        db.prepare("INSERT INTO audit_logs (id,order_id,actor,action,before_value,after_value,created_at) VALUES (?,?,?,?,?,?,?)").bind(id("LOG"),order.id,"Operador demonstração","Etapa da parte atualizada",part.status,next,stamp),
      ];
      if (next === "delivered") statements.push(db.prepare("UPDATE units SET active_orders=MAX(0,active_orders-1) WHERE id=?").bind(part.unit_id));
      await db.batch(statements);
      return json({ ok: true, part_status: next, order_status: aggregate });
    }

    if (body.action === "cancel_order") {
      const order = await db.prepare("SELECT status FROM orders WHERE id=?").bind(body.order_id).first<{ status: string }>();
      if (!order) return json({ error: "Pedido não encontrado." }, 404);
      if (["delivered", "returned", "cancelled", "in_transit"].includes(order.status)) return json({ error: "Este pedido não pode ser cancelado nesta etapa." }, 409);
      const stamp = now();
      const assignedUnits = await db.prepare("SELECT DISTINCT unit_id FROM fulfillments WHERE order_id=?").bind(body.order_id).all<{ unit_id: string }>();
      const statements = [
        db.prepare("UPDATE orders SET status='cancelled',updated_at=? WHERE id=?").bind(stamp,body.order_id),
        db.prepare("UPDATE fulfillments SET status='cancelled',updated_at=? WHERE order_id=?").bind(stamp,body.order_id),
        db.prepare("INSERT INTO audit_logs (id,order_id,actor,action,before_value,after_value,created_at) VALUES (?,?,?,?,?,?,?)").bind(id("LOG"),body.order_id,"Operador demonstração","Pedido cancelado",order.status,body.reason,stamp),
      ];
      for (const part of assignedUnits.results ?? []) statements.push(db.prepare("UPDATE units SET active_orders=MAX(0,active_orders-1) WHERE id=?").bind(part.unit_id));
      await db.batch(statements);
      return json({ ok: true, status: "cancelled" });
    }

    if (body.action === "pickup_confirm") {
      const order = await db.prepare("SELECT id,status,method FROM orders WHERE id=?").bind(body.order_id).first<{ id: string; status: string; method: string }>();
      if (!order) return json({ error: "Pedido não encontrado." }, 404);
      if (order.method !== "store_pickup") return json({ error: "Este pedido não é uma retirada em loja." }, 409);
      const part = await db.prepare("SELECT id,unit_id,status FROM fulfillments WHERE order_id=? AND pickup_code=? LIMIT 1").bind(body.order_id,body.code).first<{ id: string; unit_id: string; status: string }>();
      if (!part) return json({ error: "Código de retirada incorreto." }, 400);
      if (part.status !== "ready_pickup") return json({ error: "Esta parte ainda não está pronta para retirada." }, 409);
      const stamp = now();
      const statuses = await db.prepare("SELECT id,status FROM fulfillments WHERE order_id=?").bind(body.order_id).all<{ id: string; status: string }>();
      const projected = (statuses.results ?? []).map((row) => row.id === part.id ? "delivered" : row.status);
      const aggregate = projected.every((status) => status === "delivered") ? "delivered" : projected.some((status) => status === "new") ? "new" : projected.some((status) => status === "picking") ? "picking" : projected.every((status) => status === "ready_pickup") ? "ready_pickup" : "in_transit";
      const statements = [
        db.prepare("UPDATE orders SET status=?,updated_at=? WHERE id=?").bind(aggregate,stamp,body.order_id),
        db.prepare("UPDATE fulfillments SET status='delivered',delivered_by=?,updated_at=? WHERE id=?").bind(body.receiver,stamp,part.id),
        db.prepare("UPDATE order_items SET status='delivered',picked_quantity=quantity WHERE fulfillment_id=?").bind(part.id),
        db.prepare("INSERT INTO audit_logs (id,order_id,actor,action,before_value,after_value,created_at) VALUES (?,?,?,?,?,?,?)").bind(id("LOG"),body.order_id,"Operador demonstração","Retirada confirmada",`Código ${body.code}`,`Entregue por ${body.receiver}`,stamp),
      ];
      statements.push(db.prepare("UPDATE units SET active_orders=MAX(0,active_orders-1) WHERE id=?").bind(part.unit_id));
      await db.batch(statements);
      return json({ ok: true, status: "delivered" });
    }

    if (body.action === "split_order") {
      const order = await db.prepare("SELECT id,status,method FROM orders WHERE id=?").bind(body.order_id).first<{ id: string; status: string; method: string }>();
      if (!order || ["delivered", "returned", "cancelled"].includes(order.status)) return json({ error: "Pedido inexistente ou encerrado." }, 409);
      const itemResult = await db.prepare("SELECT id,quantity,product_id FROM order_items WHERE order_id=?").bind(order.id).all<{ id: string; quantity: number; product_id: string }>();
      const items = itemResult.results ?? [];
      const counts = new Map<string, number>();
      for (const allocation of body.allocations) counts.set(allocation.item_id, (counts.get(allocation.item_id) ?? 0) + 1);
      if (items.some((item) => counts.get(item.id) !== 1) || body.allocations.length !== items.length) return json({ error: "Atribua cada item a exatamente uma unidade." }, 400);
      const allocationsByUnit = new Map<string, typeof body.allocations>();
      for (const allocation of body.allocations) {
        if (!items.some((item) => item.id === allocation.item_id)) return json({ error: "Item inválido para este pedido." }, 400);
        const group = allocationsByUnit.get(allocation.unit_id) ?? [];
        group.push(allocation);
        allocationsByUnit.set(allocation.unit_id, group);
      }
      const existingUnitsResult = await db.prepare("SELECT DISTINCT unit_id FROM fulfillments WHERE order_id=?").bind(order.id).all<{ unit_id: string }>();
      const existingUnits = new Set((existingUnitsResult.results ?? []).map((part) => part.unit_id));
      for (const [unitId, allocations] of allocationsByUnit) {
        const unit = await db.prepare("SELECT id,capacity,active_orders FROM units WHERE id=? AND active=1").bind(unitId).first<{ id: string; capacity: number; active_orders: number }>();
        const capacityLeft = unit ? unit.capacity - unit.active_orders + (existingUnits.has(unitId) ? 1 : 0) : 0;
        if (!unit || capacityLeft <= 0) return json({ error: "Unidade sem capacidade disponível." }, 409);
        for (const allocation of allocations) {
          const item = items.find((line) => line.id === allocation.item_id)!;
          const stock = await db.prepare("SELECT available,reserved FROM inventory WHERE unit_id=? AND product_id=?").bind(unitId,item.product_id).first<{ available: number; reserved: number }>();
          if (!stock || stock.available - stock.reserved < item.quantity) return json({ error: "Estoque insuficiente em uma das unidades selecionadas." }, 409);
        }
      }
      const stamp = now();
      const statements = [];
      const fulfillmentByUnit = new Map<string, string>();
      statements.push(db.prepare("DELETE FROM fulfillments WHERE order_id=?").bind(order.id));
      for (const unitId of allocationsByUnit.keys()) {
        const fulfillmentId = id("FUL");
        fulfillmentByUnit.set(unitId, fulfillmentId);
        statements.push(db.prepare("INSERT INTO fulfillments (id,order_id,unit_id,method,status,pickup_code,tracking_code,window_text,delivered_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)").bind(fulfillmentId,order.id,unitId,order.method,"picking",String(Math.floor(100000 + Math.random()*900000)),`SIM-${order.id.slice(-4)}-${unitId.slice(0,2).toUpperCase()}`,"A definir",null,stamp,stamp));
      }
      for (const allocation of body.allocations) {
        statements.push(db.prepare("UPDATE order_items SET fulfillment_id=?,status='pending',picked_quantity=0 WHERE id=?").bind(fulfillmentByUnit.get(allocation.unit_id),allocation.item_id));
      }
      statements.push(db.prepare("UPDATE orders SET status='picking',assigned_unit_id=NULL,updated_at=? WHERE id=?").bind(stamp,order.id));
      statements.push(db.prepare("INSERT INTO audit_logs (id,order_id,actor,action,before_value,after_value,created_at) VALUES (?,?,?,?,?,?,?)").bind(id("LOG"),order.id,"Operador demonstração","Pedido dividido",`${items.length} item(ns) em uma unidade`,`${allocationsByUnit.size} unidades de atendimento`,stamp));
      for (const unitId of existingUnits) if (!allocationsByUnit.has(unitId)) statements.push(db.prepare("UPDATE units SET active_orders=MAX(0,active_orders-1) WHERE id=?").bind(unitId));
      for (const unitId of allocationsByUnit.keys()) if (!existingUnits.has(unitId)) statements.push(db.prepare("UPDATE units SET active_orders=active_orders+1 WHERE id=?").bind(unitId));
      await db.batch(statements);
      return json({ ok: true, unit_count: allocationsByUnit.size });
    }

    if (body.action === "report_divergence") {
      const item = await db.prepare("SELECT i.quantity,i.order_id FROM order_items i WHERE i.id=? AND i.order_id=?").bind(body.item_id,body.order_id).first<{ quantity: number; order_id: string }>();
      if (!item || body.picked_quantity > item.quantity) return json({ error: "Quantidade separada inválida." }, 400);
      const discrepancy = body.picked_quantity === item.quantity ? "" : body.description;
      await db.batch([
        db.prepare("UPDATE order_items SET picked_quantity=?,status=?,discrepancy=? WHERE id=?").bind(body.picked_quantity,body.picked_quantity === item.quantity ? "picked" : "exception",discrepancy,body.item_id),
        db.prepare("INSERT INTO audit_logs (id,order_id,actor,action,before_value,after_value,created_at) VALUES (?,?,?,?,?,?,?)").bind(id("LOG"),body.order_id,"Operador demonstração","Divergência de separação registrada",`${item.quantity} solicitado(s)`,`${body.picked_quantity} separado(s) · ${discrepancy || "completo"}`,now()),
      ]);
      return json({ ok: true });
    }

    if (body.action === "register_return") {
      const order = await db.prepare("SELECT id,customer_id,status FROM orders WHERE id=?").bind(body.order_id).first<{ id: string; customer_id: string; status: string }>();
      if (!order || !["delivered", "returned"].includes(order.status)) return json({ error: "Só é possível abrir uma devolução para pedido entregue." }, 409);
      const returnId = `DEV-${String(Date.now()).slice(-5)}`;
      const stamp = now();
      await db.batch([
        db.prepare("INSERT INTO returns (id,order_id,customer_id,reason,status,condition,destination_unit_id,notes,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)").bind(returnId,order.id,order.customer_id,body.reason,"requested",body.condition,body.unit_id,body.notes,stamp,stamp),
        db.prepare("INSERT INTO audit_logs (id,order_id,actor,action,before_value,after_value,created_at) VALUES (?,?,?,?,?,?,?)").bind(id("LOG"),order.id,"Operador demonstração","Devolução registrada","Sem solicitação",`${returnId} · ${body.reason}`,stamp),
      ]);
      return json({ ok: true, return_id: returnId });
    }

    if (body.action === "update_return") {
      const record = await db.prepare("SELECT order_id,status FROM returns WHERE id=?").bind(body.return_id).first<{ order_id: string; status: string }>();
      if (!record) return json({ error: "Devolução não encontrada." }, 404);
      const allowed: Record<string, string[]> = { requested: ["received", "rejected"], received: ["inspection", "rejected"], inspection: ["completed", "rejected"] };
      if (!allowed[record.status]?.includes(body.next_status)) return json({ error: "Transição de devolução inválida." }, 409);
      const stamp = now();
      const statements = [
        db.prepare("UPDATE returns SET status=?,notes=CASE WHEN ?='' THEN notes ELSE ? END,updated_at=? WHERE id=?").bind(body.next_status,body.notes,body.notes,stamp,body.return_id),
        db.prepare("INSERT INTO audit_logs (id,order_id,actor,action,before_value,after_value,created_at) VALUES (?,?,?,?,?,?,?)").bind(id("LOG"),record.order_id,"Operador demonstração","Etapa de devolução atualizada",record.status,body.next_status,stamp),
      ];
      if (body.next_status === "completed") statements.push(db.prepare("UPDATE orders SET status='returned',updated_at=? WHERE id=?").bind(stamp,record.order_id));
      await db.batch(statements);
      return json({ ok: true, status: body.next_status });
    }

    if (body.action === "create_order") {
      const product = await db.prepare("SELECT id,name,price_cents FROM products WHERE id=?").bind(body.product_id).first<{ id: string; name: string; price_cents: number }>();
      if (!product) return json({ error: "Produto demonstrativo não encontrado." }, 404);
      const stamp = now();
      const code = `ARM-${String(Math.floor(1000 + Math.random()*9000))}`;
      const customerId = id("CST");
      const orderId = code;
      const methodLabel = body.method === "store_pickup" ? "Retirada" : body.method === "local_delivery" ? "Entrega local" : "Envio por unidade";
      await db.batch([
        db.prepare("INSERT INTO customers (id,name,city,state,phone) VALUES (?,?,?,?,?)").bind(customerId,"Cliente de demonstração",body.customer_city,body.customer_state,"(00) 0000-0000"),
        db.prepare("INSERT INTO orders (id,public_code,customer_id,status,method,priority,total_cents,promised_at,delivery_address,delivery_window,source,assigned_unit_id,note,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(orderId,code,customerId,"new",body.method,"normal",product.price_cents*body.quantity,new Date(Date.now()+18*3600000).toISOString(),`${body.customer_city} · ${body.customer_state}`,"Prazo demonstrativo · 18h","Pedido demonstrativo",null,"Criado no painel para percorrer o fluxo de operação.",stamp,stamp),
        db.prepare("INSERT INTO order_items (id,order_id,product_id,fulfillment_id,quantity,picked_quantity,status,discrepancy) VALUES (?,?,?,NULL,?,0,'pending','')").bind(`${orderId}-I1`,orderId,product.id,body.quantity),
        db.prepare("INSERT INTO audit_logs (id,order_id,actor,action,before_value,after_value,created_at) VALUES (?,?,?,?,?,?,?)").bind(id("LOG"),orderId,"Operador demonstração","Pedido recebido","Checkout demonstrativo",`${methodLabel} · ${body.quantity} × ${product.name}`,stamp),
      ]);
      return json({ ok: true, order_id: orderId, public_code: code });
    }

    if (body.action === "checkout_order") {
      const uniqueProducts = new Set(body.lines.map((line) => line.product_id));
      if (uniqueProducts.size !== body.lines.length) return json({ error: "Cada produto deve aparecer uma vez no carrinho." }, 400);
      const products = await db.prepare("SELECT id,name,price_cents FROM products").all<{ id: string; name: string; price_cents: number }>();
      const catalog = new Map((products.results ?? []).map((product) => [product.id, product]));
      let total = 0;
      const normalizedLines = [];
      for (const line of body.lines) {
        const product = catalog.get(line.product_id);
        if (!product) return json({ error: "Um dos produtos não está mais disponível." }, 404);
        const stock = await db.prepare("SELECT COALESCE(SUM(MAX(available-reserved,0)),0) AS quantity FROM inventory WHERE product_id=?").bind(product.id).first<{ quantity: number }>();
        if ((stock?.quantity ?? 0) < line.quantity) return json({ error: `${product.name} não possui estoque demonstrativo suficiente na rede.` }, 409);
        total += product.price_cents * line.quantity;
        normalizedLines.push({ product, quantity: line.quantity });
      }
      const stamp = now();
      const code = `ARM-${String(Math.floor(1000 + Math.random()*9000))}`;
      const customerId = id("CST");
      await db.batch([
        db.prepare("INSERT INTO customers (id,name,city,state,phone) VALUES (?,?,?,?,?)").bind(customerId,body.customer_name,body.customer_city,body.customer_state,"(00) 0000-0000"),
        db.prepare("INSERT INTO orders (id,public_code,customer_id,status,method,priority,total_cents,promised_at,delivery_address,delivery_window,source,assigned_unit_id,note,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(code,code,customerId,"new",body.method,"normal",total,new Date(Date.now()+18*3600000).toISOString(),body.delivery_address,body.method === "store_pickup" ? "Aguardando unidade · prazo demonstrativo" : "Prazo demonstrativo · até 18h","Loja demonstrativa",null,"Pagamento aprovado apenas na simulação; nenhuma cobrança foi realizada.",stamp,stamp),
        ...normalizedLines.map(({ product, quantity }, index) => db.prepare("INSERT INTO order_items (id,order_id,product_id,fulfillment_id,quantity,picked_quantity,status,discrepancy) VALUES (?,?,?,NULL,?,0,'pending','')").bind(`${code}-I${index + 1}`,code,product.id,quantity)),
        db.prepare("INSERT INTO audit_logs (id,order_id,actor,action,before_value,after_value,created_at) VALUES (?,?,?,?,?,?,?)").bind(id("LOG"),code,"Checkout demonstrativo","Pedido recebido","Carrinho em preparação",`${normalizedLines.length} produto(s) · ${body.method} · pagamento fictício`,stamp),
      ]);
      return json({ ok: true, order_id: code, public_code: code, total_cents: total });
    }

    return json({ error: "Ação não suportada." }, 400);
  } catch (error) {
    if (error instanceof z.ZodError) return json({ error: "Revise os dados informados.", details: error.flatten().fieldErrors }, 400);
    console.error("operation-action-failed", error);
    return json({ error: "Não foi possível concluir a ação demonstrativa." }, 500);
  }
}
