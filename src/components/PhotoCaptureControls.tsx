import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Check, ImagePlus, Loader2, RefreshCw, RotateCcw, X } from 'lucide-react';
import { compressImageFile } from '../utils/ngflow';

interface PhotoCaptureControlsProps {
  hasPhoto: boolean;
  disabled?: boolean;
  accent?: 'orange' | 'teal' | 'blue';
  variant?: 'zone' | 'compact';
  multiple?: boolean;
  currentCount?: number;
  maxCount?: number;
  onPhotoCaptured?: (compressedDataUrl: string) => void;
  onPhotosCaptured?: (compressedDataUrls: string[]) => void;
  onError?: (message: string) => void;
}

function isLikelyMobileDevice(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (/Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua)) {
    return true;
  }
  return Boolean(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
}

export function PhotoCaptureControls({
  hasPhoto,
  disabled = false,
  accent = 'blue',
  variant = 'compact',
  multiple = false,
  currentCount = 0,
  maxCount = 6,
  onPhotoCaptured,
  onPhotosCaptured,
  onError,
}: PhotoCaptureControlsProps) {
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const [processing, setProcessing] = useState(false);
  const [liveCameraOpen, setLiveCameraOpen] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [capturedPreview, setCapturedPreview] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const effectiveCount = multiple ? Math.max(0, currentCount) : hasPhoto ? 1 : 0;
  const remainingSlots = multiple ? Math.max(0, maxCount - effectiveCount) : 1;
  const isLimitReached = multiple && remainingSlots <= 0;

  const emitCapturedList = (urls: string[]) => {
    if (urls.length === 0) return;
    if (onPhotosCaptured) {
      onPhotosCaptured(urls);
    } else if (onPhotoCaptured) {
      onPhotoCaptured(urls[0]);
    }
  };

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startLiveCamera = useCallback(
    async (mode: 'environment' | 'user') => {
      stopCameraStream();
      setCameraStarting(true);
      setCameraError(null);
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          throw new Error('Kamera live tidak didukung browser ini.');
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1280 },
            height: { ideal: 960 },
          },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
      } catch {
        setCameraError(
          'Akses kamera langsung tidak tersedia atau ditolak. Anda tetap bisa membuka kamera perangkat atau memilih dari galeri.'
        );
      } finally {
        setCameraStarting(false);
      }
    },
    [stopCameraStream]
  );

  useEffect(() => {
    if (!liveCameraOpen) {
      stopCameraStream();
      setCapturedPreview(null);
      setCameraError(null);
      return;
    }
    if (!capturedPreview) {
      void startLiveCamera(facingMode);
    }
    return () => {
      stopCameraStream();
    };
  }, [liveCameraOpen, facingMode, capturedPreview, startLiveCamera, stopCameraStream]);

  const handleSelectedFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    if (multiple && remainingSlots <= 0) {
      onError?.(`Maksimal ${maxCount} foto lampiran per pesan.`);
      return;
    }
    const maxTake = multiple ? remainingSlots : 1;
    const files = Array.from(fileList).slice(0, maxTake);
    const truncatedCount = fileList.length - files.length;

    setProcessing(true);
    try {
      const results: string[] = [];
      let firstErr: string | null = null;
      for (const file of files) {
        try {
          const compressed = await compressImageFile(file);
          results.push(compressed);
        } catch (err) {
          if (!firstErr) {
            firstErr = err instanceof Error ? err.message : 'Gagal memproses foto.';
          }
        }
      }
      if (results.length > 0) {
        emitCapturedList(results);
      }
      if (firstErr) {
        onError?.(firstErr);
      } else if (truncatedCount > 0) {
        onError?.(
          `Maksimal ${maxCount} foto lampiran. ${results.length} foto ditambahkan, ${truncatedCount} foto lainnya dilewati.`
        );
      }
    } finally {
      setProcessing(false);
    }
  };

  const handleInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    await handleSelectedFiles(files);
    e.target.value = '';
  };

  const handleCameraButtonClick = () => {
    if (disabled || processing || isLimitReached) return;
    // On mobile phones, native capture="environment" launches the real OS rear camera
    // with instant autofocus, flash, macro, and zero iframe camera-permission friction.
    if (isLikelyMobileDevice()) {
      cameraInputRef.current?.click();
      return;
    }
    // On desktop/laptops, capture="environment" is ignored by browsers; open live camera modal if supported.
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.mediaDevices?.getUserMedia === 'function'
    ) {
      setCapturedPreview(null);
      setLiveCameraOpen(true);
    } else {
      cameraInputRef.current?.click();
    }
  };

  const handleSnapLiveFrame = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    const MAX_DIM = 960;
    let w = video.videoWidth;
    let h = video.videoHeight;
    if (w > MAX_DIM || h > MAX_DIM) {
      const ratio = Math.min(MAX_DIM / w, MAX_DIM / h);
      w = Math.round(w * ratio);
      h = Math.round(h * ratio);
    }

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(video, 0, 0, w, h);

    let quality = 0.72;
    let dataUrl = canvas.toDataURL('image/jpeg', quality);
    while (dataUrl.length > 235000 && quality > 0.35) {
      quality -= 0.09;
      dataUrl = canvas.toDataURL('image/jpeg', quality);
    }

    stopCameraStream();
    setCapturedPreview(dataUrl);
  };

  const handleConfirmLivePhoto = () => {
    if (!capturedPreview) return;
    if (multiple && remainingSlots <= 0) {
      onError?.(`Maksimal ${maxCount} foto lampiran per pesan.`);
      setLiveCameraOpen(false);
      return;
    }
    emitCapturedList([capturedPreview]);
    setLiveCameraOpen(false);
  };

  const primaryCameraTone =
    accent === 'orange'
      ? 'bg-[#EA580C] hover:bg-[#C2410C] text-white border-[#EA580C]'
      : accent === 'teal'
        ? 'bg-[#0D9488] hover:bg-[#0F766E] text-white border-[#0D9488]'
        : 'bg-[#1D6BFF] hover:bg-[#1557D0] text-white border-[#1D6BFF]';

  const subtleHoverBorder =
    accent === 'orange'
      ? 'hover:border-[#EA580C]'
      : accent === 'teal'
        ? 'hover:border-[#0D9488]'
        : 'hover:border-[#1D6BFF]';

  return (
    <>
      {/* Hidden native rear-camera capture input */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleInputChange}
        className="hidden"
      />
      {/* Hidden gallery / file picker input */}
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        multiple={multiple}
        onChange={handleInputChange}
        className="hidden"
      />

      {variant === 'zone' ? (
        <div className="border border-dashed border-slate-300 rounded-xl bg-slate-50 p-2.5 sm:px-3.5 sm:py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="text-xs text-slate-600 leading-snug">
            {processing ? (
              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Mengompres foto...
              </span>
            ) : isLimitReached ? (
              <span className="font-semibold text-amber-700">
                Batas maksimal {maxCount} foto tercapai. Hapus salah satu foto untuk mengganti.
              </span>
            ) : (
              <span>
                {multiple
                  ? `Ambil dari kamera, pilih beberapa foto galeri, atau tempel `
                  : `Ambil foto langsung dari kamera HP, pilih galeri, atau tempel `}
                <span className="hidden sm:inline font-mono-tabular font-semibold">(Ctrl+V)</span>
                {multiple && (
                  <span className="text-slate-500 font-medium"> · Maks. {maxCount} foto</span>
                )}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={disabled || processing || isLimitReached}
              onClick={handleCameraButtonClick}
              className={`min-h-[42px] sm:min-h-0 px-3 py-2 sm:py-1.5 text-xs font-bold rounded-lg border cursor-pointer inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shadow-xs ${primaryCameraTone}`}
            >
              <Camera className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" />
              <span>
                {multiple
                  ? effectiveCount > 0
                    ? '+ Kamera'
                    : 'Ambil Foto'
                  : hasPhoto
                    ? 'Foto Ulang'
                    : 'Ambil Foto'}
              </span>
            </button>
            <button
              type="button"
              disabled={disabled || processing || isLimitReached}
              onClick={() => galleryInputRef.current?.click()}
              className={`min-h-[42px] sm:min-h-0 px-3 py-2 sm:py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap ${subtleHoverBorder}`}
            >
              <ImagePlus className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-slate-500 shrink-0" />
              <span>{multiple && effectiveCount > 0 ? '+ Galeri' : 'Galeri'}</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            disabled={disabled || processing || isLimitReached}
            onClick={handleCameraButtonClick}
            className={`min-h-[38px] sm:min-h-0 px-2.5 py-1.5 sm:py-1 text-xs font-bold rounded-lg border cursor-pointer inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap ${primaryCameraTone}`}
          >
            {processing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            ) : (
              <Camera className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>
              {multiple
                ? effectiveCount > 0
                  ? '+ Kamera'
                  : 'Kamera'
                : hasPhoto
                  ? 'Foto Ulang'
                  : 'Kamera'}
            </span>
          </button>
          <button
            type="button"
            disabled={disabled || processing || isLimitReached}
            onClick={() => galleryInputRef.current?.click()}
            className={`min-h-[38px] sm:min-h-0 px-2.5 py-1.5 sm:py-1 text-xs font-semibold text-slate-700 bg-white border border-slate-200/90 rounded-lg hover:bg-slate-50 cursor-pointer inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap ${subtleHoverBorder}`}
          >
            <ImagePlus className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <span>
              {multiple
                ? effectiveCount > 0
                  ? '+ Galeri'
                  : 'Galeri / Paste'
                : hasPhoto
                  ? 'Galeri'
                  : 'Galeri / Paste'}
            </span>
          </button>
          {multiple && (
            <span className="font-mono-tabular text-[0.68rem] font-bold text-slate-500 px-1">
              {effectiveCount}/{maxCount}
            </span>
          )}
        </div>
      )}

      {/* LIVE CAMERA VIEWFINDER MODAL (DESKTOP / WEBCAM FALLBACK) */}
      {liveCameraOpen && (
        <div
          className="fixed inset-0 z-140 bg-slate-950/85 backdrop-blur-xs flex items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Ambil Foto Langsung dari Kamera"
          onClick={() => setLiveCameraOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full h-[100dvh] sm:h-auto sm:max-w-xl bg-[#0B162C] text-white sm:rounded-2xl overflow-hidden flex flex-col shadow-2xl border border-white/10"
          >
            <div className="px-4 py-3 flex items-center justify-between gap-3 border-b border-white/10 shrink-0">
              <div className="flex items-center gap-2">
                <Camera className="w-4 h-4 text-[#38BDF8]" />
                <span className="text-sm font-bold">Ambil Foto Kamera</span>
              </div>
              <div className="flex items-center gap-2">
                {!capturedPreview && !cameraError && (
                  <button
                    type="button"
                    onClick={() =>
                      setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))
                    }
                    title="Ganti kamera depan/belakang"
                    className="h-9 px-2.5 text-xs font-semibold bg-white/10 hover:bg-white/20 rounded-lg cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Putar</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setLiveCameraOpen(false)}
                  aria-label="Tutup kamera"
                  className="h-9 w-9 bg-white/10 hover:bg-white/20 rounded-lg cursor-pointer inline-flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 bg-black relative flex items-center justify-center min-h-[300px] sm:min-h-[360px]">
              {capturedPreview ? (
                <img
                  src={capturedPreview}
                  alt="Hasil jepretan kamera"
                  className="max-h-[65dvh] w-full object-contain"
                />
              ) : cameraError ? (
                <div className="p-6 text-center space-y-4 max-w-sm">
                  <p className="text-xs text-slate-300 leading-relaxed">{cameraError}</p>
                  <div className="flex items-center justify-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => {
                        setLiveCameraOpen(false);
                        cameraInputRef.current?.click();
                      }}
                      className="px-3.5 py-2 text-xs font-bold bg-[#1D6BFF] text-white rounded-lg cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>Buka Kamera Perangkat</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setLiveCameraOpen(false);
                        galleryInputRef.current?.click();
                      }}
                      className="px-3.5 py-2 text-xs font-semibold bg-white/15 text-white rounded-lg cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <ImagePlus className="w-3.5 h-3.5" />
                      <span>Pilih Galeri</span>
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full max-h-[65dvh] object-contain"
                  />
                  {cameraStarting && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/60">
                      <Loader2 className="w-7 h-7 animate-spin text-[#38BDF8]" />
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="px-4 py-4 pb-safe bg-[#0B162C] border-t border-white/10 flex items-center justify-center gap-3 shrink-0">
              {capturedPreview ? (
                <>
                  <button
                    type="button"
                    onClick={() => setCapturedPreview(null)}
                    className="flex-1 sm:flex-none h-11 px-4 text-xs font-bold bg-white/12 hover:bg-white/20 text-white rounded-xl cursor-pointer inline-flex items-center justify-center gap-1.5"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Foto Ulang</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmLivePhoto}
                    className="flex-1 sm:flex-none h-11 px-5 text-xs font-bold bg-[#059669] hover:bg-[#047857] text-white rounded-xl cursor-pointer inline-flex items-center justify-center gap-1.5"
                  >
                    <Check className="w-4 h-4" />
                    <span>Gunakan Foto Ini</span>
                  </button>
                </>
              ) : (
                !cameraError && (
                  <button
                    type="button"
                    disabled={cameraStarting}
                    onClick={handleSnapLiveFrame}
                    className="h-12 px-7 text-sm font-bold bg-white text-[#0B162C] hover:bg-slate-100 rounded-full cursor-pointer inline-flex items-center justify-center gap-2 shadow-lg disabled:opacity-50"
                  >
                    <Camera className="w-4 h-4" />
                    <span>Jepret Foto</span>
                  </button>
                )
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
