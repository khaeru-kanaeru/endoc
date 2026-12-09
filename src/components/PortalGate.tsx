import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, KeyRound } from 'lucide-react';

interface PortalGateProps {
  busy: boolean;
  errorMessage: string | null;
  onLoginWithCode: (code: string) => Promise<void>;
  onClearError?: () => void;
}

export function PortalGate({
  busy,
  errorMessage,
  onLoginWithCode,
  onClearError,
}: PortalGateProps) {
  const [digits, setDigits] = useState<string[]>(['', '', '', '', '', '']);
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    inputRefs.current[0]?.focus();
  }, []);

  const code = digits.join('');
  const isComplete = code.length === 6;

  const setCodeFromString = (raw: string) => {
    const clean = raw.replace(/\D/g, '').slice(0, 6);
    const next = ['', '', '', '', '', ''];
    for (let i = 0; i < clean.length; i++) {
      next[i] = clean[i];
    }
    setDigits(next);
    const focusIdx = Math.min(clean.length, 5);
    inputRefs.current[focusIdx]?.focus();
  };

  const handleDigitChange = (index: number, value: string) => {
    onClearError?.();
    const clean = value.replace(/\D/g, '');
    if (!clean) {
      const next = [...digits];
      next[index] = '';
      setDigits(next);
      return;
    }

    if (clean.length > 1) {
      setCodeFromString(clean);
      return;
    }

    const next = [...digits];
    next[index] = clean;
    setDigits(next);
    if (index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleDigitKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      onClearError?.();
      if (digits[index]) {
        const next = [...digits];
        next[index] = '';
        setDigits(next);
      } else if (index > 0) {
        const next = [...digits];
        next[index - 1] = '';
        setDigits(next);
        inputRefs.current[index - 1]?.focus();
      }
      e.preventDefault();
    } else if (e.key === 'ArrowLeft' && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text');
    if (pasted) {
      e.preventDefault();
      onClearError?.();
      setCodeFromString(pasted);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isComplete || busy) return;
    await onLoginWithCode(code);
  };

  return (
    <div className="min-h-screen app-canvas flex flex-col">
      {/* Top Frosted Pastel Glass Header Bar */}
      <header className="glass-subbar px-6 h-14 flex items-center">
        <div className="max-w-[1440px] w-full mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="text-base font-extrabold tracking-tight text-slate-900">
              NG-Flow
            </span>
            <span className="text-slate-300">/</span>
            <span className="text-xs font-medium text-slate-500">
              Dokumen Operasional Produksi &amp; Engineering
            </span>
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-md glass-panel rounded-2xl overflow-hidden shadow-lg">
          <form onSubmit={handleLoginSubmit} className="p-6 sm:p-7 space-y-5">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600">
                <KeyRound className="w-3.5 h-3.5 text-slate-700" />
                <span>Login Akses Sistem</span>
              </div>
              <h1 className="text-xl font-extrabold tracking-tight text-slate-900">
                Masukkan Kode Akses
              </h1>
              <p className="text-xs text-slate-500 leading-relaxed">
                Ketik 6 digit kode akses untuk masuk otomatis ke halaman sesuai departemen kode
                Anda.
              </p>
            </div>

            {/* Manual 6-Digit PIN Boxes */}
            <div className="grid grid-cols-6 gap-2">
              {digits.map((digit, idx) => (
                <input
                  key={idx}
                  ref={(el) => {
                    inputRefs.current[idx] = el;
                  }}
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={digit}
                  disabled={busy}
                  aria-label={`Digit ${idx + 1}`}
                  onChange={(e) => handleDigitChange(idx, e.target.value)}
                  onKeyDown={(e) => handleDigitKeyDown(idx, e)}
                  onPaste={handlePaste}
                  className="h-12 w-full text-center font-mono-tabular text-lg font-extrabold text-slate-900 bg-white/85 border border-slate-200/90 rounded-xl focus:outline-none focus:bg-white focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 transition-all shadow-2xs"
                />
              ))}
            </div>

            {errorMessage && (
              <div className="px-3.5 py-2.5 text-xs font-bold text-red-800 bg-red-50/90 border border-red-200 rounded-xl leading-relaxed">
                {errorMessage}
              </div>
            )}

            <button
              type="submit"
              disabled={!isComplete || busy}
              className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold rounded-xl cursor-pointer inline-flex items-center justify-center gap-2 disabled:opacity-50 transition-all shadow-sm"
            >
              <span>{busy ? 'Memverifikasi Kode...' : 'Masuk'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
