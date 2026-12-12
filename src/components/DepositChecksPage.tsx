import React, { useEffect, useRef, useState } from 'react';
import { Camera, Upload, RotateCcw, CheckCircle2, AlertCircle, History } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { createSampleCheckDataUri, formatCurrency, formatDateTime } from '../lib/format.ts';
import type { BankAccount, CheckDeposit } from '../types/banking.ts';

interface DepositChecksPageProps {
  accounts: BankAccount[];
  onBalancesUpdated: () => void;
}

export const DepositChecksPage: React.FC<DepositChecksPageProps> = ({
  accounts,
  onBalancesUpdated,
}) => {
  const depositAccounts = accounts.filter((a) => a.accountType !== 'Credit Card');
  const [accountId, setAccountId] = useState('');
  const [amount, setAmount] = useState('');
  const [checkNumber, setCheckNumber] = useState('1088');
  const [frontImage, setFrontImage] = useState<string>('');
  const [backImage, setBackImage] = useState<string>('');
  const [step, setStep] = useState<'form' | 'review' | 'done'>('form');
  const [confirmed, setConfirmed] = useState<any>(null);
  const [history, setHistory] = useState<CheckDeposit[]>([]);
  const [viewMode, setViewMode] = useState<'deposit' | 'history'>('deposit');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const frontInputRef = useRef<HTMLInputElement>(null);
  const backInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (depositAccounts.length > 0 && !accountId) {
      const chk = depositAccounts.find((a) => a.accountType === 'Checking') || depositAccounts[0];
      setAccountId(String(chk.id));
    }
  }, [depositAccounts, accountId]);

  const loadHistory = async () => {
    try {
      const res = await apiFetch<{ deposits: CheckDeposit[] }>('/check-deposits');
      setHistory(res.deposits);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadHistory();
  }, []);

  const handleFileChange = (side: 'front' | 'back', file: File | undefined) => {
    if (!file) return;
    setError(null);
    if (!['image/png', 'image/jpeg', 'image/jpg', 'image/webp'].includes(file.type)) {
      setError('Please upload a PNG, JPEG, or WebP check image.');
      return;
    }
    if (file.size > 2_000_000) {
      setError('Check image file size must be 2 MB or smaller.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (side === 'front') setFrontImage(result);
      else setBackImage(result);
    };
    reader.readAsDataURL(file);
  };

  const handleReview = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const num = Number(amount);
    if (!accountId) {
      setError('Please choose a destination account.');
      return;
    }
    if (!Number.isFinite(num) || num <= 0 || num > 50000) {
      setError('Enter a valid simulated deposit amount between $0.01 and $50,000.00.');
      return;
    }
    if (!frontImage) {
      setError('Please upload or capture the front-of-check image.');
      return;
    }
    if (!backImage) {
      setError('Please upload or capture the back-of-check image.');
      return;
    }
    setStep('review');
  };

  const handleConfirm = async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ deposit: any }>('/check-deposits', {
        method: 'POST',
        body: JSON.stringify({
          accountId: Number(accountId),
          amount: Number(amount),
          checkNumber: checkNumber.trim(),
          frontImageData: frontImage,
          backImageData: backImage,
        }),
      });
      setConfirmed(res.deposit);
      setStep('done');
      await loadHistory();
      onBalancesUpdated();
    } catch (err: any) {
      setError(err?.message || 'Unable to process simulated check deposit.');
    } finally {
      setLoading(false);
    }
  };

  const selectedAccount = depositAccounts.find((a) => String(a.id) === accountId);

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl shadow-[0_2px_12px_rgba(0,0,0,0.06)] overflow-hidden">
        <div className="bg-gradient-to-r from-[#8F1629] via-[#9E1B32] to-[#B0223B] px-5 py-4 text-white flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold">Mobile Check Deposit (Simulated)</h2>
            <p className="text-xs text-white/85 mt-0.5">
              Upload front and back check images for simulated demonstration clearing
            </p>
          </div>
          <div className="flex gap-1.5 bg-black/15 p-1 rounded-lg">
            <button
              type="button"
              onClick={() => setViewMode('deposit')}
              className={`px-3 py-1 text-xs font-semibold rounded-md cursor-pointer ${
                viewMode === 'deposit' ? 'bg-white text-[#9E1B32]' : 'text-white/90'
              }`}
            >
              New Deposit
            </button>
            <button
              type="button"
              onClick={() => setViewMode('history')}
              className={`px-3 py-1 text-xs font-semibold rounded-md cursor-pointer flex items-center gap-1 ${
                viewMode === 'history' ? 'bg-white text-[#9E1B32]' : 'text-white/90'
              }`}
            >
              <History className="w-3.5 h-3.5" /> History ({history.length})
            </button>
          </div>
        </div>

        <div className="p-5">
          {error && (
            <div className="mb-4 bg-red-50 border border-red-200 text-red-800 rounded-lg px-3.5 py-2.5 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {viewMode === 'deposit' && (
            <>
              {step === 'form' && (
                <form onSubmit={handleReview} className="space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label htmlFor="cd-acc" className="block text-xs font-bold text-gray-700 mb-1">
                        Deposit To Account
                      </label>
                      <select
                        id="cd-acc"
                        value={accountId}
                        onChange={(e) => setAccountId(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm border border-gray-300 rounded-lg bg-white"
                      >
                        {depositAccounts.map((acc) => (
                          <option key={acc.id} value={acc.id}>
                            {acc.nickname} ({formatCurrency(acc.availableBalance)})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="cd-amt" className="block text-xs font-bold text-gray-700 mb-1">
                        Check Amount (USD)
                      </label>
                      <input
                        id="cd-amt"
                        type="number"
                        min="0.01"
                        max="50000"
                        step="0.01"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        placeholder="250.00"
                        className="w-full px-3.5 py-2.5 text-sm font-mono border border-gray-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label htmlFor="cd-num" className="block text-xs font-bold text-gray-700 mb-1">
                        Check Number
                      </label>
                      <input
                        id="cd-num"
                        type="text"
                        value={checkNumber}
                        onChange={(e) => setCheckNumber(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm font-mono border border-gray-300 rounded-lg"
                      />
                    </div>
                  </div>

                  {/* Check Images Upload + Preview */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Front */}
                    <div className="border border-gray-200 rounded-xl p-4 bg-gray-50 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-gray-800">Front of Check</span>
                        <button
                          type="button"
                          onClick={() => setFrontImage(createSampleCheckDataUri('front', amount || '250.00'))}
                          className="text-[11px] font-semibold text-[#0167C2] hover:underline cursor-pointer"
                        >
                          Use Sample Demo Check
                        </button>
                      </div>
                      <input
                        ref={frontInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={(e) => handleFileChange('front', e.target.files?.[0])}
                        className="hidden"
                      />
                      {frontImage ? (
                        <div className="space-y-2">
                          <img
                            src={frontImage}
                            alt="Front of simulated check preview"
                            className="w-full h-40 object-contain bg-white rounded-lg border border-gray-200"
                          />
                          <button
                            type="button"
                            onClick={() => frontInputRef.current?.click()}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0167C2] hover:underline cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" /> Retake / Replace Front Image
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => frontInputRef.current?.click()}
                          className="w-full h-40 border-2 border-dashed border-gray-300 hover:border-[#0167C2] rounded-lg bg-white flex flex-col items-center justify-center gap-2 text-gray-500 hover:text-[#0167C2] transition-colors cursor-pointer"
                        >
                          <Upload className="w-6 h-6" />
                          <span className="text-xs font-semibold">Upload Front of Check</span>
                          <span className="text-[11px] text-gray-400">PNG, JPG, or WebP</span>
                        </button>
                      )}
                    </div>

                    {/* Back */}
                    <div className="border border-gray-200 rounded-xl p-4 bg-gray-50 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-gray-800">Back of Check (Endorsed)</span>
                        <button
                          type="button"
                          onClick={() => setBackImage(createSampleCheckDataUri('back', amount || '250.00'))}
                          className="text-[11px] font-semibold text-[#0167C2] hover:underline cursor-pointer"
                        >
                          Use Sample Demo Check
                        </button>
                      </div>
                      <input
                        ref={backInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={(e) => handleFileChange('back', e.target.files?.[0])}
                        className="hidden"
                      />
                      {backImage ? (
                        <div className="space-y-2">
                          <img
                            src={backImage}
                            alt="Back of simulated check preview"
                            className="w-full h-40 object-contain bg-white rounded-lg border border-gray-200"
                          />
                          <button
                            type="button"
                            onClick={() => backInputRef.current?.click()}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0167C2] hover:underline cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" /> Retake / Replace Back Image
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => backInputRef.current?.click()}
                          className="w-full h-40 border-2 border-dashed border-gray-300 hover:border-[#0167C2] rounded-lg bg-white flex flex-col items-center justify-center gap-2 text-gray-500 hover:text-[#0167C2] transition-colors cursor-pointer"
                        >
                          <Camera className="w-6 h-6" />
                          <span className="text-xs font-semibold">Upload Back of Check</span>
                          <span className="text-[11px] text-gray-400">PNG, JPG, or WebP</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <p className="text-[11px] text-gray-500">
                    All check deposits are strictly simulated for demonstration purposes and do not process real checks or clear real funds.
                  </p>

                  <div className="flex items-center gap-3">
                    <button
                      type="submit"
                      className="px-5 py-2.5 rounded-lg bg-[#0167C2] hover:bg-[#00529B] text-white text-xs font-semibold cursor-pointer"
                    >
                      Review Simulated Deposit
                    </button>
                  </div>
                </form>
              )}

              {step === 'review' && (
                <div className="space-y-4 max-w-2xl">
                  <h3 className="text-base font-bold text-gray-900">Review Simulated Check Deposit</h3>
                  <div className="bg-gray-50 rounded-xl p-4 space-y-2 text-sm border border-gray-200">
                    <div className="flex justify-between">
                      <span className="text-gray-500">Deposit Account</span>
                      <span className="font-semibold text-gray-900">{selectedAccount?.nickname}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-500">Check Number</span>
                      <span className="font-mono text-gray-900">#{checkNumber || '1088'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-500">Deposit Amount</span>
                      <span className="font-bold text-lg tabular-nums text-black">{formatCurrency(Number(amount))}</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <img src={frontImage} alt="Check front review" className="w-full h-32 object-contain bg-gray-50 border border-gray-200 rounded-lg" />
                    <img src={backImage} alt="Check back review" className="w-full h-32 object-contain bg-gray-50 border border-gray-200 rounded-lg" />
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={handleConfirm}
                      disabled={loading}
                      className="px-5 py-2.5 rounded-lg bg-[#0167C2] hover:bg-[#00529B] text-white text-xs font-semibold cursor-pointer"
                    >
                      {loading ? 'Submitting Deposit...' : 'Confirm Simulated Deposit'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setStep('form')}
                      className="px-4 py-2.5 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 text-xs font-semibold cursor-pointer"
                    >
                      Edit
                    </button>
                  </div>
                </div>
              )}

              {step === 'done' && confirmed && (
                <div className="max-w-lg py-4 space-y-4">
                  <div className="flex items-center gap-3">
                    <CheckCircle2 className="w-10 h-10 text-emerald-600 shrink-0" />
                    <div>
                      <h3 className="text-base font-bold text-gray-900">Simulated Check Deposit Accepted</h3>
                      <p className="text-xs text-gray-500">
                        Reference: <span className="font-mono font-semibold text-gray-800">{confirmed.referenceCode}</span>
                      </p>
                    </div>
                  </div>
                  <div className="bg-gray-50 rounded-xl p-4 text-xs space-y-1.5 border border-gray-200">
                    <p><span className="text-gray-500">Account:</span> <strong>{confirmed.accountName}</strong></p>
                    <p><span className="text-gray-500">Amount Credited (Simulated):</span> <strong className="tabular-nums">{formatCurrency(confirmed.amount)}</strong></p>
                    <p><span className="text-gray-500">Check #:</span> <strong>{confirmed.checkNumber}</strong></p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setStep('form');
                      setAmount('');
                      setFrontImage('');
                      setBackImage('');
                      setConfirmed(null);
                    }}
                    className="px-5 py-2.5 rounded-lg bg-[#0167C2] hover:bg-[#00529B] text-white text-xs font-semibold cursor-pointer"
                  >
                    Deposit Another Simulated Check
                  </button>
                </div>
              )}
            </>
          )}

          {viewMode === 'history' && (
            <div className="divide-y divide-gray-200 border border-gray-200 rounded-xl overflow-hidden">
              {history.map((d) => (
                <div key={d.id} className="p-4 flex flex-wrap items-center justify-between gap-4 bg-white">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={d.frontImageData}
                      alt={`Check #${d.checkNumber}`}
                      className="w-16 h-10 object-cover rounded border border-gray-200 shrink-0 bg-gray-50"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-gray-900">
                        Check #{d.checkNumber} → {d.accountName}
                      </p>
                      <p className="text-xs text-gray-500">
                        {formatDateTime(d.createdAt)} · <span className="font-mono">{d.referenceCode}</span>
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-bold tabular-nums text-emerald-700">
                      +{formatCurrency(d.amount)}
                    </p>
                    <p className="text-[11px] text-gray-600">{d.status}</p>
                  </div>
                </div>
              ))}
              {history.length === 0 && (
                <p className="p-8 text-xs text-gray-500 text-center">No simulated check deposits submitted yet.</p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
