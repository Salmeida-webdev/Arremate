type QueryResult<T = Record<string, unknown>> = { results?: T[]; success?: boolean; meta?: unknown };
type PreparedQuery = {
  bind: (...values: unknown[]) => PreparedQuery;
  all: <T = Record<string, unknown>>() => Promise<QueryResult<T>>;
  first: <T = Record<string, unknown>>() => Promise<T | null>;
  run: () => Promise<QueryResult>;
  sql: string;
  params: unknown[];
};

const rpc = async <T>(body: unknown): Promise<T> => {
  const url = process.env.ARREMATE_DB_API_URL;
  const secret = process.env.ARREMATE_DB_API_SECRET;
  if (!url || !secret) throw new Error("A conexão com a base operacional não está configurada.");
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${secret}` },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const data = await response.json() as { result?: T; error?: string };
  if (!response.ok) throw new Error(data.error || "Falha ao consultar a base operacional.");
  return data.result as T;
};

const prepare = (sql: string): PreparedQuery => {
  let params: unknown[] = [];
  const statement: PreparedQuery = {
    sql,
    get params() { return params; },
    bind(...values: unknown[]) { params = values; return statement; },
    all: <T>() => rpc<QueryResult<T>>({ action: "query", sql, params, mode: "all" }),
    first: <T>() => rpc<T | null>({ action: "query", sql, params, mode: "first" }),
    run: () => rpc<QueryResult>({ action: "query", sql, params, mode: "run" }),
  };
  return statement;
};

export const demoDb = {
  prepare,
  async batch(statements: PreparedQuery[]) {
    let result: QueryResult[] = [];
    for (let offset = 0; offset < statements.length; offset += 50) {
      result = await rpc<QueryResult[]>({
        action: "batch",
        statements: statements.slice(offset, offset + 50).map(({ sql, params }) => ({ sql, params })),
      });
    }
    return result;
  },
};

const isoOffset = (hours: number) =>
  new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();

const unitsSeed = [
  ["centro-jp", "Centro João Pessoa", "João Pessoa", "PB", "Rua Duque de Caxias, 210", 16, 3, 2, "Seg–Sáb · 09h–18h"],
  ["recife-zs", "Boa Viagem", "Recife", "PE", "Av. Conselheiro Aguiar, 980", 12, 2, 3, "Seg–Sáb · 10h–19h"],
  ["campina-hub", "Hub Campina Grande", "Campina Grande", "PB", "Rua Maciel Pinheiro, 44", 10, 2, 4, "Seg–Sex · 08h–17h"],
];

const productsSeed: Array<[string, string, string, string, string, number]> = [
  ["p-tenis", "Tênis trail Vértice", "Esporte", "ESP-2048", "/images/tenis-corrida.webp", 38990],
  ["p-cafe", "Cafeteira espresso compacta", "Casa", "CAS-1032", "/images/cafeteira.webp", 72900],
  ["p-mochila", "Mochila urbana Nômade", "Acessórios", "ACE-8104", "/images/mochila.webp", 26990],
  ["p-fone", "Fone Pulse Studio", "Eletrônicos", "ELE-2207", "/images/fone.webp", 54900],
  ["p-serum", "Sérum botânico 30 ml", "Beleza", "BEL-7142", "/images/serum.webp", 11990],
  ["p-camera", "Câmera compacta M-4", "Eletrônicos", "ELE-5810", "/images/camera.webp", 189900],
  ["p-lamp", "Luminária Arco de mesa", "Casa", "CAS-4331", "/images/luminaria.webp", 34900],
  ["p-garrafa", "Garrafa térmica Loop", "Acessórios", "ACE-9320", "/images/garrafa.webp", 8990],
  ["p-watch", "Relógio inteligente Atlas", "Wearables", "ELC-3240", "/images/smartwatch.webp", 159900],
  ["p-speaker", "Caixa de som portátil Brisa", "Eletrônicos", "ELC-3302", "/images/speaker-portatil.webp", 29900],
  ["p-oculos", "Óculos solar âmbar Linha", "Acessórios", "ACE-2140", "/images/oculos-ambar.webp", 12990],
  ["p-protetor", "Protetor solar mineral FPS 50", "Beleza", "BEL-0850", "/images/protetor-solar.webp", 7490],
  ["p-canetas", "Kit canetas gel Prisma", "Papelaria", "PAP-1812", "/images/canetas-gel.webp", 1590],
  ["p-organizador", "Organizadores modulares Folha", "Casa", "CAS-2111", "/images/organizador.webp", 4490],
  ["p-bolsa", "Bolsa transversal Aurora", "Acessórios", "ACE-5120", "/images/bolsa-transversal.webp", 17900],
  ["p-carregador", "Carregador sem fio Duo", "Eletrônicos", "ELC-4102", "/images/carregador-wireless.webp", 8990],
  ["p-skincare", "Kit facial Botânica", "Beleza", "BEL-1210", "/images/kit-skincare.webp", 21900],
  ["p-casual", "Tênis casual de lona Brava", "Esporte", "ESP-4120", "/images/tenis-casual.webp", 159900],
  ["p-suporte", "Suporte articulado para notebook", "Eletrônicos", "ELC-1130", "/images/suporte-notebook.webp", 6990],
  ["p-airfryer", "Fritadeira compacta Sálvia", "Casa", "CAS-8850", "/images/fritadeira-compacta.webp", 219900],
];

const stockByUnit: Record<string, number[]> = {
  "centro-jp": [5, 1, 3, 2, 8, 0, 1, 1, 3, 2, 4, 5, 10, 3, 1, 3, 4, 2, 6, 1],
  "recife-zs": [1, 4, 2, 5, 3, 1, 0, 4, 2, 3, 2, 4, 8, 2, 3, 2, 3, 2, 4, 1],
  "campina-hub": [2, 1, 1, 2, 2, 2, 4, 6, 1, 4, 3, 5, 12, 4, 2, 5, 2, 3, 7, 2],
};

const customersSeed = [
  ["c-ana", "Ana Carvalho", "João Pessoa", "PB", "(83) 9 0000-1001"],
  ["c-rafael", "Rafael Lima", "Recife", "PE", "(81) 9 0000-1002"],
  ["c-marina", "Marina Souza", "João Pessoa", "PB", "(83) 9 0000-1003"],
  ["c-diego", "Diego Ferreira", "Campina Grande", "PB", "(83) 9 0000-1004"],
  ["c-clara", "Clara Nascimento", "Recife", "PE", "(81) 9 0000-1005"],
  ["c-lucas", "Lucas Mendes", "João Pessoa", "PB", "(83) 9 0000-1006"],
  ["c-bianca", "Bianca Rocha", "Campina Grande", "PB", "(83) 9 0000-1007"],
  ["c-gabriel", "Gabriel Alves", "Recife", "PE", "(81) 9 0000-1008"],
];

const orderSeeds = [
  { id: "ARM-4182", code: "ARM-4182", customer: "c-ana", status: "new", method: "store_pickup", priority: "high", total: 38990, hours: 2, address: "Retirada na unidade Centro João Pessoa", window: "Hoje · 15h–18h", unit: "centro-jp", product: "p-tenis", qty: 1, note: "Cliente solicitou retirada no mesmo dia." },
  { id: "ARM-4179", code: "ARM-4179", customer: "c-rafael", status: "picking", method: "local_delivery", priority: "high", total: 72900, hours: -1, address: "Av. Domingos Ferreira, 1450 · Boa Viagem", window: "Hoje · 13h–16h", unit: "recife-zs", product: "p-cafe", qty: 1, note: "Prazo de separação ultrapassado." },
  { id: "ARM-4176", code: "ARM-4176", customer: "c-marina", status: "ready_pickup", method: "store_pickup", priority: "normal", total: 26990, hours: 4, address: "Retirada na unidade Centro João Pessoa", window: "Hoje · 14h–18h", unit: "centro-jp", product: "p-mochila", qty: 1, note: "Código de retirada disponível ao cliente." },
  { id: "ARM-4172", code: "ARM-4172", customer: "c-diego", status: "in_transit", method: "ship_from_unit", priority: "normal", total: 54900, hours: 20, address: "Rua João Suassuna, 318 · Centro", window: "Hoje · 16h–20h", unit: "campina-hub", product: "p-fone", qty: 1, note: "Expedição simulada; sem transportadora conectada." },
  { id: "ARM-4168", code: "ARM-4168", customer: "c-clara", status: "delivered", method: "local_delivery", priority: "normal", total: 11990, hours: -54, address: "Rua dos Navegantes, 880 · Boa Viagem", window: "Entregue ontem · 16h42", unit: "recife-zs", product: "p-serum", qty: 1, note: "Entrega confirmada no histórico." },
  { id: "ARM-4164", code: "ARM-4164", customer: "c-lucas", status: "returned", method: "ship_from_unit", priority: "normal", total: 189900, hours: -72, address: "Av. Epitácio Pessoa, 2200 · Miramar", window: "Devolução concluída", unit: "centro-jp", product: "p-camera", qty: 1, note: "Produto recebido e encaminhado para inspeção." },
  { id: "ARM-4160", code: "ARM-4160", customer: "c-bianca", status: "picking", method: "local_delivery", priority: "normal", total: 43890, hours: 6, address: "Rua Maciel Pinheiro, 310 · Centro", window: "Hoje · 17h–20h", unit: "centro-jp", products: [["p-lamp", 1], ["p-garrafa", 1]], note: "Pedido parcial: itens serão separados em duas unidades." },
  { id: "ARM-4155", code: "ARM-4155", customer: "c-gabriel", status: "cancelled", method: "store_pickup", priority: "low", total: 38990, hours: -90, address: "Retirada na unidade Boa Viagem", window: "Cancelado", unit: "recife-zs", product: "p-tenis", qty: 1, note: "Cancelamento solicitado antes da separação." },
  { id: "ARM-4151", code: "ARM-4151", customer: "c-ana", status: "new", method: "ship_from_unit", priority: "normal", total: 34900, hours: 18, address: "Rua João Câncio, 540 · Manaíra", window: "A combinar", unit: null, product: "p-lamp", qty: 1, note: "Aguardando sugestão de unidade." },
  { id: "ARM-4148", code: "ARM-4148", customer: "c-rafael", status: "picking", method: "local_delivery", priority: "high", total: 8990, hours: -3, address: "Rua Padre Carapuceiro, 760 · Boa Viagem", window: "Hoje · 18h–21h", unit: "recife-zs", product: "p-garrafa", qty: 2, note: "Divergência: 1 unidade não localizada na prateleira." },
];

export async function ensureDemoData() {
  const marker = await demoDb.prepare("SELECT value FROM app_meta WHERE key='demo_seeded'").first<{ value: string }>();
  if (marker?.value === "1") {
    await ensureCatalogExtensions();
    return;
  }

  const now = isoOffset(0);
  const statements = [];
  for (const [id, name, city, state, address, capacity, active, prep, hours] of unitsSeed) {
    statements.push(demoDb.prepare("INSERT OR IGNORE INTO units (id,name,city,state,address,capacity,active_orders,preparation_hours,opening_hours,active) VALUES (?,?,?,?,?,?,?,?,?,1)").bind(id,name,city,state,address,capacity,active,prep,hours));
  }
  for (const [id, name, category, sku, image, price] of productsSeed) {
    statements.push(demoDb.prepare("INSERT OR IGNORE INTO products (id,name,category,sku,image,price_cents) VALUES (?,?,?,?,?,?)").bind(id,name,category,sku,image,price));
  }
  for (const [id, name, city, state, phone] of customersSeed) {
    statements.push(demoDb.prepare("INSERT OR IGNORE INTO customers (id,name,city,state,phone) VALUES (?,?,?,?,?)").bind(id,name,city,state,phone));
  }
  for (const [unitId, stocks] of Object.entries(stockByUnit)) {
    stocks.forEach((available, index) => {
      statements.push(demoDb.prepare("INSERT OR IGNORE INTO inventory (id,unit_id,product_id,available,reserved) VALUES (?,?,?,?,0)").bind(`inv-${unitId}-${index + 1}`,unitId,productsSeed[index][0],available));
    });
  }
  const itemRows: Array<{ id: string; orderId: string; productId: string; quantity: number; unitId: string | null; status: string; picked: number; discrepancy: string }> = [];
  for (const order of orderSeeds) {
    const createdAt = isoOffset(order.hours - 5);
    const prepStarted = ["picking", "ready_pickup", "in_transit", "delivered", "returned"].includes(order.status) ? isoOffset(order.hours - 3) : null;
    const prepared = ["ready_pickup", "in_transit", "delivered", "returned"].includes(order.status) ? isoOffset(order.hours - 1.4) : null;
    statements.push(demoDb.prepare("INSERT OR IGNORE INTO orders (id,public_code,customer_id,status,method,priority,total_cents,promised_at,delivery_address,delivery_window,source,assigned_unit_id,note,preparation_started_at,prepared_at,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(order.id,order.code,order.customer,order.status,order.method,order.priority,order.total,isoOffset(order.hours),order.address,order.window,"Loja online",order.unit,order.note,prepStarted,prepared,createdAt,now));
    const lines = (order.products ?? [[order.product!, order.qty!]]) as Array<[string, number]>;
    lines.forEach(([productId, quantity], index) => itemRows.push({
      id: `${order.id}-I${index + 1}`,
      orderId: order.id,
      productId,
      quantity,
      unitId: order.id === "ARM-4160" ? (index === 0 ? "centro-jp" : "campina-hub") : order.unit,
      status: order.status === "picking" ? "pending" : order.status,
      picked: order.id === "ARM-4148" && index === 0 ? 1 : 0,
      discrepancy: order.id === "ARM-4148" ? "1 unidade não localizada" : "",
    }));
  }
  const fulfillmentByOrder = new Map<string, string[]>();
  for (const order of orderSeeds) {
    if (!order.unit) continue;
    const unitsForOrder = order.id === "ARM-4160" ? ["centro-jp", "campina-hub"] : [order.unit];
    for (const [index, unitId] of unitsForOrder.entries()) {
      const id = `${order.id}-F${index + 1}`;
      const status = order.status === "ready_pickup" || order.status === "in_transit" || order.status === "delivered" || order.status === "returned" || order.status === "cancelled" ? order.status : order.status === "picking" ? "picking" : "new";
      statements.push(demoDb.prepare("INSERT OR IGNORE INTO fulfillments (id,order_id,unit_id,method,status,pickup_code,tracking_code,window_text,delivered_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)").bind(id,order.id,unitId,order.method,status,order.id === "ARM-4176" ? "482915" : String(270000 + index + Number(order.id.slice(-2))),`SIM-${order.id.slice(-4)}-${unitId.slice(0,2).toUpperCase()}`,order.window,order.status === "delivered" ? "Equipe demonstração" : null,now,now));
      const group = fulfillmentByOrder.get(order.id) ?? [];
      group.push(id);
      fulfillmentByOrder.set(order.id, group);
    }
  }
  for (const item of itemRows) {
    const fulfillmentIds = fulfillmentByOrder.get(item.orderId) ?? [];
    const matchingFulfillment = item.orderId === "ARM-4160" ? (item.unitId === "centro-jp" ? fulfillmentIds[0] : fulfillmentIds[1]) : fulfillmentIds[0];
    statements.push(demoDb.prepare("INSERT OR IGNORE INTO order_items (id,order_id,product_id,fulfillment_id,quantity,picked_quantity,status,discrepancy) VALUES (?,?,?,?,?,?,?,?)").bind(item.id,item.orderId,item.productId,matchingFulfillment ?? null,item.quantity,item.picked,item.status,item.discrepancy));
  }
  const returnRows: Array<[string, string, string, string, string, string, string, string, string]> = [
    ["DEV-204", "ARM-4164", "c-lucas", "Desistência da compra", "completed", "Lacrado", "centro-jp", "Recebido e liberado após inspeção.", isoOffset(-26)],
    ["DEV-203", "ARM-4168", "c-clara", "Produto com avaria", "requested", "Não recebido", "recife-zs", "Cliente enviou foto; coleta ainda não confirmada.", isoOffset(-4)],
  ];
  for (const [id, orderId, customerId, reason, status, condition, unitId, notes, created] of returnRows) {
    statements.push(demoDb.prepare("INSERT OR IGNORE INTO returns (id,order_id,customer_id,reason,status,condition,destination_unit_id,notes,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)").bind(id,orderId,customerId,reason,status,condition,unitId,notes,created,now));
  }
  const auditRows: Array<[string, string, string, string, string]> = [
    ["ARM-4176", "Status atualizado", "Em separação", "Pronto para retirada", isoOffset(-0.3)],
    ["ARM-4179", "Unidade confirmada", "Sugestão automática", "Boa Viagem", isoOffset(-0.7)],
    ["ARM-4148", "Divergência registrada", "2 unidades solicitadas", "1 localizada · 1 pendente", isoOffset(-1.2)],
    ["ARM-4160", "Pedido dividido", "1 unidade", "Centro JP + Hub Campina", isoOffset(-2.4)],
    ["ARM-4172", "Expedição simulada", "Separação concluída", "Enviado · SIM-4172-CA", isoOffset(-5)],
    ["ARM-4164", "Devolução concluída", "Recebida", "Inspecionada e encerrada", isoOffset(-18)],
  ];
  for (const [orderId, action, before, after, createdAt] of auditRows) {
    statements.push(demoDb.prepare("INSERT OR IGNORE INTO audit_logs (id,order_id,actor,action,before_value,after_value,created_at) VALUES (?,?,?,?,?,?,?)").bind(`log-${crypto.randomUUID()}`,orderId,"Equipe demonstração",action,before,after,createdAt));
  }
  await demoDb.batch(statements);
  await demoDb.prepare("INSERT OR REPLACE INTO app_meta (key,value) VALUES ('demo_seeded','1')").run();
  await ensureCatalogExtensions();
}

async function ensureCatalogExtensions() {
  const [productRows, unitRows, inventoryRows] = await Promise.all([
    demoDb!.prepare("SELECT id,image FROM products").all<{ id: string; image: string }>(),
    demoDb!.prepare("SELECT id FROM units WHERE active=1").all<{ id: string }>(),
    demoDb!.prepare("SELECT unit_id,product_id FROM inventory").all<{ unit_id: string; product_id: string }>(),
  ]);
  const knownProducts = new Map((productRows.results ?? []).map((row) => [row.id,row.image]));
  const knownStock = new Set((inventoryRows.results ?? []).map((row) => `${row.unit_id}:${row.product_id}`));
  const statements: PreparedQuery[] = [];
  productsSeed.forEach(([productId, name, category, sku, image, price], index) => {
    if (!knownProducts.has(productId)) statements.push(demoDb!.prepare("INSERT OR IGNORE INTO products (id,name,category,sku,image,price_cents) VALUES (?,?,?,?,?,?)").bind(productId,name,category,sku,image,price));
    else if (knownProducts.get(productId) !== image) statements.push(demoDb!.prepare("UPDATE products SET image=? WHERE id=?").bind(image,productId));
    for (const unit of unitRows.results ?? []) {
      if (knownStock.has(`${unit.id}:${productId}`)) continue;
      const available = stockByUnit[unit.id]?.[index] ?? 1;
      statements.push(demoDb!.prepare("INSERT OR IGNORE INTO inventory (id,unit_id,product_id,available,reserved) VALUES (?,?,?,?,0)").bind(`inv-${unit.id}-${index + 1}`,unit.id,productId,available));
    }
  });
  if (statements.length) await demoDb!.batch(statements);
}

export async function loadOperations() {
  await ensureDemoData();
  const db = demoDb!;
  const [orderResult, lineResult, fulfillmentResult, unitResult, productResult, inventoryResult, returnResult, auditResult] = await Promise.all([
    db.prepare("SELECT o.*, c.name AS customer_name, c.city AS customer_city, c.state AS customer_state, c.phone AS customer_phone, u.name AS unit_name FROM orders o JOIN customers c ON c.id=o.customer_id LEFT JOIN units u ON u.id=o.assigned_unit_id ORDER BY o.created_at DESC").all<Record<string, unknown>>(),
    db.prepare("SELECT i.*, p.name AS product_name, p.category AS product_category, p.sku AS product_sku, p.image AS product_image, p.price_cents AS product_price FROM order_items i JOIN products p ON p.id=i.product_id").all<Record<string, unknown>>(),
    db.prepare("SELECT f.*, u.name AS unit_name, u.city AS unit_city FROM fulfillments f JOIN units u ON u.id=f.unit_id ORDER BY f.created_at").all<Record<string, unknown>>(),
    db.prepare("SELECT * FROM units ORDER BY city,name").all<Record<string, unknown>>(),
    db.prepare("SELECT * FROM products ORDER BY category,name").all<Record<string, unknown>>(),
    db.prepare("SELECT i.*, u.name AS unit_name, p.name AS product_name, p.image AS product_image, p.category AS product_category FROM inventory i JOIN units u ON u.id=i.unit_id JOIN products p ON p.id=i.product_id").all<Record<string, unknown>>(),
    db.prepare("SELECT r.*, o.public_code, c.name AS customer_name, u.name AS unit_name FROM returns r JOIN orders o ON o.id=r.order_id JOIN customers c ON c.id=r.customer_id JOIN units u ON u.id=r.destination_unit_id ORDER BY r.created_at DESC").all<Record<string, unknown>>(),
    db.prepare("SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 14").all<Record<string, unknown>>(),
  ]);
  const items = lineResult.results ?? [];
  const fulfillments = fulfillmentResult.results ?? [];
  const orders = (orderResult.results ?? []).map((order) => ({
    ...order,
    items: items.filter((item) => item.order_id === order.id),
    fulfillments: fulfillments.filter((part) => part.order_id === order.id),
    audit: (auditResult.results ?? []).filter((event) => event.order_id === order.id),
  }));
  return {
    orders,
    units: unitResult.results ?? [],
    products: productResult.results ?? [],
    inventory: inventoryResult.results ?? [],
    returns: returnResult.results ?? [],
    audit: auditResult.results ?? [],
    demo: true,
  };
}
