'use client';

import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  CheckCircle2,
  Download,
  Monitor,
  PlusSquare,
  Share,
  Smartphone,
  WifiOff,
  X,
} from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '@/hooks/use-pwa-install';

const emptySubscribe = () => () => {};

interface PWAInstallButtonProps {
  variant?: 'sidebar' | 'header' | 'banner';
}

export function PWAInstallButton({
  variant = 'sidebar',
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } =
    usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [installing, setInstalling] = useState(false);
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  useEffect(() => {
    if (!showGuide) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowGuide(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showGuide]);

  // Automatically suppress install UI when already running in standalone PWA mode
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      setInstalling(true);
      try {
        const accepted = await install();
        if (!accepted) {
          setShowGuide(true);
        }
      } finally {
        setInstalling(false);
      }
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      {variant === 'header' ? (
        <button
          type="button"
          onClick={handleClick}
          disabled={installing}
          aria-label="Pasang aplikasi GemaMusic"
          className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.09] hover:bg-white/[0.16] border border-white/[0.1] text-xs font-semibold text-white transition-colors whitespace-nowrap cursor-pointer"
        >
          <Download className="w-3.5 h-3.5 text-[#FA243C]" aria-hidden="true" />
          <span>Pasang</span>
        </button>
      ) : variant === 'banner' ? (
        <button
          type="button"
          onClick={handleClick}
          disabled={installing}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/[0.09] hover:bg-white/[0.16] border border-white/[0.1] text-sm font-semibold text-white transition-colors whitespace-nowrap cursor-pointer"
        >
          <Download className="w-4 h-4 text-[#FA243C]" aria-hidden="true" />
          <span>{isInstallable ? 'Pasang Aplikasi' : 'Jadikan Aplikasi'}</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          disabled={installing}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.13] border border-white/[0.09] text-left transition-colors cursor-pointer"
        >
          <span className="w-8 h-8 rounded-lg bg-[#FA243C]/20 border border-[#FA243C]/30 flex items-center justify-center shrink-0">
            <Download className="w-4 h-4 text-[#FA243C]" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-white truncate">
              {isInstallable ? 'Pasang Aplikasi' : 'Jadikan Aplikasi'}
            </p>
            <p className="text-[11px] text-white/50 truncate">
              Akses cepat seperti aplikasi
            </p>
          </div>
        </button>
      )}

      {mounted &&
        createPortal(
          <AnimatePresence>
            {showGuide && (
              <motion.div
                role="dialog"
                aria-modal="true"
                aria-label="Panduan pemasangan aplikasi GemaMusic"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
                onClick={() => setShowGuide(false)}
              >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-3xl bg-[#18181F]/95 backdrop-blur-2xl border border-white/[0.12] p-6 shadow-[0_28px_80px_rgba(0,0,0,0.75)] space-y-5"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-xl font-bold text-white tracking-tight">
                    Pasang GemaMusic
                  </h2>
                  <p className="mt-1 text-xs text-white/60 leading-relaxed">
                    Tambahkan GemaMusic ke layar utama perangkatmu agar terbuka
                    layar penuh seperti aplikasi musik bawaan tanpa perlu toko
                    aplikasi.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  aria-label="Tutup panduan pemasangan"
                  className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-full bg-white/[0.08] hover:bg-white/[0.15] text-white/75 hover:text-white transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              {isInstallable && (
                <button
                  type="button"
                  onClick={async () => {
                    const accepted = await install();
                    if (accepted) setShowGuide(false);
                  }}
                  className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-[#FA243C] hover:bg-[#FF374F] text-sm font-semibold text-white shadow-[0_10px_28px_rgba(250,36,60,0.35)] transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  Pasang Sekarang
                </button>
              )}

              <div className="space-y-3">
                {/* iOS Safari */}
                <div
                  className={`rounded-2xl p-4 border ${
                    isIOS
                      ? 'bg-[#FA243C]/10 border-[#FA243C]/30'
                      : 'bg-white/[0.04] border-white/[0.07]'
                  }`}
                >
                  <div className="flex items-center gap-2 text-sm font-semibold text-white">
                    <Smartphone
                      className="w-4 h-4 text-[#FA243C]"
                      aria-hidden="true"
                    />
                    <span>iPhone &amp; iPad (Safari)</span>
                  </div>
                  <ol className="mt-2 space-y-1.5 text-xs text-white/70 leading-relaxed">
                    <li className="flex items-center gap-2">
                      <Share className="w-3.5 h-3.5 text-white/60 shrink-0" aria-hidden="true" />
                      <span>
                        1. Ketuk tombol <strong className="text-white">Bagikan (Share)</strong> di bilah bawah Safari.
                      </span>
                    </li>
                    <li className="flex items-center gap-2">
                      <PlusSquare className="w-3.5 h-3.5 text-white/60 shrink-0" aria-hidden="true" />
                      <span>
                        2. Pilih <strong className="text-white">Tambahkan ke Layar Utama</strong>, lalu ketuk <strong className="text-white">Tambah</strong>.
                      </span>
                    </li>
                  </ol>
                </div>

                {/* Android Chrome */}
                <div
                  className={`rounded-2xl p-4 border ${
                    isAndroid
                      ? 'bg-[#FA243C]/10 border-[#FA243C]/30'
                      : 'bg-white/[0.04] border-white/[0.07]'
                  }`}
                >
                  <div className="flex items-center gap-2 text-sm font-semibold text-white">
                    <Smartphone
                      className="w-4 h-4 text-white/75"
                      aria-hidden="true"
                    />
                    <span>Android (Chrome / Edge)</span>
                  </div>
                  <p className="mt-1.5 text-xs text-white/70 leading-relaxed">
                    Buka menu titik tiga di pojok kanan atas browser, lalu pilih{' '}
                    <strong className="text-white">Instal aplikasi</strong> atau{' '}
                    <strong className="text-white">Tambahkan ke layar utama</strong>.
                  </p>
                </div>

                {/* Desktop */}
                <div
                  className={`rounded-2xl p-4 border ${
                    !isIOS && !isAndroid
                      ? 'bg-white/[0.07] border-white/[0.14]'
                      : 'bg-white/[0.04] border-white/[0.07]'
                  }`}
                >
                  <div className="flex items-center gap-2 text-sm font-semibold text-white">
                    <Monitor
                      className="w-4 h-4 text-white/75"
                      aria-hidden="true"
                    />
                    <span>Desktop (Chrome / Edge / Arc)</span>
                  </div>
                  <p className="mt-1.5 text-xs text-white/70 leading-relaxed">
                    Klik ikon <strong className="text-white">Instal</strong> di sisi kanan bilah alamat browser untuk memasang GemaMusic sebagai aplikasi mandiri.
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="inline-flex items-center gap-1.5 text-[11px] text-white/50">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                  Siap dipasang · Tanpa login
                </span>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  className="px-4 py-2 rounded-xl bg-white/[0.1] hover:bg-white/[0.16] text-xs font-semibold text-white transition-colors cursor-pointer"
                >
                  Mengerti
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>,
          document.body
        )}
    </>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-4 right-4 z-50 flex items-center gap-2 rounded-xl bg-[#1E1B16]/95 backdrop-blur-xl border border-amber-400/30 px-3.5 py-2 text-xs font-semibold text-amber-200 shadow-2xl"
    >
      <WifiOff className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
      <span>Mode Offline — Playlist &amp; favorit tetap tersimpan</span>
    </div>
  );
}
