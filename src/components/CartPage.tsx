import React, { useEffect, useState } from 'react';
import { ShoppingCart, Trash2, Plus, Minus, CheckCircle2, ArrowLeft } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { formatCurrency } from '../lib/format.ts';
import type { CartItem } from '../types/banking.ts';

interface CartPageProps {
  onContinueShopping: () => void;
  onCartUpdated: () => void;
}

export const CartPage: React.FC<CartPageProps> = ({ onContinueShopping, onCartUpdated }) => {
  const [items, setItems] = useState<CartItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadCart = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ items: CartItem[] }>('/cart');
      setItems(res.items);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCart();
  }, []);

  const updateQty = async (id: number, nextQty: number) => {
    if (nextQty < 1 || nextQty > 10) return;
    await apiFetch(`/cart/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ quantity: nextQty }),
    });
    await loadCart();
    onCartUpdated();
  };

  const removeItem = async (id: number) => {
    await apiFetch(`/cart/${id}`, { method: 'DELETE' });
    await loadCart();
    onCartUpdated();
  };

  const handleCheckout = async () => {
    setSubmitting(true);
    try {
      const res = await apiFetch<{ referenceCode: string }>('/cart/checkout', { method: 'POST' });
      setSubmittedRef(res.referenceCode);
      await loadCart();
      onCartUpdated();
    } finally {
      setSubmitting(false);
    }
  };

  const total = items.reduce((sum, item) => sum + item.product.cartPrice * item.quantity, 0);

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <button
        type="button"
        onClick={onContinueShopping}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0167C2] hover:underline cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" /> Continue Shopping Products
      </button>

      <div className="bg-white rounded-xl shadow-[0_2px_12px_rgba(0,0,0,0.06)] overflow-hidden">
        <div className="bg-gradient-to-r from-[#8F1629] to-[#9E1B32] px-5 py-4 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShoppingCart className="w-5 h-5" />
            <div>
              <h2 className="text-lg font-bold">Product Application Cart</h2>
              <p className="text-xs text-white/85">Simulated banking product &amp; service bundle</p>
            </div>
          </div>
          <span className="text-xs font-semibold tabular-nums">
            {items.reduce((s, i) => s + i.quantity, 0)} item(s)
          </span>
        </div>

        <div className="p-5">
          {submittedRef && (
            <div className="mb-4 bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex items-start gap-3">
              <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
              <div className="text-xs text-emerald-900">
                <p className="font-bold text-sm">Simulated Applications Submitted</p>
                <p className="mt-1">
                  Reference: <span className="font-mono font-bold">{submittedRef}</span>. No real financial purchase or credit check occurred.
                </p>
              </div>
            </div>
          )}

          {loading ? (
            <p className="text-sm text-gray-500 text-center py-8">Loading cart...</p>
          ) : items.length === 0 ? (
            <div className="text-center py-10 space-y-3">
              <p className="text-sm text-gray-600">Your demonstration product cart is empty.</p>
              <button
                type="button"
                onClick={onContinueShopping}
                className="px-5 py-2.5 rounded-lg bg-[#0167C2] hover:bg-[#00529B] text-white text-xs font-semibold cursor-pointer"
              >
                Browse Banking Products
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="divide-y divide-gray-200 border border-gray-200 rounded-xl overflow-hidden">
                {items.map((item) => {
                  const subtotal = item.product.cartPrice * item.quantity;
                  return (
                    <div key={item.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-[#9E1B32]">{item.product.category}</p>
                        <h3 className="text-sm font-bold text-gray-900">{item.product.name}</h3>
                        <p className="text-xs text-gray-500 mt-0.5">{item.product.description}</p>
                        <p className="text-xs text-gray-600 mt-1 tabular-nums">
                          Unit Funding / Fee: {formatCurrency(item.product.cartPrice)}
                        </p>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                        <div className="flex items-center border border-gray-300 rounded-lg">
                          <button
                            type="button"
                            onClick={() => updateQty(item.id, item.quantity - 1)}
                            disabled={item.quantity <= 1}
                            aria-label="Decrease quantity"
                            className="p-2 text-gray-600 hover:bg-gray-100 disabled:opacity-40 cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="px-3 text-xs font-bold tabular-nums">{item.quantity}</span>
                          <button
                            type="button"
                            onClick={() => updateQty(item.id, item.quantity + 1)}
                            disabled={item.quantity >= 10}
                            aria-label="Increase quantity"
                            className="p-2 text-gray-600 hover:bg-gray-100 disabled:opacity-40 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="text-right min-w-[78px]">
                          <p className="text-sm font-bold tabular-nums text-gray-900">
                            {formatCurrency(subtotal)}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => removeItem(item.id)}
                          aria-label={`Remove ${item.product.name}`}
                          className="p-2 text-gray-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="bg-gray-50 rounded-xl p-4 border border-gray-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <p className="text-xs text-gray-500">Estimated Simulated Bundle Total</p>
                  <p className="text-xl font-bold tabular-nums text-black">{formatCurrency(total)}</p>
                  <p className="text-[11px] text-gray-500 mt-0.5">
                    Demonstration application workflow only — no real charges apply.
                  </p>
                </div>
                <div className="flex items-center gap-3 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={onContinueShopping}
                    className="flex-1 sm:flex-initial px-4 py-2.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-100 text-xs font-semibold text-gray-700 cursor-pointer"
                  >
                    Continue Shopping
                  </button>
                  <button
                    type="button"
                    onClick={handleCheckout}
                    disabled={submitting}
                    className="flex-1 sm:flex-initial px-5 py-2.5 rounded-lg bg-[#0167C2] hover:bg-[#00529B] text-white text-xs font-semibold cursor-pointer"
                  >
                    {submitting ? 'Submitting...' : 'Submit Applications'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
