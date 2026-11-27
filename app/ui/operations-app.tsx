"use client";

import {
  Activity,
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  Bell,
  Boxes,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  ClipboardList,
  Clock3,
  LayoutDashboard,
  MapPin,
  Menu,
  Package,
  PackageCheck,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  Truck,
  UserRound,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

type AnyRow = Record<string, any>;
type Operations = {
  orders: AnyRow[];
  units: AnyRow[];
  products: AnyRow[];
  inventory: AnyRow[];
  returns: AnyRow[];
  audit: AnyRow[];
  demo: boolean;
};

const statusMeta: Record<string, { label: string; color: string; icon: typeof Package }> = {
  new: { label: "Novo", color: "slate", icon: ShoppingBag },
  picking: { label: "Em separação", color: "blue", icon: Boxes },
  ready_pickup: { label: "Pronto para retirada", color: "gold", icon: PackageCheck },
  in_transit: { label: "Enviado", color: "violet", icon: Truck },
  delivered: { label: "Entregue", color: "green", icon: CheckCircle2 },
  returned: { label: "Devolvido", color: "rose", icon: RotateCcw },
  cancelled: { label: "Cancelado", color: "muted", icon: X },
};

const methodLabels: Record<string, string> = {
  store_pickup: "Retirada em loja",
  local_delivery: "Entrega local",
  ship_from_unit: "Envio por unidade",
};

const returnStatusLabels: Record<string, string> = {
  requested: "Solicitada",
  received: "Recebida",
  inspection: "Em inspeção",
  completed: "Concluída",
  rejected: "Recusada",
};

const statusFilterItems = [
  ["all", "Todos os pedidos"],
  ["new", "Novos"],
  ["picking", "Em separação"],
  ["ready_pickup", "Prontos para retirada"],
  ["in_transit", "Enviados"],
  ["delivered", "Entregues"],
  ["returned", "Devolvidos"],
  ["cancelled", "Cancelados"],
];

const navigation = [
  { id: "overview", label: "Visão geral", icon: LayoutDashboard },
  { id: "storefront", label: "Loja online", icon: ShoppingBag },
  { id: "orders", label: "Pedidos", icon: ClipboardList, badge: true },
  { id: "units", label: "Unidades e estoque", icon: Store },
  { id: "returns", label: "Trocas e devoluções", icon: RotateCcw },
  { id: "tracking", label: "Rastreio do cliente", icon: MapPin },
  { id: "guide", label: "Roteiro operacional", icon: CircleHelp },
];

const formatMoney = (cents: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format((cents || 0) / 100);

const formatDate = (value: string, withTime = true) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("pt-BR", withTime ? { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" } : { day: "2-digit", month: "short" }).format(date);
};

const formatElapsed = (minutes: number) => {
  const safe = Math.max(0, Math.round(minutes));
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  return hours ? `${hours}h ${String(mins).padStart(2, "0")}m` : `${mins} min`;
};

function isLate(order: AnyRow) {
  return !["delivered", "returned", "cancelled"].includes(order.status) && new Date(order.promised_at).getTime() < Date.now();
}

function StatusPill({ status }: { status: string }) {
  const meta = statusMeta[status] ?? statusMeta.new;
  const Icon = meta.icon;
  return <span className={`status-pill ${meta.color}`}><Icon size={13} strokeWidth={2.1} />{meta.label}</span>;
}

function Money({ cents, className = "" }: { cents: number; className?: string }) {
  return <span className={className}>{formatMoney(cents)}</span>;
}

function ProductThumb({ image, name, size = "normal" }: { image: string; name: string; size?: "normal" | "small" | "large" | "tiny" }) {
  return <div className={`product-thumb ${size}`}><img src={image} alt={name} loading="lazy" /></div>;
}

export default function OperationsApp() {
  const [data, setData] = useState<Operations | null>(null);
  const [page, setPage] = useState("storefront");
  const [selectedOrder, setSelectedOrder] = useState<AnyRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [query, setQuery] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const [returnFor, setReturnFor] = useState<AnyRow | null>(null);
  const [splitFor, setSplitFor] = useState<AnyRow | null>(null);
  const [splitAssignments, setSplitAssignments] = useState<Record<string, string>>({});
  const [newOrderOpen, setNewOrderOpen] = useState(false);
  const [pickupFor, setPickupFor] = useState<AnyRow | null>(null);
  const [trackingCode, setTrackingCode] = useState("ARM-4182");
  const [trackedOrder, setTrackedOrder] = useState<AnyRow | null>(null);
  const [trackingError, setTrackingError] = useState("");
  const [suggestion, setSuggestion] = useState<AnyRow | null>(null);
  const [suggestionOrderId, setSuggestionOrderId] = useState("");
  const [suggestionUnitId, setSuggestionUnitId] = useState("");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const refresh = useCallback(async () => {
    setError("");
    try {
      const response = await fetch("/api/operations", { cache: "no-store" });
      const result = await response.json() as AnyRow;
      if (!response.ok) throw new Error(result.error || "Falha ao carregar os dados.");
      setData(result as Operations);
      setSelectedOrder((current) => current ? result.orders.find((order: AnyRow) => order.id === current.id) ?? null : null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falha ao carregar os dados.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const notify = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 3600);
  }, []);

  const submitAction = useCallback(async (payload: AnyRow, success?: string) => {
    setBusy(true);
    try {
      const response = await fetch("/api/actions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json() as AnyRow;
      if (!response.ok) throw new Error(result.error || "Não foi possível concluir a ação.");
      notify(success || result.message || "Ação registrada no histórico.");
      await refresh();
      return result;
    } catch (e) {
      notify(e instanceof Error ? e.message : "Falha na operação.");
      return null;
    } finally {
      setBusy(false);
    }
  }, [notify, refresh]);

  const orders = data?.orders ?? [];
  const units = data?.units ?? [];
  const products = data?.products ?? [];
  const returns = data?.returns ?? [];
  const audit = data?.audit ?? [];
  const activeOrders = orders.filter((order) => !["delivered", "returned", "cancelled"].includes(order.status));
  const lateOrders = activeOrders.filter(isLate);
  const readyPickup = orders.filter((order) => order.status === "ready_pickup");
  const prepTimes = orders.filter((order) => order.preparation_started_at && order.prepared_at).map((order) => (new Date(order.prepared_at).getTime() - new Date(order.preparation_started_at).getTime()) / 60000).filter((minutes) => minutes >= 0 && minutes < 24 * 60);
  const avgPrep = prepTimes.length ? formatElapsed(prepTimes.reduce((sum, value) => sum + value, 0) / prepTimes.length) : "—";
  const returnRate = orders.length ? `${Math.round((orders.filter((order) => order.status === "returned").length / orders.length) * 100)}%` : "0%";
  const attentionCount = lateOrders.length + orders.reduce((sum, order) => sum + (order.items ?? []).filter((item: AnyRow) => item.status === "exception").length, 0);

  const filteredOrders = useMemo(() => orders.filter((order) => {
    const matchesStatus = filterStatus === "all" || order.status === filterStatus;
    const search = query.trim().toLowerCase();
    const matchesText = !search || [order.public_code, order.customer_name, order.customer_city, order.unit_name, ...(order.items ?? []).map((item: AnyRow) => item.product_name)].filter(Boolean).join(" ").toLowerCase().includes(search);
    return matchesStatus && matchesText;
  }), [orders, filterStatus, query]);

  const title = navigation.find((item) => item.id === page)?.label ?? "Visão geral";

  const openOrder = (order: AnyRow) => {
    setSuggestion(null);
    setSuggestionOrderId("");
    setSelectedOrder(order);
  };

  const handleSuggestion = async (order: AnyRow) => {
    setBusy(true);
    try {
      const response = await fetch("/api/actions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "suggest_unit", order_id: order.id }) });
      const result = await response.json() as AnyRow;
      if (!response.ok) throw new Error(result.error || "Não foi possível calcular a sugestão.");
      setSuggestion(result.suggestion);
      setSuggestionOrderId(order.id);
      setSuggestionUnitId(result.suggestion.kind === "single" ? result.suggestion.unit.id : "");
      if (result.suggestion.kind === "manual") notify(result.suggestion.reason);
    } catch (e) {
      notify(e instanceof Error ? e.message : "Falha ao sugerir unidade.");
    } finally { setBusy(false); }
  };

  const applySuggestion = async (order: AnyRow) => {
    if (suggestionOrderId !== order.id || !suggestion) return;
    if (suggestion.kind === "single") {
      await submitAction({ action: "assign_unit", order_id: order.id, unit_id: suggestionUnitId || suggestion.unit.id });
      setSuggestion(null);
      return;
    }
    if (suggestion.kind === "split") {
      await submitAction({ action: "split_order", order_id: order.id, allocations: suggestion.parts.map((part: AnyRow) => ({ item_id: part.item_id, unit_id: part.unit_id })) }, "Divisão aplicada e registrada no histórico.");
      setSuggestion(null);
    }
  };

  const startManualSplit = (order: AnyRow) => {
    const initial: Record<string, string> = {};
    (order.items ?? []).forEach((item: AnyRow) => {
      const part = (order.fulfillments ?? []).find((fulfillment: AnyRow) => fulfillment.id === item.fulfillment_id);
      initial[item.id] = part?.unit_id ?? order.assigned_unit_id ?? units[0]?.id ?? "";
    });
    setSplitAssignments(initial);
    setSplitFor(order);
  };

  const advanceOrder = async (order: AnyRow) => {
    if (order.status === "ready_pickup") { setPickupFor({ order, partId: order.fulfillments?.[0]?.id }); return; }
    await submitAction({ action: "advance", order_id: order.id }, "Etapa avançada e histórico atualizado.");
  };

  const lookupTracking = async (event: React.FormEvent) => {
    event.preventDefault();
    setTrackingError("");
    setTrackedOrder(null);
    try {
      const response = await fetch("/api/track", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: trackingCode }) });
      const result = await response.json() as AnyRow;
      if (!response.ok) throw new Error(result.error || "Pedido não encontrado.");
      setTrackedOrder(result.order);
    } catch (e) { setTrackingError(e instanceof Error ? e.message : "Falha na consulta."); }
  };

  const goTo = (id: string, status?: string) => {
    if (status) setFilterStatus(status);
    setPage(id);
    setMobileNavOpen(false);
    setSelectedOrder(null);
  };

  if (loading) return <div className="loading-screen"><div className="loading-mark">A<span></span></div><strong>Preparando sua operação</strong><span>Carregando pedidos, unidades e disponibilidade</span></div>;
  if (error || !data) return <div className="error-screen"><div className="error-card"><AlertCircle size={28}/><h1>Não foi possível abrir a operação</h1><p>{error || "Não foi possível carregar os dados da operação."}</p><button className="button primary" onClick={() => { setLoading(true); void refresh(); }}><RefreshCw size={16}/> Tentar novamente</button></div></div>;

  if (["storefront", "tracking"].includes(page)) return <div className="customer-shell"><header className="customer-header"><button className="customer-brand" aria-label="Arremate, página inicial" onClick={() => goTo("storefront")}><img src="/arremate-logo.png" alt="Arremate"/></button><nav aria-label="Navegação da loja"><button className={page === "storefront" ? "active" : ""} onClick={() => goTo("storefront")}>Loja</button><button className={page === "tracking" ? "active" : ""} onClick={() => goTo("tracking")}>Acompanhar pedido</button><button className="button primary customer-panel-link" onClick={() => goTo("overview")}><LayoutDashboard size={15}/> Painel operacional</button></nav></header><main className="customer-main">{page === "storefront" ? <StorefrontPage products={products} inventory={data.inventory} busy={busy} onCheckout={async (payload: AnyRow) => { const result = await submitAction(payload, "Pedido criado e enviado à operação."); if (result?.public_code) return result.public_code as string; return null; }} onTrack={(code: string) => { setTrackingCode(code); setTrackedOrder(null); goTo("tracking"); }} onOrders={() => goTo("orders")} /> : <TrackingPage code={trackingCode} setCode={setTrackingCode} onSubmit={lookupTracking} result={trackedOrder} error={trackingError}/>}</main><footer className="customer-footer"><span>ARREMATE · OPERAÇÃO OMNICHANNEL</span><span>Dados fictícios · Integrações simuladas</span><strong>Desenvolvido por LMX Soluções Digitais/Segundo Almeida</strong></footer>{toast && <div className="toast" role="status"><Check size={16}/>{toast}</div>}</div>;

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileNavOpen ? "open" : ""}`}>
        <div className="brand-lockup"><img src="/arremate-logo-light.png" alt="Arremate"/><span className="brand-subtitle">OPERAÇÃO OMNICHANNEL</span></div>
        <div className="side-section-label">WORKSPACE</div>
        <nav className="side-nav" aria-label="Navegação principal">
          {navigation.map(({ id, label, icon: Icon, badge }) => (
            <button key={id} className={`nav-link ${page === id ? "active" : ""}`} onClick={() => goTo(id)}>
              <Icon size={18} strokeWidth={1.9}/><span>{label}</span>{badge && attentionCount > 0 && <b className="nav-badge">{attentionCount}</b>}
            </button>
          ))}
        </nav>
        <div className="sidebar-spacer"/>
        <div className="sidebar-tip"><div className="tip-icon"><Sparkles size={16}/></div><strong>Operação conectada</strong><p>Pedidos, estoque e atendimento reunidos em um só fluxo.</p><button onClick={() => goTo("guide")}>Ver roteiro <ArrowRight size={14}/></button></div>
        <div className="sidebar-user"><div className="avatar navy">LM</div><div><strong>Equipe de operação</strong><span>Atendimento omnichannel</span></div><ChevronDown size={16}/></div>
      </aside>

      {mobileNavOpen && <button className="mobile-scrim" aria-label="Fechar menu" onClick={() => setMobileNavOpen(false)}/>}

      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left"><button className="mobile-menu button-icon" onClick={() => setMobileNavOpen((open) => !open)} aria-label="Abrir menu"><Menu size={19}/></button><div className="breadcrumb">Workspace <ChevronRight size={14}/> <strong>{title}</strong></div></div>
          <div className="topbar-actions"><div className="demo-live"><span className="live-dot"/> Operação conectada</div><button className="button-icon" aria-label="Atualizar dados" onClick={() => void refresh()}><RefreshCw size={17}/></button><button className="button-icon notification-button" aria-label={`${attentionCount} alertas`} onClick={() => goTo("orders")}><Bell size={17}/>{attentionCount > 0 && <i/>}</button><div className="avatar user-avatar">OP</div></div>
        </header>

        <div className="page-scroll">
          {page === "overview" && <Overview data={data} activeOrders={activeOrders} lateOrders={lateOrders} readyPickup={readyPickup} avgPrep={avgPrep} returnRate={returnRate} onNavigate={goTo} onOpenOrder={openOrder} onCreate={() => setNewOrderOpen(true)} onRefresh={() => void refresh()}/>}
          {page === "orders" && <OrdersPage orders={filteredOrders} allOrders={orders} total={orders.length} query={query} setQuery={setQuery} filterStatus={filterStatus} setFilterStatus={setFilterStatus} onOpenOrder={openOrder} onCreate={() => setNewOrderOpen(true)} />}
          {page === "units" && <UnitsPage units={units} inventory={data.inventory} orders={orders} onOpenOrder={(orderId: string) => { const order = orders.find((item) => item.id === orderId || item.public_code === orderId); if (order) openOrder(order); }} />}
          {page === "returns" && <ReturnsPage returns={returns} orders={orders} units={units} busy={busy} onUpdate={(returnId: string, next: string) => void submitAction({ action: "update_return", return_id: returnId, next_status: next }, `Devolução movida para ${returnStatusLabels[next]}.`)} onOpenOrder={(orderId: string) => { const order = orders.find((item) => item.id === orderId || item.public_code === orderId); if (order) openOrder(order); }} />}
          {page === "tracking" && <TrackingPage code={trackingCode} setCode={setTrackingCode} onSubmit={lookupTracking} result={trackedOrder} error={trackingError} />}
          {page === "guide" && <GuidePage onNavigate={goTo} onOpenOrder={(orderId: string) => { const order = orders.find((item) => item.id === orderId || item.public_code === orderId); if (order) openOrder(order); }} onCreate={() => setNewOrderOpen(true)} />}
          <footer className="site-footer"><span>ARREMATE · OPERAÇÃO OMNICHANNEL</span><span>Dados fictícios · Integrações simuladas</span><strong>Desenvolvido por LMX Soluções Digitais/Segundo Almeida</strong></footer>
        </div>
      </main>

      {selectedOrder && <OrderDrawer order={selectedOrder} units={units} suggestion={suggestionOrderId === selectedOrder.id ? suggestion : null} suggestionUnitId={suggestionUnitId} setSuggestionUnitId={setSuggestionUnitId} busy={busy} onClose={() => setSelectedOrder(null)} onSuggest={() => void handleSuggestion(selectedOrder)} onApplySuggestion={() => void applySuggestion(selectedOrder)} onAdvance={() => void advanceOrder(selectedOrder)} onCancel={(reason: string) => void submitAction({ action: "cancel_order", order_id: selectedOrder.id, reason })} onStartSplit={() => startManualSplit(selectedOrder)} onReturn={() => setReturnFor(selectedOrder)} onPickup={(partId: string) => setPickupFor({ order: selectedOrder, partId })} onSubmitAction={submitAction} />}
      {newOrderOpen && <NewOrderModal products={products} busy={busy} onClose={() => setNewOrderOpen(false)} onCreate={async (payload: AnyRow) => { const result = await submitAction(payload, "Pedido recebido. Agora escolha a unidade de atendimento."); if (result?.order_id) { setNewOrderOpen(false); await refresh(); const order = orders.find((item) => item.id === result.order_id); if (order) openOrder(order); else { setPage("orders"); setQuery(result.public_code); } } }} />}
      {returnFor && <ReturnModal order={returnFor} units={units} busy={busy} onClose={() => setReturnFor(null)} onSubmit={async (payload: AnyRow) => { const result = await submitAction(payload, "Devolução aberta e registrada no histórico."); if (result?.ok) setReturnFor(null); }} />}
      {splitFor && <SplitModal order={splitFor} units={units} assignments={splitAssignments} setAssignments={setSplitAssignments} busy={busy} onClose={() => setSplitFor(null)} onSubmit={async () => { const result = await submitAction({ action: "split_order", order_id: splitFor.id, allocations: Object.entries(splitAssignments).map(([item_id, unit_id]) => ({ item_id, unit_id })) }, "Distribuição por unidades registrada."); if (result?.ok) setSplitFor(null); }} />}
      {pickupFor && <PickupModal order={pickupFor.order} partId={pickupFor.partId} busy={busy} onClose={() => setPickupFor(null)} onSubmit={async (payload: AnyRow) => { const result = await submitAction(payload, "Retirada confirmada com sucesso."); if (result?.ok) setPickupFor(null); }} />}
      {toast && <div className="toast" role="status"><Check size={16}/>{toast}</div>}
    </div>
  );
}

function StorefrontPage({ products, inventory, busy, onCheckout, onTrack, onOrders }: AnyRow) {
  const [cart, setCart] = useState<Record<string, number>>({});
  const [category, setCategory] = useState("Todos");
  const [search, setSearch] = useState("");
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [customerName, setCustomerName] = useState("Cliente Arremate");
  const [city, setCity] = useState("João Pessoa");
  const [state, setState] = useState("PB");
  const [address, setAddress] = useState("Rua Exemplo, 100 · Centro");
  const [method, setMethod] = useState("ship_from_unit");
  const [orderCode, setOrderCode] = useState("");
  const categories = ["Todos", ...Array.from(new Set<string>(products.map((product: AnyRow) => String(product.category))))];
  const shownProducts = products.filter((product: AnyRow) => (category === "Todos" || product.category === category) && `${product.name} ${product.category}`.toLowerCase().includes(search.trim().toLowerCase()));
  const lines = products.filter((product: AnyRow) => cart[product.id]).map((product: AnyRow) => ({ ...product, quantity: cart[product.id] }));
  const total = lines.reduce((sum: number, item: AnyRow) => sum + item.price_cents * item.quantity, 0);
  const networkStock = (productId: string) => inventory.filter((row: AnyRow) => row.product_id === productId).reduce((sum: number, row: AnyRow) => sum + Math.max(0, row.available - row.reserved), 0);
  const changeQuantity = (productId: string, amount: number) => setCart((current) => {
    const next = Math.max(0, Math.min(5, (current[productId] ?? 0) + amount));
    const copy = { ...current };
    if (!next) delete copy[productId]; else copy[productId] = next;
    return copy;
  });
  const placeOrder = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!lines.length) return;
    const code = await onCheckout({ action: "checkout_order", method, customer_name: customerName, customer_city: city, customer_state: state.toUpperCase(), delivery_address: method === "store_pickup" ? `Retirada em loja · ${city} · ${state.toUpperCase()}` : address, lines: lines.map((item: AnyRow) => ({ product_id: item.id, quantity: item.quantity })) });
    if (code) { setOrderCode(code); setCart({}); setCheckoutOpen(false); }
  };
  if (orderCode) return <div className="page-content storefront-page"><section className="store-success"><div className="store-success-icon"><Check size={28}/></div><span className="eyebrow"><span className="eyebrow-line"/> PEDIDO CONFIRMADO</span><h1>Pedido recebido pela operação.</h1><p>A próxima etapa é definir a unidade que vai separar seus produtos e preparar o atendimento.</p><div className="store-order-code"><small>CÓDIGO PARA ACOMPANHAMENTO</small><strong>{orderCode}</strong></div><div className="store-success-actions"><button className="button primary" onClick={() => onTrack(orderCode)}>Acompanhar pedido <ArrowRight size={15}/></button><button className="button secondary" onClick={onOrders}>Abrir no painel operacional <ClipboardList size={15}/></button><button className="text-link" onClick={() => setOrderCode("")}>Voltar à loja</button></div></section></div>;
  return <div className="page-content storefront-page">
    <section className="store-hero"><div><span className="eyebrow"><span className="eyebrow-line"/> LOJA ARREMATE</span><h1>Uma compra. Um fluxo até a entrega.</h1><p>Explore o catálogo, monte seu pedido e acompanhe cada etapa da operação Arremate.</p><div className="store-proof"><span><Check size={14}/> Catálogo com imagens únicas</span><span><Check size={14}/> Checkout sem cobrança</span><span><Check size={14}/> Pedido integrado ao painel</span></div></div><div className="store-hero-mark"><div className="store-orbit orbit-one"/><div className="store-orbit orbit-two"/><div className="store-package"><PackageCheck size={35}/></div><small>COMPRA → OPERAÇÃO → ENTREGA</small></div></section>
    <div className="store-intro"><div><span className="eyebrow"><span className="eyebrow-line"/> CATÁLOGO</span><h2>Encontre produtos para o seu pedido.</h2><p>Exibindo {shownProducts.length} de {products.length} produtos em {categories.length - 1} categorias. Disponibilidade consolidada entre as unidades.</p></div><label className="store-search"><Search size={16}/><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar produto ou categoria" aria-label="Buscar produto ou categoria"/></label></div>
    <div className="store-layout"><section className="store-catalog"><div className="store-categories" role="group" aria-label="Filtrar categorias">{categories.map((item: string) => <button key={item} className={category === item ? "selected" : ""} onClick={() => setCategory(item)}>{item}</button>)}</div><div className="store-product-grid">{shownProducts.map((product: AnyRow, index: number) => { const stock = networkStock(product.id); return <article className="store-product-card" key={product.id}><div className={`store-product-photo photo-tone-${index % 4}`}><img src={product.image} alt={product.name} loading="lazy"/><span>{product.category}</span><button className="store-add-icon" disabled={!stock || (cart[product.id] ?? 0) >= Math.min(5, stock)} onClick={() => changeQuantity(product.id, 1)} aria-label={`Adicionar ${product.name}`}><Plus size={18}/></button></div><div className="store-product-info"><span className="store-stock"><i/>{stock > 0 ? `${stock} un. na rede` : "Indisponível"}</span><h3>{product.name}</h3><div className="store-product-bottom"><strong>{formatMoney(product.price_cents)}</strong><button className="button secondary small" disabled={!stock || (cart[product.id] ?? 0) >= Math.min(5, stock)} onClick={() => changeQuantity(product.id, 1)}>{cart[product.id] ? "Adicionar mais" : "Adicionar"}<Plus size={13}/></button></div></div></article>; })}</div>{!shownProducts.length && <div className="store-empty">Nenhum produto encontrado com esse filtro.</div>}</section>
      <aside className="store-cart-panel"><div className="store-cart-head"><div><span className="eyebrow"><span className="eyebrow-line"/> SEU CARRINHO</span><h2>Resumo da compra</h2></div><span className="cart-count">{lines.reduce((sum: number, item: AnyRow) => sum + item.quantity, 0)}</span></div>{lines.length ? <><div className="store-cart-lines">{lines.map((item: AnyRow) => <div className="store-cart-item" key={item.id}><ProductThumb image={item.image} name={item.name} size="small"/><div className="store-cart-copy"><strong>{item.name}</strong><span>{formatMoney(item.price_cents)} cada</span><div className="quantity-control"><button onClick={() => changeQuantity(item.id,-1)} aria-label={`Remover uma unidade de ${item.name}`}><span aria-hidden="true">−</span></button><b>{item.quantity}</b><button onClick={() => changeQuantity(item.id,1)} aria-label={`Adicionar uma unidade de ${item.name}`}><Plus size={12}/></button></div></div><strong className="store-line-total">{formatMoney(item.price_cents * item.quantity)}</strong></div>)}</div><div className="store-total"><span>Subtotal</span><strong>{formatMoney(total)}</strong></div>{!checkoutOpen ? <button className="button primary store-checkout-button" onClick={() => setCheckoutOpen(true)}>Continuar para entrega <ArrowRight size={15}/></button> : <form className="store-checkout-form" onSubmit={placeOrder}><div className="checkout-section-title"><span>01</span><strong>Como receber</strong></div><label>Forma de atendimento<select value={method} onChange={(e) => setMethod(e.target.value)}><option value="store_pickup">Retirada em loja</option><option value="local_delivery">Entrega local</option><option value="ship_from_unit">Envio a partir de uma unidade</option></select></label><div className="checkout-section-title"><span>02</span><strong>Dados do destinatário</strong></div><div className="demo-notice"><ShieldCheck size={15}/><span>Informe os dados necessários para organizar o atendimento do pedido.</span></div><label>Nome<input value={customerName} onChange={(e) => setCustomerName(e.target.value)} minLength={2} maxLength={80} required/></label><div className="checkout-row"><label>Cidade<input value={city} onChange={(e) => setCity(e.target.value)} minLength={2} maxLength={60} required/></label><label>UF<input value={state} onChange={(e) => setState(e.target.value.toUpperCase().slice(0,2))} minLength={2} maxLength={2} required/></label></div>{method !== "store_pickup" && <label>Endereço para entrega<input value={address} onChange={(e) => setAddress(e.target.value)} minLength={5} maxLength={180} required/></label>}<div className="checkout-section-title"><span>03</span><strong>Pagamento</strong></div><div className="fake-payment"><div><CheckCircle2 size={16}/><span><strong>Pagamento não conectado</strong><small>Nenhuma cobrança será processada nesta etapa.</small></span></div><strong>{formatMoney(total)}</strong></div><button className="button primary store-checkout-button" disabled={busy || !lines.length}>{busy ? "Registrando pedido…" : "Confirmar pedido"}<ArrowRight size={15}/></button><button type="button" className="store-cancel-checkout" onClick={() => setCheckoutOpen(false)}>Voltar ao carrinho</button></form>}</> : <div className="store-cart-empty"><div><ShoppingBag size={22}/></div><strong>Seu carrinho está vazio</strong><span>Adicione um produto para iniciar a jornada de compra.</span></div>}</aside></div>
  </div>;
}

function Overview({ data, activeOrders, lateOrders, readyPickup, avgPrep, returnRate, onNavigate, onOpenOrder, onCreate, onRefresh }: AnyRow) {
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";
  const stages = ["new", "picking", "ready_pickup", "in_transit", "delivered", "returned", "cancelled"];
  const maxStage = Math.max(1, ...stages.map((status) => data.orders.filter((order: AnyRow) => order.status === status).length));
  const capacityTotal = data.units.reduce((sum: number, unit: AnyRow) => sum + unit.capacity, 0);
  const capacityUsed = data.units.reduce((sum: number, unit: AnyRow) => sum + unit.active_orders, 0);
  const spotlight = [...lateOrders, ...readyPickup, ...activeOrders].slice(0, 4);
  const recent = data.audit.slice(0, 4);
  return <div className="page-content">
    <div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-line"/> OPERAÇÃO EM TEMPO REAL</div><h1>{greeting}, equipe<span className="heading-dot">.</span></h1><p>Pedidos em movimento, unidades conectadas e cada exceção no radar.</p></div><div className="heading-tools"><button className="button secondary" onClick={onRefresh}><RefreshCw size={15}/> Atualizar</button><button className="button primary" onClick={onCreate}><Plus size={16}/> Simular pedido</button></div></div>

    <section className="welcome-banner"><div className="welcome-copy"><span className="banner-kicker"><Sparkles size={14}/> PÓS-COMPRA OMNICHANNEL</span><h2>Da confirmação à resolução,<br/>cada etapa no lugar.</h2><p>Uma visão operacional para distribuir, separar, entregar e resolver pedidos em todos os canais.</p><div className="banner-actions"><button className="button light" onClick={() => onNavigate("orders")}>Abrir fila de pedidos <ArrowRight size={15}/></button><button className="button ghost-light" onClick={() => onNavigate("guide")}>Explorar o fluxo operacional</button></div></div><div className="banner-visual"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="orbit-center"><PackageCheck size={34}/></div><div className="orbit-node node-one"><Store size={16}/></div><div className="orbit-node node-two"><Truck size={16}/></div><div className="orbit-node node-three"><RotateCcw size={16}/></div><div className="orbit-caption"><span/> FLUXO CONECTADO</div></div><div className="banner-stamp"><strong>1</strong><span>compra<br/>vários caminhos</span></div></section>

    <section className="metric-grid" aria-label="Indicadores operacionais">
      <MetricCard title="Pedidos em aberto" value={String(activeOrders.length).padStart(2, "0")} note="Em atendimento nas unidades" icon={ClipboardList} tone="navy" delta="Fila ativa" onClick={() => onNavigate("orders","all")} />
      <MetricCard title="Fora do prazo" value={String(lateOrders.length).padStart(2, "0")} note="Precisam de ação operacional" icon={Clock3} tone="rose" delta={lateOrders.length ? "Atenção" : "No ritmo"} onClick={() => onNavigate("orders","picking")} />
      <MetricCard title="Prontos para retirada" value={String(readyPickup.length).padStart(2, "0")} note="Aguardando confirmação do cliente" icon={PackageCheck} tone="gold" delta="Retirada" onClick={() => onNavigate("orders","ready_pickup")} />
      <MetricCard title="Tempo médio de preparo" value={avgPrep} note="Pedidos com separação concluída" icon={Activity} tone="blue" delta="Tempo médio" onClick={() => onNavigate("orders","picking")} />
    </section>

    <section className="content-grid overview-grid">
      <div className="panel stage-panel"><PanelHeading eyebrow="VISÃO OPERACIONAL" title="Pedidos por etapa" detail="A fila muda conforme cada ação da equipe." action={<button className="text-link" onClick={() => onNavigate("orders")}>Ver pedidos <ArrowRight size={14}/></button>} />
        <div className="stage-chart">{stages.map((status) => { const count = data.orders.filter((order: AnyRow) => order.status === status).length; return <button className="stage-bar" key={status} onClick={() => onNavigate("orders",status)} title={`${statusMeta[status].label}: ${count}`}><div className="bar-track"><span className={`bar-fill ${statusMeta[status].color}`} style={{ height: `${Math.max(8, (count / maxStage) * 100)}%` }}/></div><strong>{count}</strong><span>{statusMeta[status].label}</span></button>; })}</div>
        <div className="stage-legend"><span><i className="legend-dot active"/>Fluxo em andamento</span><span><i className="legend-dot complete"/>Concluídos ou encerrados</span><span><i className="legend-dot alert"/>Exceções operacionais</span></div>
      </div>
      <div className="panel capacity-panel"><PanelHeading eyebrow="REDE DE ATENDIMENTO" title="Capacidade das unidades" detail={`${capacityUsed} de ${capacityTotal} pedidos ativos`} action={<button className="text-link" onClick={() => onNavigate("units")}>Abrir unidades <ArrowRight size={14}/></button>} />
        <div className="unit-capacity-list">{data.units.map((unit: AnyRow) => { const percent = Math.min(100, Math.round((unit.active_orders / unit.capacity) * 100)); return <div className="unit-capacity" key={unit.id}><div className="capacity-icon"><Store size={16}/></div><div className="capacity-main"><div className="capacity-head"><strong>{unit.name}</strong><span>{unit.active_orders}/{unit.capacity}</span></div><div className="progress-track"><span style={{ width: `${percent}%` }}/></div><small>{unit.city} · prepara em {unit.preparation_hours}h</small></div></div>; })}</div>
        <div className="capacity-note"><ShieldCheck size={16}/><span>As sugestões consideram estoque, capacidade e proximidade.</span></div>
      </div>
    </section>

    <section className="content-grid lower-grid"><div className="panel queue-panel"><PanelHeading eyebrow="AÇÃO PRIORITÁRIA" title="Pedidos que pedem atenção" detail="Atalhos para continuar o fluxo." action={<button className="text-link" onClick={() => onNavigate("orders")}>Abrir fila <ArrowRight size={14}/></button>} />
      <div className="priority-list">{spotlight.map((order: AnyRow) => <button className="priority-row" key={order.id} onClick={() => onOpenOrder(order)}><div className="priority-product"><ProductThumb image={order.items?.[0]?.product_image ?? "/images/tenis-corrida.webp"} name={order.items?.[0]?.product_name ?? "Pedido"} size="small"/></div><div className="priority-info"><div><strong>{order.public_code}</strong><span>{order.customer_name}</span></div><StatusPill status={order.status}/><small>{order.unit_name ?? "Sem unidade"} · {methodLabels[order.method]}</small></div><div className="priority-time"><strong>{isLate(order) ? "Atrasado" : formatDate(order.promised_at)}</strong><ChevronRight size={17}/></div></button>)}</div>
      </div>
      <div className="panel activity-panel"><PanelHeading eyebrow="TRILHA DE AUDITORIA" title="Movimentações recentes" detail="Cada mudança fica registrada." action={<span className="activity-count"><Activity size={14}/>{data.audit.length} eventos</span>} />
        <div className="activity-list">{recent.map((event: AnyRow) => <div className="activity-row" key={event.id}><div className="activity-icon"><Check size={14}/></div><div className="activity-body"><p><strong>{event.action}</strong><span> · {event.after_value}</span></p><small>{event.order_id || "Operação"} · {event.actor}</small></div><time>{formatDate(event.created_at)}</time></div>)}</div>
        <button className="activity-footer" onClick={() => onNavigate("guide")}>Como ler o histórico <ArrowRight size={14}/></button>
      </div>
    </section>
    <section className="insight-strip"><div className="insight-icon"><RotateCcw size={19}/></div><div><strong>Logística reversa também faz parte da operação.</strong><span>{returnsMetric(data.returns)} {returnsMetric(data.returns) === 1 ? "devolução em acompanhamento" : "devoluções em acompanhamento"} · {returnRate} de pedidos concluídos devolvidos no período.</span></div><button className="text-link" onClick={() => onNavigate("returns")}>Abrir devoluções <ArrowRight size={14}/></button></section>
  </div>;
}

function returnsMetric(returns: AnyRow[]) { return returns.filter((item) => !["completed", "rejected"].includes(item.status)).length; }

function MetricCard({ title, value, note, icon: Icon, tone, delta, onClick }: AnyRow) {
  return <button type="button" className="metric-card metric-interactive" onClick={onClick}><div className={`metric-icon ${tone}`}><Icon size={18}/></div><span className="metric-delta">{delta}</span><div className="metric-value">{value}</div><h3>{title}</h3><p>{note}</p><span className="metric-open">Ver pedidos <ArrowUpRight size={13}/></span></button>;
}

function PanelHeading({ eyebrow, title, detail, action }: AnyRow) {
  return <div className="panel-heading"><div><div className="panel-eyebrow">{eyebrow}</div><h2>{title}</h2><p>{detail}</p></div>{action}</div>;
}

function OrdersPage({ orders, allOrders, total, query, setQuery, filterStatus, setFilterStatus, onOpenOrder, onCreate }: AnyRow) {
  return <div className="page-content"><div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-line"/> CENTRAL DE PEDIDOS</div><h1>Fluxo de atendimento<span className="heading-dot">.</span></h1><p>Acompanhe cada pedido como um cartão de trabalho e abra a ação certa na hora.</p></div><button className="button primary" onClick={onCreate}><Plus size={16}/> Novo pedido</button></div>
    <section className="orders-workspace"><div className="orders-toolbar"><div className="search-field"><Search size={17}/><input aria-label="Buscar pedidos" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar código, cliente, item ou cidade"/><kbd>⌘ K</kbd></div><div className="order-count"><strong>{orders.length}</strong> exibidos <span>·</span> {total} no fluxo</div></div>
      <div className="order-stage-switcher" role="tablist" aria-label="Filtrar pedidos por etapa">{statusFilterItems.map(([value,label]) => { const count = value === "all" ? total : allOrders.filter((order: AnyRow) => order.status === value).length; return <button key={value} role="tab" aria-selected={filterStatus === value} className={filterStatus === value ? "active" : ""} onClick={() => setFilterStatus(value)}><span>{label}</span><b>{count}</b></button>; })}</div>
      <div className="orders-board-heading"><div><span className="eyebrow"><span className="eyebrow-line"/> PEDIDOS EM MOVIMENTO</span><h2>{filterStatus === "all" ? "Toda a fila operacional" : statusFilterItems.find(([value]) => value === filterStatus)?.[1]}</h2></div><span className="board-card-count"><Package size={15}/>{orders.length} cartões</span></div>
      {orders.length ? <div className="order-card-grid">{orders.map((order: AnyRow) => <OrderBoardCard key={order.id} order={order} onClick={() => onOpenOrder(order)}/>)}</div> : <div className="empty-state board-empty"><Search size={24}/><strong>Nenhum pedido encontrado</strong><span>Altere a busca ou escolha outra etapa.</span></div>}
    </section>
  </div>;
}

function OrderBoardCard({ order, onClick }: AnyRow) {
  const item = order.items?.[0];
  const overdue = isLate(order);
  const qty = order.items?.reduce((sum: number, line: AnyRow) => sum + line.quantity, 0) ?? 0;
  return <button className={`order-board-card stage-${order.status}`} onClick={onClick}><div className="order-board-top"><span className="order-code">{order.public_code}</span><StatusPill status={order.status}/></div><div className="order-board-product"><ProductThumb image={item?.product_image ?? "/images/cafeteira.webp"} name={item?.product_name ?? "Pedido"} size="large"/><div><strong>{item?.product_name ?? "Itens variados"}{order.items?.length > 1 && <small> + {order.items.length - 1} produto(s)</small>}</strong><span>{qty} unidade(s) · <Money cents={order.total_cents}/></span></div></div><div className="order-board-customer"><div className="avatar customer-avatar">{String(order.customer_name).split(" ").map((part: string) => part[0]).slice(0,2).join("")}</div><div><strong>{order.customer_name}</strong><span>{order.customer_city} · {order.customer_state}</span></div></div><div className="order-board-route"><span className={`method-icon ${order.method}`}><MethodIcon method={order.method} size={15}/></span><div><strong>{order.unit_name ?? "Unidade a definir"}</strong><span>{methodLabels[order.method]}</span></div><span className={`deadline-chip ${overdue ? "late" : ""}`}><Clock3 size={12}/>{overdue ? "Atrasado" : formatDate(order.promised_at,false)}</span></div><div className="order-board-footer"><span className={overdue ? "late-copy" : ""}>{overdue ? "Precisa de atenção" : order.delivery_window}</span><span>Abrir atendimento <ArrowRight size={14}/></span></div></button>;
}

function OrderRow({ order, onClick }: AnyRow) {
  const item = order.items?.[0];
  const overdue = isLate(order);
  return <button className="order-row" onClick={onClick}><div className="order-customer"><ProductThumb image={item?.product_image ?? "/images/cafeteira.webp"} name={item?.product_name ?? "Pedido"} size="small"/><div><strong>{order.public_code}</strong><span>{order.customer_name}</span></div></div><div className="order-items-cell"><strong>{item?.product_name ?? "Itens variados"}{order.items?.length > 1 && ` + ${order.items.length - 1}`}</strong><span>{order.items?.reduce((sum: number, line: AnyRow) => sum + line.quantity, 0) ?? 0} item(ns) · <Money cents={order.total_cents}/></span></div><div className="order-fulfillment"><span className={`method-icon ${order.method}`}><MethodIcon method={order.method} size={15}/></span><div><strong>{order.unit_name ?? "Unidade a definir"}</strong><span>{methodLabels[order.method]}</span></div></div><div className={`order-deadline ${overdue ? "overdue" : ""}`}><strong>{overdue ? "Fora do prazo" : formatDate(order.promised_at)}</strong><span>{overdue ? "Requer ação" : order.delivery_window}</span></div><StatusPill status={order.status}/><ChevronRight className="row-arrow" size={17}/></button>;
}

function MethodIcon({ method, size = 16 }: { method: string; size?: number }) {
  if (method === "store_pickup") return <Store size={size}/>;
  if (method === "local_delivery") return <Truck size={size}/>;
  return <Package size={size}/>;
}

function UnitsPage({ units, inventory, orders, onOpenOrder }: AnyRow) {
  return <div className="page-content"><div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-line"/> REDE DE ATENDIMENTO</div><h1>Unidades & estoque<span className="heading-dot">.</span></h1><p>Capacidade, horários e disponibilidade para tomar decisões de distribuição.</p></div><div className="heading-note"><span className="live-dot"/> 3 unidades ativas</div></div>
    <div className="unit-grid">{units.map((unit: AnyRow, index: number) => { const rows = inventory.filter((item: AnyRow) => item.unit_id === unit.id); const pct = Math.min(100, Math.round((unit.active_orders / unit.capacity) * 100)); const remaining = Math.max(0, unit.capacity - unit.active_orders); const related = orders.find((order: AnyRow) => order.assigned_unit_id === unit.id); return <article className="unit-card" key={unit.id}><div className={`unit-cover cover-${index + 1}`}><div className="cover-art"><Store size={29}/><span/><span/></div><span className="unit-active"><i/>Operando</span></div><div className="unit-card-body"><div className="unit-title-row"><div><h2>{unit.name}</h2><p><MapPin size={13}/>{unit.city} · {unit.state}</p></div><button className="button-icon" title="Opções da unidade"><ChevronDown size={17}/></button></div><div className="unit-info-grid"><div><small>PREPARAÇÃO</small><strong>{unit.preparation_hours}h</strong></div><div><small>HORÁRIO</small><strong>{unit.opening_hours}</strong></div><div><small>CAPACIDADE LIVRE</small><strong>{remaining} pedidos</strong></div></div><div className="capacity-head"><span>Carga operacional</span><strong>{unit.active_orders}/{unit.capacity}</strong></div><div className="progress-track large"><span style={{ width: `${pct}%` }}/></div><div className="inventory-preview"><div className="inventory-title"><strong>Estoque disponível</strong><span>{rows.filter((row: AnyRow) => row.available - row.reserved > 0).length} produtos</span></div>{rows.slice(0, 4).map((row: AnyRow) => <div className="inventory-row" key={row.id}><ProductThumb image={row.product_image} name={row.product_name} size="tiny"/><span>{row.product_name}</span><strong className={row.available - row.reserved <= 1 ? "stock-low" : ""}>{Math.max(0, row.available - row.reserved)} un.</strong></div>)}<div className="unit-address"><MapPin size={14}/>{unit.address}</div></div><button className="unit-open-orders" disabled={!related} onClick={() => related && onOpenOrder(related.id)}>{related ? `Abrir pedido ${related.public_code}` : "Sem pedido em destaque"} <ArrowRight size={14}/></button></div></article>; })}</div>
    <div className="callout"><ShieldCheck size={20}/><div><strong>Como a distribuição é calculada</strong><span>O sistema cruza estoque disponível, pedidos ativos, capacidade restante, cidade e estado do cliente. A sugestão pode ser alterada pelo operador antes de iniciar a separação.</span></div></div>
  </div>;
}

function ReturnsPage({ returns, orders, units, busy, onUpdate, onOpenOrder }: AnyRow) {
  return <div className="page-content"><div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-line"/> EXPERIÊNCIA PÓS-VENDA</div><h1>Trocas & devoluções<span className="heading-dot">.</span></h1><p>Registre o motivo, acompanhe o recebimento e encaminhe o destino do produto.</p></div><div className="heading-note"><RotateCcw size={15}/>{returns.length} casos em acompanhamento</div></div>
    <div className="return-stats"><div><span>Em aberto</span><strong>{returns.filter((item: AnyRow) => !["completed", "rejected"].includes(item.status)).length}</strong></div><div><span>Em inspeção</span><strong>{returns.filter((item: AnyRow) => item.status === "inspection").length}</strong></div><div><span>Concluídas</span><strong>{returns.filter((item: AnyRow) => item.status === "completed").length}</strong></div><div><span>Desfechos registrados</span><strong>100%</strong></div></div>
    <div className="return-list">{returns.map((item: AnyRow) => { const order = orders.find((candidate: AnyRow) => candidate.id === item.order_id); const next: Record<string, string> = { requested: "received", received: "inspection", inspection: "completed" }; const nextLabel: Record<string, string> = { requested: "Confirmar recebimento", received: "Enviar para inspeção", inspection: "Concluir devolução" }; return <article className="return-card" key={item.id}><div className="return-card-top"><div className="return-id"><span className="return-mark"><RotateCcw size={17}/></span><div><strong>{item.id}</strong><span>Pedido <button onClick={() => onOpenOrder(item.order_id)}>{item.public_code}</button> · {formatDate(item.created_at)}</span></div></div><span className={`return-status ${item.status}`}><i/>{returnStatusLabels[item.status]}</span></div><div className="return-main"><div className="return-field"><small>CLIENTE</small><strong>{item.customer_name}</strong></div><div className="return-field"><small>MOTIVO</small><strong>{item.reason}</strong></div><div className="return-field"><small>CONDIÇÃO</small><strong>{item.condition}</strong></div><div className="return-field"><small>DESTINO</small><strong>{item.unit_name}</strong></div></div><p className="return-notes">{item.notes || "Sem observações adicionais."}</p><div className="return-progress"><span className={item.status !== "requested" ? "done" : "current"}>Solicitada</span><i className={item.status !== "requested" ? "done" : ""}/><span className={["received", "inspection", "completed"].includes(item.status) ? "done" : ""}>Recebida</span><i className={["inspection", "completed"].includes(item.status) ? "done" : ""}/><span className={["inspection", "completed"].includes(item.status) ? "done" : ""}>Inspeção</span><i className={item.status === "completed" ? "done" : ""}/><span className={item.status === "completed" ? "done" : ""}>Concluída</span></div>{next[item.status] && <button className="button secondary return-action" disabled={busy} onClick={() => onUpdate(item.id, next[item.status])}>{nextLabel[item.status]} <ArrowRight size={14}/></button>}</article>; })}{returns.length === 0 && <div className="empty-state"><RotateCcw size={24}/><strong>Nenhuma devolução registrada</strong><span>Abra um pedido entregue para registrar uma solicitação.</span></div>}</div>
    <div className="callout"><AlertCircle size={20}/><div><strong>Logística reversa com trilha clara</strong><span>As mudanças de etapa são registradas com responsável e horário. Ao concluir uma devolução, o pedido recebe o status “Devolvido”.</span></div></div>
  </div>;
}

function TrackingPage({ code, setCode, onSubmit, result, error }: AnyRow) {
  const progress = result ? ["new", "picking", "ready_pickup", "in_transit", "delivered"].indexOf(result.status) : -1;
  const completed = result?.status === "returned" ? 4 : progress;
  return <div className="page-content tracking-content"><div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-line"/> PORTAL DE ACOMPANHAMENTO</div><h1>Seu pedido, em cada etapa<span className="heading-dot">.</span></h1><p>Uma tela simples para acompanhar os próximos passos sem expor dados pessoais.</p></div><div className="heading-note"><ShieldCheck size={15}/> Consulta protegida por código</div></div>
    <section className="tracking-search-panel"><div className="tracking-copy"><span className="tracking-icon"><PackageCheck size={22}/></span><div><h2>Acompanhe seu pedido</h2><p>Informe o código recebido após a compra para consultar as atualizações do pedido.</p></div></div><form className="tracking-form" onSubmit={onSubmit}><label htmlFor="track-code">CÓDIGO DO PEDIDO</label><div><input id="track-code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Ex.: ARM-4182" maxLength={8}/><button className="button primary" type="submit">Consultar pedido <ArrowRight size={15}/></button></div>{error && <span className="form-error">{error}</span>}<small>Consulte ARM-4182, ARM-4176 ou ARM-4172.</small></form></section>
    {result ? <section className="tracking-result"><div className="tracking-order-head"><div><span className="eyebrow"><span className="eyebrow-line"/> PEDIDO {result.code}</span><h2>Olá, {result.customerFirstName}.</h2><p>{methodLabels[result.method]} · {result.destination}</p></div><StatusPill status={result.status}/></div><div className="tracking-progress">{["Pedido recebido", "Separação", result.method === "store_pickup" ? "Pronto para retirada" : "Em deslocamento", "Concluído"].map((label, index) => <div className={`tracking-step ${index <= completed ? "done" : ""}`} key={label}><span>{index < completed ? <Check size={14}/> : index + 1}</span><strong>{label}</strong></div>)}</div><div className="tracking-result-grid"><div className="tracking-items"><h3>Itens do pedido</h3>{result.items.map((item: AnyRow, index: number) => <div className="tracking-item" key={`${item.name}-${index}`}><ProductThumb image={item.image} name={item.name} size="small"/><span><strong>{item.name}</strong><small>{item.category} · {item.quantity} unidade(s)</small></span></div>)}</div><div className="tracking-details"><h3>Próxima etapa</h3><div className="next-step-card"><Clock3 size={17}/><div><strong>{result.deliveryWindow || "Aguardando atualização"}</strong><span>{result.status === "ready_pickup" ? `Código de retirada: ${result.fulfillments?.[0]?.pickup_code ?? "—"}` : result.status === "in_transit" ? `Rastreio da unidade: ${result.fulfillments?.[0]?.tracking_code ?? "—"}` : result.status === "delivered" ? "Pedido concluído." : "A equipe atualizará esta informação conforme o pedido avançar."}</span></div></div><h3 className="timeline-title">Histórico</h3><div className="tracking-timeline">{result.events.map((event: AnyRow) => <div className="tracking-event" key={`${event.action}-${event.created_at}`}><i/><div><strong>{event.action}</strong><span>{event.after_value}</span><small>{formatDate(event.created_at)}</small></div></div>)}{result.events.length === 0 && <p className="muted">As atualizações aparecerão aqui.</p>}</div></div></div></section> : <div className="tracking-explainer"><div className="explain-symbol"><MapPin size={18}/></div><div><strong>Rastreio claro para o cliente</strong><p>Acompanhe etapa atual, itens, previsão e histórico de movimentações em um só lugar.</p></div><div className="sample-codes"><span>PEDIDOS PARA CONSULTA</span><button onClick={() => setCode("ARM-4182")}>ARM-4182</button><button onClick={() => setCode("ARM-4176")}>ARM-4176</button><button onClick={() => setCode("ARM-4172")}>ARM-4172</button></div></div>}
  </div>;
}

function GuidePage({ onNavigate, onOpenOrder, onCreate }: AnyRow) {
  return <div className="page-content"><div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-line"/> VISÃO DA OPERAÇÃO</div><h1>A operação depois da venda<span className="heading-dot">.</span></h1><p>A operação omnichannel começa quando o checkout termina.</p></div><span className="case-tag"><Sparkles size={14}/> PÓS-COMPRA</span></div>
    <section className="case-intro"><div><span className="banner-kicker"><Sparkles size={13}/> ORQUESTRAÇÃO PÓS-COMPRA OMNICHANNEL</span><h2>O desafio não termina na venda.<br/>A operação precisa fechar o ciclo.</h2><p>Uma operação omnichannel coordena estoque, capacidade, atendimento e logística reversa em uma experiência única para a equipe e para o cliente.</p><div className="case-pills"><span>Fulfillment distribuído</span><span>Pedido parcial</span><span>Click & collect</span><span>Logística reversa</span></div></div><div className="case-stat"><span>O FLUXO</span><strong>1 → 3</strong><small>uma compra<br/>três caminhos de atendimento</small></div></section>
    <section className="case-journey">{[
      { n: "01", title: "Distribuir com critério", text: "Cruzar estoque, capacidade, prazo e localização. A equipe pode aceitar ou substituir a sugestão.", icon: Boxes, color: "navy" },
      { n: "02", title: "Cumprir em qualquer canal", text: "Separar na loja, preparar retirada, coordenar entrega ou enviar a partir da unidade mais adequada.", icon: Truck, color: "gold" },
      { n: "03", title: "Resolver exceções", text: "Dividir itens, registrar divergências e conduzir trocas e devoluções com histórico auditável.", icon: RotateCcw, color: "blue" },
    ].map(({ n, title, text, icon: Icon, color }) => <article className="journey-card" key={n}><div className={`journey-icon ${color}`}><Icon size={21}/></div><span className="journey-index">ETAPA {n}</span><h3>{title}</h3><p>{text}</p></article>)}</section>
    <section className="guide-layout"><div className="panel guide-steps"><PanelHeading eyebrow="ROTEIRO DE APRESENTAÇÃO" title="Fluxo em 4 etapas" detail="Um caminho curto para apresentar o valor do case."/><ol>{[
      ["Receba um pedido", "Crie um pedido e acompanhe sua entrada na fila, antes da definição da unidade."],
      ["Sugira a operação", "Abra ARM-4151, calcule a unidade por estoque e capacidade e aceite ou altere a sugestão."],
      ["Execute e resolva", "Avance uma separação, acompanhe o pedido parcial ARM-4160 e veja o registro da divergência ARM-4148."],
      ["Feche o ciclo", "Confirme uma retirada com código e consulte a devolução na fila de logística reversa."],
    ].map(([title, text], index) => <li key={title}><span>{String(index + 1).padStart(2, "0")}</span><div><strong>{title}</strong><p>{text}</p></div></li>)}</ol><button className="button primary" onClick={onCreate}><Plus size={15}/> Criar pedido</button></div><div className="guide-side"><div className="panel demo-access"><PanelHeading eyebrow="ACESSO RÁPIDO" title="Pedidos para explorar" detail="Abra um pedido e acompanhe o fluxo completo."/>{[["ARM-4182", "Retirada em loja", "Novo"], ["ARM-4160", "Entrega parcial", "Em separação"], ["ARM-4176", "Código de retirada", "Pronto"], ["ARM-4164", "Devolução concluída", "Devolvido"]].map(([code, label, state]) => <button className="demo-order-link" key={code} onClick={() => onOpenOrder(code)}><span><strong>{code}</strong><small>{label}</small></span><em>{state}</em><ChevronRight size={16}/></button>)}</div><div className="panel portfolio-note"><div className="portfolio-icon"><Activity size={18}/></div><strong>Por que este case diferencia?</strong><p>Mostra arquitetura de processos, regras de distribuição, operações em exceção e jornada pós-venda — um território distinto de vitrine, catálogo ou checkout.</p></div></div></section>
    <div className="disclaimer-card"><Activity size={18}/><div><strong>Uma operação conectada de ponta a ponta</strong><span>Distribuição, separação, expedição, retirada e logística reversa compartilham o mesmo histórico do pedido.</span></div><button className="text-link" onClick={() => onNavigate("tracking")}>Ver rastreio <ArrowRight size={14}/></button></div>
  </div>;
}

function OrderDrawer({ order, units, suggestion, suggestionUnitId, setSuggestionUnitId, busy, onClose, onSuggest, onApplySuggestion, onAdvance, onCancel, onStartSplit, onReturn, onPickup, onSubmitAction }: AnyRow) {
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("Cancelamento confirmado pela equipe.");
  const [divergenceItem, setDivergenceItem] = useState("");
  const [pickedValues, setPickedValues] = useState<Record<string, string>>({});
  const isTerminal = ["delivered", "returned", "cancelled"].includes(order.status);
  const hasException = (order.items ?? []).some((item: AnyRow) => item.status === "exception");
  const isPartial = (order.fulfillments ?? []).length > 1;
  return <div className="drawer-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}><aside className="order-drawer" aria-label={`Detalhes do pedido ${order.public_code}`}><header className="drawer-header"><div><span className="eyebrow"><span className="eyebrow-line"/> DETALHES DO PEDIDO</span><h2>{order.public_code}</h2></div><button className="button-icon" onClick={onClose} aria-label="Fechar"><X size={19}/></button></header><div className="drawer-scroll"><div className="drawer-customer"><div className="avatar customer-avatar">{String(order.customer_name).split(" ").map((part: string) => part[0]).slice(0,2).join("")}</div><div><strong>{order.customer_name}</strong><span>{order.customer_city} · {order.customer_state}</span></div><StatusPill status={order.status}/></div><div className="drawer-facts"><div><small>FORMA DE ATENDIMENTO</small><strong><MethodIcon method={order.method} size={15}/>{methodLabels[order.method]}</strong></div><div><small>VALOR DO PEDIDO</small><strong><Money cents={order.total_cents}/></strong></div><div><small>PRAZO PROMETIDO</small><strong className={isLate(order) ? "text-rose" : ""}><Clock3 size={14}/>{formatDate(order.promised_at)}</strong></div><div><small>UNIDADE PRINCIPAL</small><strong><Store size={14}/>{order.unit_name ?? "Ainda não definida"}</strong></div></div>
    <section className="drawer-section"><div className="drawer-section-heading"><h3>Itens e separação</h3><span>{order.items?.length ?? 0} linha(s)</span></div>{order.items?.map((item: AnyRow) => <div className="drawer-item" key={item.id}><ProductThumb image={item.product_image} name={item.product_name} size="small"/><div className="drawer-item-main"><strong>{item.product_name}</strong><span>{item.product_sku} · {item.quantity} unidade(s)</span>{item.discrepancy && <em><AlertCircle size={13}/>{item.discrepancy}</em>}</div><div className="drawer-item-status"><span>{item.picked_quantity}/{item.quantity} separado(s)</span><small>{item.fulfillment_id ? (order.fulfillments ?? []).find((part: AnyRow) => part.id === item.fulfillment_id)?.unit_name ?? "Unidade" : "Sem unidade"}</small></div></div>)}{hasException && <div className="divergence-box"><AlertCircle size={16}/><div><strong>Existe uma divergência pendente</strong><span>Registre a quantidade localizada para liberar a etapa.</span></div><button className="button secondary small" onClick={() => setDivergenceItem(divergenceItem ? "" : order.items.find((item: AnyRow) => item.status === "exception")?.id)}>Corrigir</button>{divergenceItem && <form className="divergence-form" onSubmit={async (e) => { e.preventDefault(); const item = order.items.find((line: AnyRow) => line.id === divergenceItem); const result = await onSubmitAction({ action: "report_divergence", order_id: order.id, item_id: item.id, picked_quantity: Number(pickedValues[item.id] ?? item.quantity), description: item.discrepancy || "Quantidade divergente na prateleira." }, "Divergência atualizada."); if (result?.ok) setDivergenceItem(""); }}><label>Quantidade localizada<input type="number" min="0" max={order.items.find((item: AnyRow) => item.id === divergenceItem)?.quantity ?? 99} value={pickedValues[divergenceItem] ?? order.items.find((item: AnyRow) => item.id === divergenceItem)?.picked_quantity ?? 0} onChange={(e) => setPickedValues((values) => ({ ...values, [divergenceItem]: e.target.value }))}/></label><button className="button primary small" disabled={busy}>Salvar</button></form>}</div>}</section>
    <section className="drawer-section"><div className="drawer-section-heading"><h3>Distribuição & etapas</h3>{isPartial && <span className="split-badge">Pedido parcial</span>}</div>{order.fulfillments?.length ? order.fulfillments.map((part: AnyRow) => <div className="fulfillment-card" key={part.id}><div className="fulfillment-unit"><div className="capacity-icon"><Store size={15}/></div><div><strong>{part.unit_name}</strong><span>{part.unit_city} · {methodLabels[part.method]}</span></div><StatusPill status={part.status}/></div><div className="fulfillment-codes">{order.method === "store_pickup" && <span><small>CÓDIGO DE RETIRADA</small><strong>{part.pickup_code}</strong></span>}<span><small>RASTREIO DA UNIDADE</small><strong>{part.tracking_code}</strong></span><span><small>JANELA</small><strong>{part.window_text}</strong></span></div>{isPartial && !["delivered","returned","cancelled"].includes(part.status) && <div className="fulfillment-actions">{part.status === "ready_pickup" ? <button className="button secondary small" onClick={() => onPickup(part.id)}><CheckCircle2 size={14}/> Confirmar retirada desta parte</button> : ["new","picking","in_transit"].includes(part.status) ? <button className="button secondary small" disabled={busy} onClick={() => void onSubmitAction({ action: "advance_part", order_id: order.id, fulfillment_id: part.id }, "Etapa desta parte avançada.")}><ArrowRight size={14}/>{part.status === "new" ? "Iniciar separação desta parte" : part.status === "picking" ? (order.method === "store_pickup" ? "Pronto para retirada" : "Concluir separação desta parte") : "Confirmar entrega desta parte"}</button> : null}</div>}</div>) : <div className="no-assignment"><Store size={16}/><span>Nenhuma unidade atribuída</span></div>}
      {suggestion && <div className={`suggestion-card ${suggestion.kind}`}><div className="suggestion-head"><Sparkles size={15}/><strong>{suggestion.kind === "single" ? "Unidade recomendada" : suggestion.kind === "split" ? "Distribuição parcial recomendada" : "Precisa de decisão manual"}</strong></div><p>{suggestion.reason}</p>{suggestion.kind === "single" && <div className="suggestion-unit"><Store size={15}/><div><strong>{suggestion.unit.name}</strong><span>{suggestion.unit.city} · recomendação {suggestion.score}</span></div><label>Escolher unidade<select value={suggestionUnitId || suggestion.unit.id} onChange={(e) => setSuggestionUnitId(e.target.value)}>{units.map((unit: AnyRow) => <option key={unit.id} value={unit.id}>{unit.name} · {unit.city}</option>)}</select></label></div>}{suggestion.kind === "split" && suggestion.parts.map((part: AnyRow) => <div className="suggestion-part" key={part.item_id}><span>{part.product_name}</span><strong>{part.unit_name}</strong></div>)}{suggestion.kind !== "manual" && <button className="button primary small" disabled={busy} onClick={onApplySuggestion}><Check size={14}/> Aplicar sugestão</button>}</div>}
      </section>
    <section className="drawer-section"><div className="drawer-section-heading"><h3>Histórico do pedido</h3><span>Auditável</span></div><div className="drawer-timeline">{(order.audit ?? []).map((event: AnyRow) => <div className="drawer-event" key={event.id}><span className="timeline-dot"/><div><strong>{event.action}</strong><span>{event.before_value && `${event.before_value} → `}{event.after_value}</span><small>{event.actor} · {formatDate(event.created_at)}</small></div></div>)}{!(order.audit ?? []).length && <p className="muted">As ações realizadas aparecerão nesta trilha.</p>}</div></section>
    {cancelOpen && <div className="inline-confirm"><label>Motivo do cancelamento<textarea value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} maxLength={160}/></label><div><button className="button secondary small" onClick={() => setCancelOpen(false)}>Voltar</button><button className="button danger small" disabled={busy} onClick={() => { onCancel(cancelReason); setCancelOpen(false); }}>Confirmar cancelamento</button></div></div>}
    </div><footer className="drawer-footer">
      {order.status === "new" && <button className="button secondary" disabled={busy || Boolean(order.assigned_unit_id)} onClick={onSuggest}><Sparkles size={15}/>{order.assigned_unit_id ? "Unidade atribuída" : "Sugerir unidade"}</button>}
      {order.status === "picking" && order.items?.length > 1 && <button className="button secondary" onClick={onStartSplit}><Boxes size={15}/> Distribuir itens</button>}
      {!isPartial && !isTerminal && order.status !== "ready_pickup" && <button className="button primary" disabled={busy || hasException || (order.status === "new" && !order.assigned_unit_id)} onClick={onAdvance}>{order.status === "new" ? (order.assigned_unit_id ? "Iniciar separação" : "Defina uma unidade para iniciar") : order.status === "picking" ? (order.method === "store_pickup" ? "Pronto para retirada" : "Concluir separação e enviar") : "Confirmar entrega"}<ArrowRight size={15}/></button>}
      {!isPartial && order.status === "ready_pickup" && <button className="button primary" onClick={() => onPickup(order.fulfillments?.[0]?.id)}><CheckCircle2 size={16}/> Confirmar retirada</button>}
      {["new", "picking", "ready_pickup"].includes(order.status) && <button className="button-icon danger-icon" title="Cancelar pedido" onClick={() => setCancelOpen(true)}><X size={17}/></button>}
      {order.status === "delivered" && <button className="button secondary" onClick={onReturn}><RotateCcw size={15}/> Abrir devolução</button>}
    </footer></aside></div>;
}

function ModalShell({ title, eyebrow, onClose, children, className = "" }: AnyRow) {
  return <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}><section className={`modal-card ${className}`} role="dialog" aria-modal="true" aria-label={title}><header><div><span className="eyebrow"><span className="eyebrow-line"/> {eyebrow}</span><h2>{title}</h2></div><button className="button-icon" onClick={onClose} aria-label="Fechar"><X size={18}/></button></header>{children}</section></div>;
}

function NewOrderModal({ products, busy, onClose, onCreate }: AnyRow) {
  const [method, setMethod] = useState("store_pickup");
  const [product, setProduct] = useState(products[0]?.id ?? "");
  const [quantity, setQuantity] = useState("1");
  const [city, setCity] = useState("João Pessoa");
  const [state, setState] = useState("PB");
  return <ModalShell title="Novo pedido" eyebrow="NOVO PEDIDO" onClose={onClose}><form className="modal-form" onSubmit={(e) => { e.preventDefault(); void onCreate({ action: "create_order", method, product_id: product, quantity: Number(quantity), customer_city: city, customer_state: state }); }}><p className="modal-intro">O pedido entra na fila para definição da unidade e início do atendimento.</p><label>Forma de atendimento<select value={method} onChange={(e) => setMethod(e.target.value)}><option value="store_pickup">Retirada em loja</option><option value="local_delivery">Entrega local</option><option value="ship_from_unit">Envio a partir de uma unidade</option></select></label><label>Produto do pedido<select value={product} onChange={(e) => setProduct(e.target.value)}>{products.map((item: AnyRow) => <option key={item.id} value={item.id}>{item.name} · {formatMoney(item.price_cents)}</option>)}</select></label><div className="form-row"><label>Quantidade<select value={quantity} onChange={(e) => setQuantity(e.target.value)}><option value="1">1 unidade</option><option value="2">2 unidades</option><option value="3">3 unidades</option></select></label><label>Cidade de destino<input value={city} onChange={(e) => setCity(e.target.value)} maxLength={60}/></label></div><label>Estado de destino<input value={state} onChange={(e) => setState(e.target.value.toUpperCase())} maxLength={2}/></label><div className="demo-notice"><ShieldCheck size={16}/><span>Os pedidos recebidos entram na fila e podem ser distribuídos pelas unidades.</span></div><div className="modal-actions"><button type="button" className="button secondary" onClick={onClose}>Cancelar</button><button type="submit" className="button primary" disabled={busy}><Plus size={15}/> Criar pedido</button></div></form></ModalShell>;
}

function SplitModal({ order, units, assignments, setAssignments, busy, onClose, onSubmit }: AnyRow) {
  const valid = (order.items ?? []).every((item: AnyRow) => assignments[item.id]);
  return <ModalShell title="Distribuir itens por unidade" eyebrow={`PEDIDO ${order.public_code}`} onClose={onClose} className="wide-modal"><form className="modal-form" onSubmit={(e) => { e.preventDefault(); void onSubmit(); }}><p className="modal-intro">Atribua cada linha a uma unidade. O pedido mantém um único código, com status por parte.</p><div className="split-items">{order.items?.map((item: AnyRow) => <div className="split-item" key={item.id}><ProductThumb image={item.product_image} name={item.product_name} size="small"/><div><strong>{item.product_name}</strong><span>{item.quantity} unidade(s) · {item.product_sku}</span></div><select value={assignments[item.id] ?? ""} onChange={(e) => setAssignments((current: AnyRow) => ({ ...current, [item.id]: e.target.value }))} aria-label={`Unidade para ${item.product_name}`}>{units.map((unit: AnyRow) => <option key={unit.id} value={unit.id}>{unit.name} · {unit.city}</option>)}</select></div>)}</div><div className="demo-notice"><Boxes size={16}/><span>O sistema valida capacidade e estoque antes de aplicar a divisão.</span></div><div className="modal-actions"><button type="button" className="button secondary" onClick={onClose}>Cancelar</button><button type="submit" className="button primary" disabled={busy || !valid}><Check size={15}/> Aplicar distribuição</button></div></form></ModalShell>;
}

function ReturnModal({ order, units, busy, onClose, onSubmit }: AnyRow) {
  const [reason, setReason] = useState("Produto diferente do esperado");
  const [condition, setCondition] = useState("Lacrado");
  const [unit, setUnit] = useState(units[0]?.id ?? "");
  const [notes, setNotes] = useState("");
  return <ModalShell title="Abrir troca ou devolução" eyebrow={`PEDIDO ${order.public_code}`} onClose={onClose}><form className="modal-form" onSubmit={(e) => { e.preventDefault(); void onSubmit({ action: "register_return", order_id: order.id, reason, condition, unit_id: unit, notes }); }}><p className="modal-intro">Registre o motivo, a condição declarada e a unidade que receberá o item.</p><label>Motivo<select value={reason} onChange={(e) => setReason(e.target.value)}><option>Produto diferente do esperado</option><option>Produto com avaria</option><option>Tamanho ou modelo incorreto</option><option>Desistência da compra</option><option>Outro motivo</option></select></label><label>Condição declarada<select value={condition} onChange={(e) => setCondition(e.target.value)}><option>Lacrado</option><option>Sem uso</option><option>Com sinais de uso</option><option>Com avaria</option><option>Aguardando avaliação</option></select></label><label>Unidade de destino<select value={unit} onChange={(e) => setUnit(e.target.value)}>{units.map((item: AnyRow) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label>Observações<textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={240} placeholder="Ex.: coleta solicitada; fotos recebidas."/></label><div className="demo-notice"><RotateCcw size={16}/><span>A solicitação começa como “Solicitada” e seguirá pela fila de logística reversa.</span></div><div className="modal-actions"><button type="button" className="button secondary" onClick={onClose}>Cancelar</button><button type="submit" className="button primary" disabled={busy}><RotateCcw size={15}/> Registrar solicitação</button></div></form></ModalShell>;
}

function PickupModal({ order, partId, busy, onClose, onSubmit }: AnyRow) {
  const part = order.fulfillments?.find((item: AnyRow) => item.id === partId) ?? order.fulfillments?.[0];
  const [code, setCode] = useState(part?.pickup_code ?? "");
  const [receiver, setReceiver] = useState("");
  return <ModalShell title="Confirmar retirada na loja" eyebrow={`PEDIDO ${order.public_code}`} onClose={onClose}><form className="modal-form" onSubmit={(e) => { e.preventDefault(); void onSubmit({ action: "pickup_confirm", order_id: order.id, code, receiver }); }}><div className="pickup-code-card"><span>CÓDIGO DE RETIRADA · {part?.unit_name ?? "UNIDADE"}</span><strong>{part?.pickup_code ?? "—"}</strong><small>Informe o código apresentado pelo cliente para confirmar a retirada.</small></div><label>Código informado pelo cliente<input inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0,6))} pattern="\d{6}" required/></label><label>Responsável pela entrega<input value={receiver} onChange={(e) => setReceiver(e.target.value)} maxLength={80} placeholder="Nome do responsável" required/></label><div className="demo-notice"><ShieldCheck size={16}/><span>A confirmação valida o código e registra quem entregou e quando.</span></div><div className="modal-actions"><button type="button" className="button secondary" onClick={onClose}>Voltar</button><button type="submit" className="button primary" disabled={busy || code.length !== 6 || receiver.trim().length < 2}><CheckCircle2 size={15}/> Confirmar entrega</button></div></form></ModalShell>;
}
