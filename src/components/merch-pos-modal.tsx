import { useEffect, useMemo, useState } from "react";
import { Check, Minus, ShoppingBag, Volume2, VolumeX, X } from "lucide-react";
import { toast } from "sonner";
import { money } from "@/lib/format";
import { useMusician } from "@/lib/store";
import type { MerchPaymentMethod } from "@/lib/types";
import { cn } from "@/lib/utils";

function playTactileTone(freq: number, durationSec = 0.045, type: OscillatorType = "triangle") {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + durationSec);
    window.setTimeout(() => void ctx.close(), Math.ceil(durationSec * 1000) + 60);
  } catch {
    // Ignore audio errors on locked contexts
  }
}

export function MerchPosModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const products = useMusician((s) => s.merchProducts);
  const gigs = useMusician((s) => s.gigs);
  const recordOrder = useMusician((s) => s.recordMerchOrder);

  const [selectedGigId, setSelectedGigId] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<MerchPaymentMethod>("cash");
  const [cashTendered, setCashTendered] = useState<number | null>(null);
  const [soundOn, setSoundOn] = useState(true);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [justRang, setJustRang] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const activeProducts = useMemo(
    () => products.filter((p) => p.active).sort((a, b) => a.name.localeCompare(b.name)),
    [products],
  );

  const lines = useMemo(
    () =>
      Object.entries(cart)
        .filter(([, qty]) => qty > 0)
        .map(([productId, quantity]) => {
          const product = products.find((p) => p.id === productId);
          return product
            ? {
                productId,
                name: product.name,
                quantity,
                unitPrice: product.price,
                unitCost: product.unitCost,
              }
            : null;
        })
        .filter((item): item is NonNullable<typeof item> => item !== null),
    [cart, products],
  );

  const total = useMemo(
    () => Math.round(lines.reduce((sum, l) => sum + l.quantity * l.unitPrice, 0) * 100) / 100,
    [lines],
  );
  const changeDue =
    paymentMethod === "cash" && cashTendered !== null ? Math.max(0, cashTendered - total) : 0;

  if (!open) return null;

  function tapPad(productId: string, stockOnHand: number) {
    const current = cart[productId] ?? 0;
    if (current >= stockOnHand) {
      toast.error("No more stock on hand for this item.");
      return;
    }
    if (soundOn) playTactileTone(520, 0.04, "triangle");
    setCart((prev) => ({ ...prev, [productId]: current + 1 }));
    setCashTendered(null);
  }

  function decrementPad(productId: string) {
    const current = cart[productId] ?? 0;
    if (current <= 0) return;
    if (soundOn) playTactileTone(280, 0.035, "sine");
    setCart((prev) => {
      const next = { ...prev };
      if (current <= 1) delete next[productId];
      else next[productId] = current - 1;
      return next;
    });
    setCashTendered(null);
  }

  function ringSale() {
    if (lines.length === 0) return;
    try {
      recordOrder({
        channel: selectedGigId ? "show" : "table",
        date: new Date().toISOString().slice(0, 10),
        lines: lines.map((l) => ({
          productId: l.productId,
          quantity: l.quantity,
          unitPrice: l.unitPrice,
          unitCost: l.unitCost,
        })),
        discountAmount: 0,
        taxAmount: 0,
        processingFee: 0,
        paymentMethod,
        gigId: selectedGigId || undefined,
        notes: "Recorded via Live Merch Table POS",
      });
      if (soundOn) {
        playTactileTone(660, 0.06, "sine");
        window.setTimeout(() => playTactileTone(880, 0.09, "sine"), 65);
      }
      setCart({});
      setCashTendered(null);
      setJustRang(true);
      toast.success(`Sale rung · ${money(total)} (${paymentMethod})`);
      window.setTimeout(() => setJustRang(false), 1200);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not record sale.");
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Live Merch Table POS Mode"
      className="fixed inset-0 z-[80] flex flex-col bg-[#05080d] text-fg"
    >
      {/* Top POS Bar */}
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1B365D] bg-[#0B1524] px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div className="grid size-9 place-items-center rounded-lg bg-[#FF5A1F]/20 text-[#FF5A1F]">
            <ShoppingBag className="size-4" />
          </div>
          <div>
            <div className="font-display text-sm font-extrabold tracking-tight text-fg">
              LIVE MERCH TABLE POS
            </div>
            <div className="text-[11px] text-muted">Tap pads to add · links directly to tonight&apos;s show</div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Link sale to show"
            value={selectedGigId}
            onChange={(e) => setSelectedGigId(e.target.value)}
            className="min-h-10 rounded-lg border border-line-strong bg-bg px-3 text-xs font-semibold text-fg"
          >
            <option value="">General merch table</option>
            {gigs
              .filter((g) => g.status === "booked" || g.status === "hold" || g.status === "completed")
              .map((g) => (
                <option key={g.id} value={g.id}>
                  {g.venue || g.name} ({g.date || "TBD"})
                </option>
              ))}
          </select>
          <button
            type="button"
            onClick={() => setSoundOn((v) => !v)}
            aria-label={soundOn ? "Mute tactile clicks" : "Enable tactile clicks"}
            className="flex size-10 items-center justify-center rounded-lg border border-line-strong bg-surface text-muted hover:text-fg"
          >
            {soundOn ? <Volume2 className="size-4 text-live" /> : <VolumeX className="size-4" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-line-strong bg-surface-2 px-3 text-xs font-bold text-fg hover:border-[#FF5A1F]"
          >
            <X className="size-4" /> Exit POS
          </button>
        </div>
      </header>

      {/* Main Split: Tactile Pads + Tender Dock */}
      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-12">
        <div className="overflow-y-auto p-4 lg:col-span-8">
          {activeProducts.length === 0 ? (
            <div className="grid h-full place-items-center rounded-2xl border border-dashed border-line p-8 text-center">
              <div>
                <p className="font-display text-lg font-bold">No active merch items yet</p>
                <p className="mt-1 text-xs text-muted">
                  Add shirts, vinyl, or stickers on /merch to activate your live pad grid.
                </p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {activeProducts.map((product) => {
                const qty = cart[product.id] ?? 0;
                const soldOut = product.stockOnHand <= 0;
                const low = !soldOut && product.stockOnHand <= product.reorderAt;
                return (
                  <div
                    key={product.id}
                    className={cn(
                      "relative flex min-h-32 flex-col justify-between rounded-2xl border p-4 text-left transition-all select-none",
                      soldOut
                        ? "border-line/50 bg-surface/40 opacity-45"
                        : qty > 0
                          ? "border-[#FF5A1F] bg-[#0B1524] shadow-[0_0_24px_rgba(226,88,34,0.22)]"
                          : "border-[#1B365D] bg-[#0c1420] hover:border-[#FF5A1F]/70",
                    )}
                  >
                    <button
                      type="button"
                      disabled={soldOut}
                      onClick={() => tapPad(product.id, product.stockOnHand)}
                      className="flex flex-1 flex-col justify-between text-left"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-display text-sm font-extrabold leading-tight text-fg">
                            {product.name}
                          </span>
                          {qty > 0 ? (
                            <span className="tabular rounded-full bg-[#FF5A1F] px-2 py-0.5 text-xs font-black text-white">
                              ×{qty}
                            </span>
                          ) : null}
                        </div>
                        {product.size || product.color ? (
                          <div className="mt-1 text-[11px] text-muted">
                            {[product.size, product.color].filter(Boolean).join(" · ")}
                          </div>
                        ) : null}
                      </div>

                      <div className="mt-3 flex items-end justify-between gap-2">
                        <span className="tabular font-display text-2xl font-extrabold text-fg">
                          {money(product.price)}
                        </span>
                        <span
                          className={cn(
                            "tabular text-[10px] font-bold uppercase",
                            soldOut ? "text-danger" : low ? "text-warn" : "text-muted",
                          )}
                        >
                          {soldOut ? "Sold out" : `${product.stockOnHand - qty} left`}
                        </span>
                      </div>
                    </button>

                    {qty > 0 ? (
                      <button
                        type="button"
                        aria-label={`Remove one ${product.name}`}
                        onClick={() => decrementPad(product.id)}
                        className="mt-2 inline-flex min-h-8 w-full items-center justify-center gap-1 rounded-lg border border-line-strong bg-bg/80 text-[11px] font-semibold text-soft hover:border-danger hover:text-danger"
                      >
                        <Minus className="size-3" /> Remove 1
                      </button>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Tender & Ring Dock */}
        <aside className="flex flex-col justify-between border-t border-[#1B365D] bg-[#0B1524]/95 p-4 lg:col-span-4 lg:border-t-0 lg:border-l">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-muted">Current order</span>
              {lines.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setCart({});
                    setCashTendered(null);
                  }}
                  className="text-xs font-semibold text-danger hover:underline"
                >
                  Clear
                </button>
              ) : null}
            </div>

            {lines.length === 0 ? (
              <p className="rounded-xl border border-dashed border-line p-4 text-center text-xs text-muted">
                Tap any merch pad to start an order.
              </p>
            ) : (
              <div className="max-h-48 space-y-1.5 overflow-y-auto">
                {lines.map((line) => (
                  <div
                    key={line.productId}
                    className="flex items-center justify-between rounded-lg border border-line/70 bg-bg/70 px-3 py-2 text-xs"
                  >
                    <span className="truncate font-semibold text-fg">
                      {line.quantity}× {line.name}
                    </span>
                    <span className="tabular font-bold text-fg">
                      {money(line.quantity * line.unitPrice)}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-3 gap-1.5">
              {(["cash", "card", "digital"] as const).map((method) => (
                <button
                  key={method}
                  type="button"
                  aria-pressed={paymentMethod === method}
                  onClick={() => {
                    setPaymentMethod(method);
                    setCashTendered(null);
                  }}
                  className={cn(
                    "min-h-10 rounded-lg border text-xs font-bold uppercase",
                    paymentMethod === method
                      ? "border-[#FF5A1F] bg-[#FF5A1F]/20 text-[#ffb088]"
                      : "border-line bg-bg/60 text-muted hover:text-fg",
                  )}
                >
                  {method}
                </button>
              ))}
            </div>

            {paymentMethod === "cash" && total > 0 ? (
              <div className="space-y-2 rounded-xl border border-line bg-bg/70 p-3">
                <div className="text-[10px] font-bold uppercase tracking-wider text-muted">
                  Quick cash tender
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {[
                    { label: "Exact", val: total },
                    { label: "$20", val: 20 },
                    { label: "$40", val: 40 },
                    { label: "$50", val: 50 },
                    { label: "$100", val: 100 },
                  ].map((t) => (
                    <button
                      key={t.label}
                      type="button"
                      onClick={() => setCashTendered(t.val)}
                      className={cn(
                        "min-h-9 rounded-lg border text-[11px] font-bold tabular",
                        cashTendered === t.val
                          ? "border-live bg-live/20 text-live"
                          : "border-line bg-surface text-soft hover:border-live/50",
                      )}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
                {cashTendered !== null ? (
                  <div className="flex items-center justify-between border-t border-line/70 pt-2 text-xs">
                    <span className="text-muted">Change due</span>
                    <span className="tabular font-display text-lg font-extrabold text-live">
                      {money(changeDue)}
                    </span>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="mt-4 space-y-3 border-t border-[#1B365D] pt-4">
            <div className="flex items-baseline justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-muted">Total</span>
              <span className="tabular font-display text-3xl font-extrabold text-fg">
                {money(total)}
              </span>
            </div>
            <button
              type="button"
              disabled={lines.length === 0}
              onClick={ringSale}
              className={cn(
                "flex min-h-14 w-full items-center justify-center gap-2 rounded-xl text-base font-extrabold transition-all disabled:opacity-35",
                justRang
                  ? "bg-live text-[#05080d]"
                  : "bg-[#FF5A1F] text-white hover:bg-[#D35400]",
              )}
            >
              {justRang ? (
                <>
                  <Check className="size-5" /> Sale Recorded!
                </>
              ) : (
                <>Ring Sale · {money(total)}</>
              )}
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
