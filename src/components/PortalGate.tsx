import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  FileCheck2,
  KeyRound,
  Loader2,
  RotateCcw,
  Wrench,
} from 'lucide-react';
import endocWordmarkImg from '../assets/endoc-wordmark.png';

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
        className={`h-14 w-full text-center font-mono-tabular text-xl font-extrabold rounded-xl border transition-all duration-150 focus:outline-none ${
          errorMessage
            ? 'bg-red-50/75 border-red-300 text-red-900 focus:border-red-600 focus:ring-4 focus:ring-red-500/12'
            : isFocused
              ? 'bg-white border-slate-900 text-slate-950 ring-4 ring-slate-900/10 shadow-sm'
              : hasValue
                ? 'bg-white/95 border-slate-300 text-slate-900 shadow-2xs'
                : 'bg-white/70 border-slate-200/90 text-slate-900 hover:border-slate-300'
        }`}
      />
    );
  };

  return (
    <div className="min-h-screen app-canvas flex flex-col">
      {/* Clean Single-Row Brand Top Bar */}
      <header className="glass-subbar px-6 sm:px-10 h-16 flex items-center shrink-0">
        <div className="max-w-[1200px] w-full mx-auto flex items-center justify-between gap-8">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={endocWordmarkImg}
              alt="ENDOC"
              className="h-6 sm:h-7 w-auto object-contain shrink-0 select-none"
            />
            <span className="text-slate-300 shrink-0" aria-hidden="true">
              /
            </span>
            <span className="text-xs sm:text-sm font-medium text-slate-600 truncate">
              Engineering NG Document
            </span>
          </div>
          <div className="hidden sm:flex items-center gap-2 text-xs font-medium text-slate-500 whitespace-nowrap shrink-0">
            <span>Portal Produksi</span>
            <span aria-hidden="true">·</span>
            <span>Admin ENG</span>
            <span aria-hidden="true">·</span>
            <span>PIC ENG</span>
          </div>
        </div>
      </header>

      {/* Main Split Workspace Gate */}
      <main className="flex-1 flex items-center justify-center px-6 sm:px-10 py-10 lg:py-14">
        <div className="max-w-[1120px] w-full grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          {/* Left Column: Editorial Overview & Department Routing */}
          <section className="lg:col-span-7 space-y-8">
            <div className="space-y-4">
              <p className="text-xs font-semibold tracking-wide text-slate-500">
                Sistem Dokumentasi &amp; Validasi NG
              </p>
              <h1
                className="text-3xl sm:text-4xl lg:text-[2.65rem] font-extrabold tracking-tight text-slate-950 leading-[1.14]"
                style={{ textWrap: 'balance' }}
              >
                Satu akses terkendali untuk laporan dan validasi temuan NG.
              </h1>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-xl">
                Masukkan 6 digit kode departemen untuk langsung terhubung ke ruang kerja
                komunikasi lintas divisi antara lini Produksi dan tim Engineering secara
                real-time.
              </p>
            </div>

            {/* Department Channels — Hairline separated, zero card-in-card nesting */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 pt-6 border-t border-slate-200/80">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <Wrench className="w-4 h-4 text-orange-600 shrink-0" />
                  <span>Portal Produksi</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Input report document NG lengkap dengan Assy, CCT, WP &amp; foto serta
                  klarifikasi langsung dengan Admin ENG.
                </p>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <FileCheck2 className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>Admin ENG</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Filter section terdampak, monitor progres Open/On Progress/Close/Pending,
                  serta kirim validasi ke Produksi.
                </p>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <KeyRound className="w-4 h-4 text-indigo-600 shrink-0" />
                  <span>PIC ENG</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Kelola antrean khusus per modul section (Open / Pending / Close) dan unggah
                  evidence untuk Admin ENG.
                </p>
              </div>
            </div>

            {/* Clean Editorial Flow List */}
            <div className="pt-6 border-t border-slate-200/80 grid grid-cols-1 sm:grid-cols-3 gap-5">
              <div className="space-y-1">
                <div className="font-mono-tabular text-xs font-bold text-slate-400">01</div>
                <div className="text-xs font-bold text-slate-900">Input Temuan Lapangan</div>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Riwayat Assy, CCT, WP, dan PIC terekam otomatis untuk input berulang.
                </p>
              </div>
              <div className="space-y-1">
                <div className="font-mono-tabular text-xs font-bold text-slate-400">02</div>
                <div className="text-xs font-bold text-slate-900">Komparasi &amp; Revisi</div>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Tinjau keluhan dan jawaban berdampingan sebelum keputusan dikirim.
                </p>
              </div>
              <div className="space-y-1">
                <div className="font-mono-tabular text-xs font-bold text-slate-400">03</div>
                <div className="text-xs font-bold text-slate-900">Arsip Solusi Terpusat</div>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Seluruh riwayat thread dan foto tersinkronisasi aman di cloud.
                </p>
              </div>
            </div>
          </section>

          {/* Right Column: Dominant Focal Anchor — 6-Digit Access Card */}
          <section className="lg:col-span-5 flex justify-center lg:justify-end">
            <div className="w-full max-w-[440px] glass-panel rounded-2xl overflow-hidden">
              <form onSubmit={handleLoginSubmit} className="p-7 sm:p-8 space-y-6">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <div className="inline-flex items-center gap-2 text-xs font-bold text-slate-700">
                      <KeyRound className="w-4 h-4 text-slate-900 shrink-0" />
                      <span>Verifikasi Akses</span>
                    </div>
                    <span className="font-mono-tabular text-xs font-semibold text-slate-500">
                      {filledCount}/6 digit
                    </span>
                  </div>
                  <h2 className="text-2xl font-extrabold tracking-tight text-slate-950">
                    Masukkan Kode Akses
                  </h2>
                  <p className="text-xs sm:text-[13px] text-slate-600 leading-relaxed">
                    Ketik atau tempel 6 digit kode departemen Anda untuk masuk ke portal yang
                    sesuai.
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
                      className="text-slate-300 font-bold text-base select-none px-0.5"
                      aria-hidden="true"
                    >
                      –
                    </span>
                    <div className="grid grid-cols-3 gap-2 flex-1">
                      {renderDigitBox(3)}
                      {renderDigitBox(4)}
                      {renderDigitBox(5)}
                    </div>
                  </div>

                  {/* Functional Utility Row */}
                  <div className="flex items-center justify-between gap-3 pt-0.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setMasked((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 transition-colors cursor-pointer py-1"
                    >
                      {masked ? (
                        <>
                          <Eye className="w-3.5 h-3.5" />
                          <span>Tampilkan Digit</span>
                        </>
                      ) : (
                        <>
                          <EyeOff className="w-3.5 h-3.5" />
                          <span>Sembunyikan Digit</span>
                        </>
                      )}
                    </button>

                    <div className="flex items-center gap-3">
                      {filledCount > 0 ? (
                        <button
                          type="button"
                          onClick={handleClearDigits}
                          disabled={busy}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 transition-colors cursor-pointer py-1 disabled:opacity-40"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Hapus Kode</span>
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">
                          Mendukung tempel (Ctrl+V)
                        </span>
                      )}

                      <span
                        className={`inline-flex items-center gap-1 text-[0.68rem] font-medium transition-colors ${
                          isComplete ? 'text-slate-700 font-semibold' : 'text-slate-400'
                        }`}
                      >
                        <kbd className="px-1.5 py-0.5 font-mono-tabular font-semibold text-slate-600 bg-slate-100 border border-slate-200 rounded leading-none">
                          Enter ↵
                        </kbd>
                        <span>Masuk</span>
                      </span>
                    </div>
                  </div>
                </div>

                {errorMessage && (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 px-3.5 py-3 text-xs font-semibold text-red-800 bg-red-50/95 border border-red-200 rounded-xl leading-relaxed"
                  >
                    <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={!isComplete || busy}
                  className="w-full h-12 px-5 bg-slate-950 hover:bg-slate-800 active:scale-[0.99] text-white text-sm font-bold rounded-xl cursor-pointer inline-flex items-center justify-center gap-2.5 disabled:opacity-45 disabled:cursor-not-allowed transition-all duration-150 shadow-sm"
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

                <div className="pt-4 border-t border-slate-200/70 flex items-start gap-2 text-xs text-slate-500 leading-relaxed">
                  <CheckCircle2 className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                  <span>
                    Perutean halaman berlangsung otomatis berdasarkan kode Produksi, Admin ENG,
                    atau PIC ENG yang terdaftar di workspace.
                  </span>
                </div>
              </form>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
