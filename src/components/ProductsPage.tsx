import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, ShoppingCart, Check } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { formatCurrency } from '../lib/format.ts';
import type { BankingProduct } from '../types/banking.ts';

interface ProductsPageProps {
  onCartUpdated: () => void;
  onOpenCart: () => void;
}

export const ProductsPage: React.FC<ProductsPageProps> = ({ onCartUpdated, onOpenCart }) => {
  const [products, setProducts] = useState<BankingProduct[]>([]);
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [selectedProduct, setSelectedProduct] = useState<BankingProduct | null>(null);
  const [applyingProduct, setApplyingProduct] = useState<BankingProduct | null>(null);

  const [nickname, setNickname] = useState('');
  const [initialDeposit, setInitialDeposit] = useState('250');
  const [appSuccessRef, setAppSuccessRef] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    apiFetch<{ products: BankingProduct[] }>('/products')
      .then((res) => setProducts(res.products))
      .finally(() => setLoading(false));
  }, []);

  const categories = ['All', 'Checking', 'Savings', 'Credit Cards', 'CDs', 'Wealth & Loans'];
  const filtered =
    categoryFilter === 'All'
      ? products
      : products.filter((p) => p.category === categoryFilter);

  const handleAddToCart = async (product: BankingProduct) => {
    try {
      await apiFetch('/cart', {
        method: 'POST',
        body: JSON.stringify({ productId: product.id }),
      });
      onCartUpdated();
      setToastMsg(`Added "${product.name}" to your demonstration product cart.`);
      setTimeout(() => setToastMsg(null), 3500);
    } catch {
      // handled
    }
  };

  const handleApplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!applyingProduct) return;
    try {
      const res = await apiFetch<{ referenceCode: string }>(`/products/${applyingProduct.id}/apply`, {
        method: 'POST',
        body: JSON.stringify({
          nickname: nickname.trim() || applyingProduct.name,
          initialDeposit: Number(initialDeposit || 0),
        }),
      });
      setAppSuccessRef(res.referenceCode);
    } catch {
      // handled
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-xl p-8 text-center text-sm text-gray-500 shadow-xs">
        Loading banking products catalog...
      </div>
    );
  }

  // Product Application Form View
  if (applyingProduct) {
    return (
      <div className="max-w-xl mx-auto space-y-4">
        <button
          type="button"
          onClick={() => {
            setApplyingProduct(null);
            setAppSuccessRef(null);
          }}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0167C2] hover:underline cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Products
        </button>

        <div className="bg-white rounded-xl shadow-[0_2px_12px_rgba(0,0,0,0.06)] overflow-hidden">
          <div className="bg-gradient-to-r from-[#8F1629] to-[#9E1B32] px-6 py-4 text-white">
            <p className="text-xs text-white/85">{applyingProduct.category} · Simulated Application</p>
            <h2 className="text-lg font-bold mt-0.5">{applyingProduct.name}</h2>
          </div>

          <div className="p-6">
            {appSuccessRef ? (
              <div className="text-center py-4 space-y-4">
                <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
                <div>
                  <h3 className="text-lg font-bold text-gray-900">Simulated Application Submitted</h3>
                  <p className="text-xs text-gray-500 mt-1">
                    Reference: <span className="font-mono font-bold text-gray-900">{appSuccessRef}</span>
                  </p>
                </div>
                <p className="text-xs text-gray-600">
                  Your demonstration application for {applyingProduct.name} has been saved.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setApplyingProduct(null);
                    setAppSuccessRef(null);
                  }}
                  className="px-5 py-2.5 rounded-lg bg-[#0167C2] hover:bg-[#00529B] text-white text-xs font-semibold cursor-pointer"
                >
                  Browse More Products
                </button>
              </div>
            ) : (
              <form onSubmit={handleApplySubmit} className="space-y-4">
                <div>
                  <label htmlFor="prod-nick" className="block text-xs font-bold text-gray-700 mb-1">
                    Preferred Account / Plan Label
                  </label>
                  <input
                    id="prod-nick"
                    type="text"
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    placeholder={applyingProduct.name}
                    className="w-full px-3.5 py-2.5 text-sm border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="prod-dep" className="block text-xs font-bold text-gray-700 mb-1">
                    Estimated Simulated Funding Amount (USD)
                  </label>
                  <input
                    id="prod-dep"
                    type="number"
                    min="0"
                    max="100000"
                    step="0.01"
                    value={initialDeposit}
                    onChange={(e) => setInitialDeposit(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm font-mono border border-gray-300 rounded-lg"
                  />
                </div>
                <p className="text-[11px] text-gray-500">
                  Eligibility: {applyingProduct.eligibility} (Demonstration application only — no credit pull).
                </p>
                <div className="flex items-center gap-3 pt-2">
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-lg bg-[#0167C2] hover:bg-[#00529B] text-white text-xs font-semibold cursor-pointer"
                  >
                    Submit Simulated Application
                  </button>
                  <button
                    type="button"
                    onClick={() => setApplyingProduct(null)}
                    className="px-4 py-2.5 rounded-lg border border-gray-300 text-xs font-semibold text-gray-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Product Details Page View ("Learn More")
  if (selectedProduct) {
    return (
      <div className="max-w-3xl mx-auto space-y-4">
        <button
          type="button"
          onClick={() => setSelectedProduct(null)}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0167C2] hover:underline cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Products Catalog
        </button>

        <div className="bg-white rounded-xl shadow-[0_2px_12px_rgba(0,0,0,0.06)] overflow-hidden">
          <div className="bg-gradient-to-r from-[#011D5B] to-[#012169] px-6 py-5 text-white">
            <p className="text-xs text-blue-200">{selectedProduct.category} · {selectedProduct.rateLabel}</p>
            <h2 className="text-2xl font-bold mt-1">{selectedProduct.name}</h2>
            <p className="text-sm text-blue-100 mt-1">{selectedProduct.tagline}</p>
          </div>

          <div className="p-6 space-y-6">
            <p className="text-sm text-gray-700 leading-relaxed">{selectedProduct.description}</p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <h3 className="text-sm font-bold text-gray-900 mb-2">Key Benefits</h3>
                <ul className="space-y-2">
                  {selectedProduct.benefits.map((b, i) => (
                    <li key={i} className="text-xs text-gray-700 flex items-start gap-2">
                      <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="text-sm font-bold text-gray-900 mb-2">Included Features</h3>
                <ul className="space-y-2">
                  {selectedProduct.features.map((f, i) => (
                    <li key={i} className="text-xs text-gray-700 flex items-start gap-2">
                      <Check className="w-4 h-4 text-[#0167C2] shrink-0" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="bg-gray-50 rounded-xl p-4 border border-gray-200 text-xs space-y-1">
              <p><strong className="text-gray-900">Rate / Terms:</strong> {selectedProduct.rateLabel}</p>
              <p><strong className="text-gray-900">Fee Schedule:</strong> {selectedProduct.annualFee}</p>
              <p><strong className="text-gray-900">Eligibility:</strong> {selectedProduct.eligibility}</p>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => {
                  setApplyingProduct(selectedProduct);
                  setNickname(selectedProduct.name);
                  setSelectedProduct(null);
                }}
                className="px-5 py-2.5 rounded-lg bg-[#0167C2] hover:bg-[#00529B] text-white text-xs font-semibold cursor-pointer"
              >
                Apply Now (Simulated)
              </button>
              <button
                type="button"
                onClick={() => handleAddToCart(selectedProduct)}
                className="px-4 py-2.5 rounded-lg border border-gray-300 hover:bg-gray-50 text-gray-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ShoppingCart className="w-4 h-4" /> Add to Application Cart
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl shadow-[0_2px_10px_rgba(0,0,0,0.06)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-gray-900">Meridian Crest Banking Products</h2>
            <p className="text-xs text-gray-500">
              Explore fictional checking, savings, credit cards, CDs, and service bundles
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenCart}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#EFF5FC] hover:bg-[#DCE9F8] text-[#0167C2] text-xs font-semibold cursor-pointer"
          >
            <ShoppingCart className="w-4 h-4" /> View Cart
          </button>
        </div>

        {toastMsg && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg px-3.5 py-2.5 text-xs flex items-center justify-between">
            <span>{toastMsg}</span>
            <button type="button" onClick={onOpenCart} className="font-bold underline cursor-pointer">
              Open Cart
            </button>
          </div>
        )}

        <div className="flex flex-wrap gap-1.5">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                categoryFilter === cat
                  ? 'bg-[#9E1B32] text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((product) => (
          <article
            key={product.id}
            className="bg-white rounded-xl shadow-[0_2px_10px_rgba(0,0,0,0.06)] flex flex-col justify-between overflow-hidden"
          >
            <div>
              <div className="bg-gradient-to-r from-[#8F1629] to-[#9E1B32] px-5 py-3 text-white flex items-center justify-between">
                <span className="text-xs font-semibold text-white/90">{product.category}</span>
                <span className="text-xs font-bold">{product.rateLabel}</span>
              </div>
              <div className="p-5 space-y-3">
                <div>
                  <h3 className="text-base font-bold text-gray-900">{product.name}</h3>
                  <p className="text-xs text-gray-600 mt-1">{product.tagline}</p>
                </div>
                <p className="text-xs text-gray-500 leading-relaxed line-clamp-3">
                  {product.description}
                </p>
                <div className="text-[11px] text-gray-600 pt-1 border-t border-gray-100 flex items-center justify-between">
                  <span>Fee: {product.annualFee}</span>
                  {product.cartPrice > 0 && (
                    <span className="font-semibold text-gray-900 tabular-nums">
                      Setup/Plan: {formatCurrency(product.cartPrice)}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="px-5 py-3.5 bg-gray-50 border-t border-gray-100 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setSelectedProduct(product)}
                className="text-xs font-semibold text-[#0167C2] hover:underline cursor-pointer"
              >
                Learn More
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleAddToCart(product)}
                  title="Add to Cart"
                  className="px-3 py-1.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-100 text-xs font-semibold text-gray-800 cursor-pointer"
                >
                  + Cart
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setApplyingProduct(product);
                    setNickname(product.name);
                  }}
                  className="px-3.5 py-1.5 rounded-lg bg-[#0167C2] hover:bg-[#00529B] text-white text-xs font-semibold cursor-pointer"
                >
                  Apply
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
};
