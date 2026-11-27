import {
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

export const units = sqliteTable("units", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  city: text("city").notNull(),
  state: text("state").notNull(),
  address: text("address").notNull(),
  capacity: integer("capacity").notNull(),
  activeOrders: integer("active_orders").notNull().default(0),
  preparationHours: integer("preparation_hours").notNull().default(2),
  openingHours: text("opening_hours").notNull(),
  active: integer("active").notNull().default(1),
});

export const appMeta = sqliteTable("app_meta", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

export const products = sqliteTable("products", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  category: text("category").notNull(),
  sku: text("sku").notNull(),
  image: text("image").notNull(),
  priceCents: integer("price_cents").notNull(),
});

export const customers = sqliteTable("customers", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  city: text("city").notNull(),
  state: text("state").notNull(),
  phone: text("phone").notNull(),
});

export const inventory = sqliteTable(
  "inventory",
  {
    id: text("id").primaryKey(),
    unitId: text("unit_id").notNull(),
    productId: text("product_id").notNull(),
    available: integer("available").notNull(),
    reserved: integer("reserved").notNull().default(0),
  },
  (table) => ({
    unitProduct: uniqueIndex("inventory_unit_product_unique").on(
      table.unitId,
      table.productId,
    ),
  }),
);

export const orders = sqliteTable(
  "orders",
  {
    id: text("id").primaryKey(),
    publicCode: text("public_code").notNull(),
    customerId: text("customer_id").notNull(),
    status: text("status").notNull(),
    method: text("method").notNull(),
    priority: text("priority").notNull().default("normal"),
    totalCents: integer("total_cents").notNull(),
    promisedAt: text("promised_at").notNull(),
    deliveryAddress: text("delivery_address").notNull(),
    deliveryWindow: text("delivery_window").notNull(),
    source: text("source").notNull().default("Loja online"),
    assignedUnitId: text("assigned_unit_id"),
    note: text("note").notNull().default(""),
    preparationStartedAt: text("preparation_started_at"),
    preparedAt: text("prepared_at"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => ({
    publicCode: uniqueIndex("orders_public_code_unique").on(table.publicCode),
    statusCreated: index("orders_status_created_idx").on(
      table.status,
      table.createdAt,
    ),
  }),
);

export const fulfillments = sqliteTable("fulfillments", {
  id: text("id").primaryKey(),
  orderId: text("order_id").notNull(),
  unitId: text("unit_id").notNull(),
  method: text("method").notNull(),
  status: text("status").notNull(),
  pickupCode: text("pickup_code").notNull(),
  trackingCode: text("tracking_code").notNull(),
  windowText: text("window_text").notNull(),
  deliveredBy: text("delivered_by"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const orderItems = sqliteTable("order_items", {
  id: text("id").primaryKey(),
  orderId: text("order_id").notNull(),
  productId: text("product_id").notNull(),
  fulfillmentId: text("fulfillment_id"),
  quantity: integer("quantity").notNull(),
  pickedQuantity: integer("picked_quantity").notNull().default(0),
  status: text("status").notNull().default("pending"),
  discrepancy: text("discrepancy").notNull().default(""),
});

export const returns = sqliteTable("returns", {
  id: text("id").primaryKey(),
  orderId: text("order_id").notNull(),
  customerId: text("customer_id").notNull(),
  reason: text("reason").notNull(),
  status: text("status").notNull(),
  condition: text("condition").notNull(),
  destinationUnitId: text("destination_unit_id").notNull(),
  notes: text("notes").notNull().default(""),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const auditLogs = sqliteTable(
  "audit_logs",
  {
    id: text("id").primaryKey(),
    orderId: text("order_id"),
    actor: text("actor").notNull(),
    action: text("action").notNull(),
    beforeValue: text("before_value").notNull().default(""),
    afterValue: text("after_value").notNull().default(""),
    createdAt: text("created_at").notNull(),
  },
  (table) => ({
    orderTime: index("audit_order_time_idx").on(table.orderId, table.createdAt),
  }),
);
