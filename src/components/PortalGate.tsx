import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
  Loader2,
  RotateCcw,
} from 'lucide-react';
import resolveWordmarkImg from '../assets/resolve-wordmark.png';
import { AppTheme } from '../utils/theme';
import { ThemeSwitcher } from './ThemeSwitcher';

interface PortalGateProps {
  busy: boolean;
  errorMessage: string | null;
  theme: AppTheme;
  onChangeTheme: (theme: AppTheme) => void;
  onLoginWithCode: (code: string) => Promise<void>;
  onClearError?: () => void;
}

export function PortalGate({
  busy,
  errorMessage,
  theme,
  onChangeTheme,
  onLoginWithCode,
  onClearError,
}: PortalGateProps) {
  const [digits, setDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [masked, setMasked] = useState(false);
  const [focusedIndex, setFocusedIndex] = useState<number | null>(0);
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    inputRefs.current[0]?.focus();
  }, []);

  const code = digits.join('');
  const filledCount = digits.filter(Boolean).length;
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

  const handleClearDigits = () => {
    onClearError?.();
    setDigits(['', '', '', '', '', '']);
    inputRefs.current[0]?.focus();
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
      e.preventDefault();
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      e.preventDefault();
      inputRefs.current[index + 1]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      inputRefs.current[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      inputRefs.current[5]?.focus();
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

  const renderDigitBox = (idx: number) => {
    const hasValue = Boolean(digits[idx]);
    const isFocused = focusedIndex === idx;

    return (
      <input
        key={idx}
        ref={(el) => {
          inputRefs.current[idx] = el;
        }}
        type={masked ? 'password' : 'text'}
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="one-time-code"
        maxLength={6}
        value={digits[idx]}
        disabled={busy}
        aria-label={`Digit ${idx + 1} dari 6`}
        onFocus={() => setFocusedIndex(idx)}
        onBlur={() => setFocusedIndex((curr) => (curr === idx ? null : curr))}
        onChange={(e) => handleDigitChange(idx, e.target.value)}
        onKeyDown={(e) => handleDigitKeyDown(idx, e)}
        onPaste={handlePaste}
        className={`h-12 sm:h-14 w-full text-center font-mono-tabular text-lg sm:text-xl font-bold rounded-lg border transition-all duration-150 focus:outline-none ${
          errorMessage
            ? 'bg-red-50 border-[#DC2626] text-[#991B1B] ring-2 ring-[#DC2626]/15'
            : isFocused
              ? 'bg-white border-[#1D6BFF] text-[#0B162C] ring-3 ring-[#1D6BFF]/18'
              : hasValue
                ? 'bg-white border-[#0B162C]/35 text-[#0B162C]'
                : 'bg-[#F8FAFD] border-[#D8E2F0] text-[#0B162C] hover:border-[#94A9C8]'
        }`}
      />
    );
  };

  return (
    <div className="min-h-screen app-canvas flex flex-col relative overflow-x-hidden">
      {/* Subtle Logo-Matched Ambient Cyan/Azure Top Wash */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-[360px] bg-[radial-gradient(ellipse_70%_55%_at_50%_-10%,rgba(29,107,255,0.11),rgba(0,198,255,0.05)_48%,transparent_75%)]"
      />

      {/* Precision RESOLVE Brand Accent Line */}
      <div className="h-[3px] w-full endoc-gradient-bar shrink-0 relative z-20" aria-hidden="true" />

      {/* Header */}
      <header className="bg-white/90 backdrop-blur-md border-b border-[#D8E2F0] px-4 sm:px-10 h-14 sm:h-16 flex items-center shrink-0 relative z-20">
        <div className="max-w-[1200px] w-full mx-auto flex items-center justify-between gap-3 sm:gap-6">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <img
              src={resolveWordmarkImg}
              alt="RESOLVE"
              className="h-5 sm:h-7 w-auto object-contain shrink-0 select-none"
            />
            <span className="hidden xs:inline sm:inline h-4 w-px bg-[#D8E2F0] shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline text-xs sm:text-sm font-medium text-[#3B4B68] truncate">
              Report &amp; Engineering Solution Verification
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="hidden md:flex items-center gap-3 text-xs font-semibold text-[#64748B] whitespace-nowrap">
              <span className="text-[#EA580C]">Customer</span>
              <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
              <span className="text-[#1D6BFF]">Admin ENG</span>
              <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
              <span className="text-[#0B162C]">PIC ENG</span>
              <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
              <span className="text-[#0F766E]">Manager</span>
            </div>
            <ThemeSwitcher theme={theme} onChangeTheme={onChangeTheme} compact />
          </div>
        </div>
      </header>

      {/* Main Layout */}
      <main className="flex-1 flex items-center justify-center px-4 sm:px-10 py-6 sm:py-10 lg:py-16 pb-safe relative z-10">
        <div className="max-w-[1200px] w-full grid grid-cols-1 lg:grid-cols-12 gap-7 sm:gap-10 lg:gap-16 items-center">
          {/* Left Column: Hero RESOLVE Wordmark, Headline & Role Overview (desktop) */}
          <section className="lg:col-span-7 space-y-6 sm:space-y-8">
            <div className="space-y-3 sm:space-y-4">
              <div className="space-y-1.5 sm:space-y-2">
                <img
                  src={resolveWordmarkImg}
                  alt="RESOLVE"
                  className="resolve-hero-wordmark h-10 sm:h-16 lg:h-[4.5rem] w-auto max-w-full object-contain select-none"
                />
                <p className="text-[0.68rem] sm:text-sm font-semibold tracking-[0.08em] uppercase text-[#3B4B68]">
                  Report &amp; Engineering Solution Verification
                </p>
              </div>

              <h1
                className="font-display text-2xl sm:text-4xl lg:text-[2.85rem] font-bold text-[#0B162C] leading-[1.15] tracking-tight"
                style={{ textWrap: 'balance' }}
              >
                Satu ruang kerja presisi untuk{' '}
                <span className="endoc-gradient-text">laporan &amp; validasi</span> temuan NG.
              </h1>
            </div>

            {/* Clean 4-Role Overview — Desktop placement inside left column */}
            <div className="hidden lg:grid border-t border-[#D8E2F0] pt-6 grid-cols-4 gap-y-6 gap-x-0 divide-x divide-[#D8E2F0]">
              <div className="pr-4 space-y-1.5">
                <div className="font-mono-tabular text-xs font-bold text-[#EA580C]">01</div>
                <div className="font-display text-sm font-bold text-[#0B162C]">
                  Customer
                </div>
                <p className="text-xs text-[#64748B] leading-relaxed">
                  Laporkan temuan NG baru, balas klarifikasi, dan pantau hasil validasi departemen.
                </p>
              </div>

              <div className="px-4 space-y-1.5">
                <div className="font-mono-tabular text-xs font-bold text-[#1D6BFF]">02</div>
                <div className="font-display text-sm font-bold text-[#0B162C]">Admin ENG</div>
                <p className="text-xs text-[#64748B] leading-relaxed">
                  Validasi laporan lintas departemen, tetapkan section terdampak, dan kelola PIC ENG.
                </p>
              </div>

              <div className="px-4 space-y-1.5">
                <div className="font-mono-tabular text-xs font-bold text-[#4338CA]">03</div>
                <div className="font-display text-sm font-bold text-[#0B162C]">PIC ENG</div>
                <p className="text-xs text-[#64748B] leading-relaxed">
                  Tangani perbaikan dokumen per modul section dan perbarui status pengerjaan.
                </p>
              </div>

              <div className="pl-4 space-y-1.5">
                <div className="font-mono-tabular text-xs font-bold text-[#0F766E]">04</div>
                <div className="font-display text-sm font-bold text-[#0B162C]">Manager</div>
                <p className="text-xs text-[#64748B] leading-relaxed">
                  Akses read-only Monitoring Section dan Dashboard performa ENG lintas departemen.
                </p>
              </div>
            </div>
          </section>

          {/* Right Column: Dominant Focal Anchor — Precision RESOLVE Access Card */}
          <section className="lg:col-span-5 flex justify-center lg:justify-end">
            <div className="w-full max-w-[440px] endoc-modal-frame rounded-xl overflow-hidden">
              {/* Signature Logo Gradient Accent Strip */}
              <div className="h-[3px] w-full endoc-gradient-bar" aria-hidden="true" />

              {/* Midnight Navy Header Bar */}
              <div className="bg-[#0B162C] text-white px-5 sm:px-7 py-3 sm:py-3.5 flex items-center justify-between gap-3">
                <span className="text-xs font-semibold tracking-wide text-white/95">
                  Akses Portal
                </span>
                <span className="font-mono-tabular text-xs font-semibold text-[#7DD3FC]">
                  {filledCount}/6 digit
                </span>
              </div>

              <form onSubmit={handleLoginSubmit} className="p-5 sm:p-8 space-y-5 sm:space-y-6 bg-white">
                <div className="space-y-1">
                  <h2 className="font-display text-xl sm:text-2xl font-bold text-[#0B162C] leading-tight">
                    Masukkan Kode Akses
                  </h2>
                  <p className="text-xs sm:text-[13px] text-[#64748B] leading-relaxed">
                    Masukkan 6 digit kode peran Customer, Admin ENG, PIC ENG, atau Manager.
                  </p>
                </div>

                {/* 3-3 Grouped 6-Digit PIN Boxes */}
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <div className="grid grid-cols-3 gap-2 flex-1">
                      {renderDigitBox(0)}
                      {renderDigitBox(1)}
                      {renderDigitBox(2)}
                    </div>
                    <span
                      className="text-[#94A3B8] font-mono-tabular text-lg select-none px-0.5"
                      aria-hidden="true"
                    >
                      -
                    </span>
                    <div className="grid grid-cols-3 gap-2 flex-1">
                      {renderDigitBox(3)}
                      {renderDigitBox(4)}
                      {renderDigitBox(5)}
                    </div>
                  </div>

                  {/* Functional Utility Row */}
                  <div className="flex items-center justify-between gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => setMasked((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64748B] hover:text-[#0B162C] transition-colors cursor-pointer py-1"
                    >
                      {masked ? (
                        <>
                          <Eye className="w-3.5 h-3.5" />
                          <span>Tampilkan</span>
                        </>
                      ) : (
                        <>
                          <EyeOff className="w-3.5 h-3.5" />
                          <span>Sembunyikan</span>
                        </>
                      )}
                    </button>

                    {filledCount > 0 && (
                      <button
                        type="button"
                        onClick={handleClearDigits}
                        disabled={busy}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64748B] hover:text-[#DC2626] transition-colors cursor-pointer py-1 disabled:opacity-40"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Hapus</span>
                      </button>
                    )}
                  </div>
                </div>

                {errorMessage && (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 px-3.5 py-3 text-xs font-semibold text-[#991B1B] bg-red-50 border border-red-200 rounded-lg leading-relaxed"
                  >
                    <AlertCircle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={!isComplete || busy}
                  className="w-full h-12 px-5 endoc-gradient hover:brightness-105 active:translate-y-px text-white text-sm font-bold rounded-lg shadow-[0_6px_20px_-4px_rgba(29,107,255,0.45)] cursor-pointer inline-flex items-center justify-center gap-2.5 disabled:opacity-40 disabled:shadow-none disabled:cursor-not-allowed transition-all duration-150"
                >
                  {busy ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Memverifikasi Kode...</span>
                    </>
                  ) : (
                    <>
                      <span>Masuk ke Portal</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>
            </div>
          </section>

          {/* Mobile/Tablet 4-Role Overview — placed neatly below the PIN card */}
          <section className="lg:hidden border-t border-[#D8E2F0] pt-5 grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <div className="font-mono-tabular text-[0.7rem] font-bold text-[#EA580C]">01 · Customer</div>
              <p className="text-[0.72rem] text-[#64748B] leading-relaxed">
                Laporkan temuan NG &amp; Fullfillment, balas klarifikasi, dan pantau validasi.
              </p>
            </div>
            <div className="space-y-1">
              <div className="font-mono-tabular text-[0.7rem] font-bold text-[#1D6BFF]">02 · Admin ENG</div>
              <p className="text-[0.72rem] text-[#64748B] leading-relaxed">
                Validasi laporan lintas dept, tetapkan section terdampak, dan kelola PIC.
              </p>
            </div>
            <div className="space-y-1">
              <div className="font-mono-tabular text-[0.7rem] font-bold text-[#4338CA]">03 · PIC ENG</div>
              <p className="text-[0.72rem] text-[#64748B] leading-relaxed">
                Tangani perbaikan dokumen per modul section dan unggah foto evidence.
              </p>
            </div>
            <div className="space-y-1">
              <div className="font-mono-tabular text-[0.7rem] font-bold text-[#0F766E]">04 · Manager</div>
              <p className="text-[0.72rem] text-[#64748B] leading-relaxed">
                Pantau Monitoring Section dan Dashboard performa ENG lintas dept.
              </p>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
