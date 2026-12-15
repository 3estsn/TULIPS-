/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Camera,
  FolderOpen,
  Loader2,
  RefreshCw,
  Search,
  VideoOff,
} from 'lucide-react';
import { BrowserCodeReader, BrowserMultiFormatReader, IScannerControls } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';

export interface BookLookupResult {
  found: boolean;
  isbn: string;
  title: string;
  author?: string;
  publisher?: string;
  publishedDate?: string;
  imageUrl?: string | null;
  source?: string;
  sources?: string[];
  sourceLabels?: string[];
}

interface BarcodeBookScannerProps {
  isOpen: boolean;
  accentColor: string;
  accentForeground: string;
  onBookResolved: (book: BookLookupResult) => void;
  onBookCleared?: () => void;
  onLookupNotFound?: (attemptedIsbn?: string) => void;
  compactLayout?: boolean;
}

export const BarcodeBookScanner: React.FC<BarcodeBookScannerProps> = ({
  isOpen,
  accentColor,
  accentForeground,
  onBookResolved,
  onBookCleared,
  onLookupNotFound,
  compactLayout = false,
}) => {
  const uid = useId();
  const cameraCaptureInputId = `barcode-camera-capture-${uid}`;
  const galleryInputId = `barcode-gallery-load-${uid}`;
  const isbnInputId = `barcode-isbn-input-${uid}`;

  const [isbnInput, setIsbnInput] = useState<string>('');
  const [lookupResult, setLookupResult] = useState<BookLookupResult | null>(null);
  const [isLookingUp, setIsLookingUp] = useState<boolean>(false);
  const [scanHint, setScanHint] = useState<string>('');
  const [lookupNotice, setLookupNotice] = useState<string>('');
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | undefined>(undefined);

  const [isCameraActive, setIsCameraActive] = useState<boolean>(false);
  const [liveCameraUnavailable, setLiveCameraUnavailable] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string>('');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const scanSessionRef = useRef<number>(0);
  const lastScannedCodeRef = useRef<string>('');

  const onBookResolvedRef = useRef(onBookResolved);
  const onBookClearedRef = useRef(onBookCleared);
  const onLookupNotFoundRef = useRef(onLookupNotFound);
  useEffect(() => {
    onBookResolvedRef.current = onBookResolved;
    onBookClearedRef.current = onBookCleared;
    onLookupNotFoundRef.current = onLookupNotFound;
  }, [onBookResolved, onBookCleared, onLookupNotFound]);

  const stopCamera = useCallback(() => {
    scanSessionRef.current += 1;
    try {
      controlsRef.current?.stop();
    } catch {}
    controlsRef.current = null;
    try {
      const videoEl = videoRef.current;
      if (videoEl && videoEl.srcObject) {
        const stream = videoEl.srcObject as MediaStream;
        stream.getTracks().forEach((track) => {
          try {
            track.stop();
          } catch {}
        });
        videoEl.srcObject = null;
      }
      BrowserCodeReader.releaseAllStreams();
    } catch {}
    setIsCameraActive(false);
  }, []);

  const lookupBookByIsbn = useCallback(
    async (rawCode: string) => {
      const cleaned = rawCode.trim();
      if (!cleaned) {
        setLookupNotice('ISBNまたはバーコード番号を入力してください。');
        return;
      }
      setLookupNotice('');
      setScanHint('');
      setIsLookingUp(true);
      try {
        const res = await fetch(`/api/books/lookup?isbn=${encodeURIComponent(cleaned)}`);
        const data = await res.json();
        if (!res.ok || !data?.found) {
          setLookupResult(null);
          setImagePreviewUrl(undefined);
          const fallbackMsg =
            data?.error ||
            '4つの書籍DB（NDLサーチ・openAPI・楽天ブックス・Google Books）で見つかりませんでした。下の入力欄から手動で追加してください。';
          setLookupNotice(fallbackMsg);
          onLookupNotFoundRef.current?.(data?.isbn || cleaned);
          return;
        }
        const resolved = data as BookLookupResult;
        setLookupResult(resolved);
        setIsbnInput(resolved.isbn);
        setImagePreviewUrl(resolved.imageUrl || undefined);
        stopCamera();
        onBookResolvedRef.current(resolved);
      } catch {
        setLookupNotice(
          '書籍DBへの接続に失敗しました。下の入力欄から手動で教材名・教科を追加することもできます。'
        );
        onLookupNotFoundRef.current?.(cleaned);
      } finally {
        setIsLookingUp(false);
      }
    },
    [stopCamera]
  );

  const startCamera = useCallback(async () => {
    const videoEl = videoRef.current;
    if (!videoEl) return;

    stopCamera();
    const sessionId = ++scanSessionRef.current;
    lastScannedCodeRef.current = '';
    setCameraError('');
    setScanHint('');
    setLookupNotice('');

    const hasMediaDevices =
      typeof navigator !== 'undefined' &&
      Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function');

    if (!hasMediaDevices) {
      setLiveCameraUnavailable(true);
      setCameraError('ライブカメラ非対応です。撮影または「読み込む」をご利用ください。');
      return;
    }

    setLiveCameraUnavailable(false);
    setIsCameraActive(true);
    try {
      const hints = new Map<DecodeHintType, any>();
      hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8]);
      hints.set(DecodeHintType.TRY_HARDER, true);

      const reader = new BrowserMultiFormatReader(hints, {
        delayBetweenScanAttempts: 160,
        delayBetweenScanSuccess: 800,
      });

      const controls = await reader.decodeFromConstraints(
        {
          audio: false,
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 640 },
          },
        },
        videoEl,
        (result, _err, ctrl) => {
          if (scanSessionRef.current !== sessionId) {
            ctrl.stop();
            return;
          }
          if (!result) return;
          const code = result.getText().replace(/\D/g, '');
          if (!code) return;

          if (/^192\d{10}$/.test(code)) {
            setScanHint(
              '下段の価格・分類コード（192...）を検出しました。上段「978」から始まるバーコードを枠に合わせてください。'
            );
            return;
          }

          if (/^97[89]\d{10}$/.test(code)) {
            if (lastScannedCodeRef.current === code) return;
            lastScannedCodeRef.current = code;
            try {
              if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
                navigator.vibrate(60);
              }
            } catch {}
            ctrl.stop();
            controlsRef.current = null;
            setIsCameraActive(false);
            setIsbnInput(code);
            void lookupBookByIsbn(code);
          } else {
            setScanHint(
              `ISBN以外のバーコード（${code}）です。978/979から始まるバーコードを枠に合わせてください。`
            );
          }
        }
      );

      if (scanSessionRef.current !== sessionId) {
        controls.stop();
        return;
      }
      controlsRef.current = controls;
    } catch (err: any) {
      if (scanSessionRef.current !== sessionId) return;
      setIsCameraActive(false);
      setLiveCameraUnavailable(true);
      const errName = err?.name || '';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        setCameraError('カメラの許可がありません。撮影または下の「読み込む」をご利用ください。');
      } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        setCameraError('カメラが見つかりません。下の「読み込む」から画像を選択できます。');
      } else {
        setCameraError('ライブカメラを起動できませんでした。撮影または「読み込む」をご利用ください。');
      }
    }
  }, [lookupBookByIsbn, stopCamera]);

  const decodeBarcodeWithFallbacks = async (objectUrl: string): Promise<string> => {
    const hints = new Map<DecodeHintType, any>();
    hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8]);
    hints.set(DecodeHintType.TRY_HARDER, true);
    const reader = new BrowserMultiFormatReader(hints);

    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image load failed'));
      el.src = objectUrl;
    });

    // 1. ブラウザネイティブ BarcodeDetector が利用可能なら優先試行（978/979優先）
    let detected192Only = '';
    try {
      const BarcodeDetectorCtor = (window as any).BarcodeDetector;
      if (typeof BarcodeDetectorCtor === 'function') {
        const detector = new BarcodeDetectorCtor({ formats: ['ean_13', 'ean_8'] });
        const detections = (await detector.detect(img)) as Array<{ rawValue?: string }>;
        for (const item of detections || []) {
          const digits = String(item?.rawValue || '').replace(/\D/g, '');
          if (/^97[89]\d{10}$/.test(digits)) return digits;
          if (/^192\d{10}$/.test(digits)) detected192Only = digits;
        }
      }
    } catch {}

    // 2. ZXing フル画像
    try {
      const direct = await reader.decodeFromImageUrl(objectUrl);
      const digits = direct.getText().replace(/\D/g, '');
      if (/^97[89]\d{10}$/.test(digits)) return digits;
      if (/^192\d{10}$/.test(digits)) detected192Only = digits;
      else if (digits.length === 10 || digits.length === 13) return digits;
    } catch {}

    // 3. リサイズ・回転・上下帯クロップ（書籍裏表紙の2段バーコード上段978を優先捕捉）
    const maxSide = 1600;
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const targetW = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
    const targetH = Math.max(1, Math.round((img.naturalHeight || 1) * scale));

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');

    const tryCanvasDecode = (): string | null => {
      try {
        const res = reader.decodeFromCanvas(canvas);
        const digits = res.getText().replace(/\D/g, '');
        if (!digits) return null;
        if (/^97[89]\d{10}$/.test(digits)) return digits;
        if (/^192\d{10}$/.test(digits)) {
          detected192Only = digits;
          return null;
        }
        return digits;
      } catch {
        return null;
      }
    };

    for (const deg of [0, 90, 270, 180]) {
      const rotated = deg === 90 || deg === 270;
      const fullW = rotated ? targetH : targetW;
      const fullH = rotated ? targetW : targetH;
      canvas.width = fullW;
      canvas.height = fullH;
      ctx.save();
      ctx.clearRect(0, 0, fullW, fullH);
      ctx.translate(fullW / 2, fullH / 2);
      ctx.rotate((deg * Math.PI) / 180);
      ctx.drawImage(img, -targetW / 2, -targetH / 2, targetW, targetH);
      ctx.restore();

      const fullMatch = tryCanvasDecode();
      if (fullMatch) return fullMatch;

      // 2段バーコード対策: 上半分・中央帯・下半分を切り出して再スキャン
      const bandCanvas = document.createElement('canvas');
      const bandCtx = bandCanvas.getContext('2d');
      if (bandCtx) {
        const bandSpecs = [
          { sy: 0, sh: Math.round(fullH * 0.58) },
          { sy: Math.round(fullH * 0.22), sh: Math.round(fullH * 0.56) },
          { sy: Math.round(fullH * 0.36), sh: Math.round(fullH * 0.56) },
        ];
        for (const band of bandSpecs) {
          if (band.sh < 20) continue;
          bandCanvas.width = fullW;
          bandCanvas.height = band.sh;
          bandCtx.clearRect(0, 0, fullW, band.sh);
          bandCtx.drawImage(canvas, 0, band.sy, fullW, band.sh, 0, 0, fullW, band.sh);
          try {
            const bandRes = reader.decodeFromCanvas(bandCanvas);
            const digits = bandRes.getText().replace(/\D/g, '');
            if (/^97[89]\d{10}$/.test(digits)) return digits;
            if (/^192\d{10}$/.test(digits)) detected192Only = digits;
          } catch {}
        }
      }
    }

    if (detected192Only) return detected192Only;
    throw new Error('Barcode not found');
  };

  const handleImageFileScan = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setLookupNotice('');
    setScanHint('');
    setIsLookingUp(true);
    const objectUrl = URL.createObjectURL(file);
    try {
      const code = await decodeBarcodeWithFallbacks(objectUrl);
      if (/^192\d{10}$/.test(code)) {
        setIsLookingUp(false);
        setScanHint(
          '下段の価格バーコード（192...）のみ検出されました。上段「978」のバーコードが写るように撮影またはトリミングして再度お試しください。'
        );
        return;
      }
      setIsbnInput(code);
      await lookupBookByIsbn(code);
    } catch {
      setIsLookingUp(false);
      setLookupNotice(
        '画像からバーコードを読み取れませんでした。下の入力欄からISBN検索または手動で追加できます。'
      );
      onLookupNotFoundRef.current?.();
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  };

  useEffect(() => {
    if (isOpen) {
      setIsbnInput('');
      setLookupResult(null);
      setIsLookingUp(false);
      setScanHint('');
      setLookupNotice('');
      setImagePreviewUrl(undefined);
      setLiveCameraUnavailable(false);
      setCameraError('');
    } else {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [isOpen, stopCamera]);

  // モーダル表示中かつ未取得時は自動でバーコード比率（7cm × 3.5cm）のカメラ枠を起動
  useEffect(() => {
    if (!isOpen || lookupResult) {
      stopCamera();
      return;
    }
    const timer = setTimeout(() => {
      void startCamera();
    }, 60);
    return () => {
      clearTimeout(timer);
      stopCamera();
    };
  }, [isOpen, lookupResult, startCamera, stopCamera]);

  const handleResetScan = () => {
    setLookupResult(null);
    setImagePreviewUrl(undefined);
    setIsbnInput('');
    setLookupNotice('');
    setScanHint('');
    onBookClearedRef.current?.();
  };

  return (
    <div className="space-y-3">
      {/* ネイティブinput（iOS/iPadOSでも確実に動作するよう sr-only + label 接続） */}
      <input
        id={cameraCaptureInputId}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleImageFileScan}
        className="sr-only"
      />
      <input
        id={galleryInputId}
        type="file"
        accept="image/*"
        onChange={handleImageFileScan}
        className="sr-only"
      />

      {!lookupResult ? (
        <>
          {/* 横約7cm × 縦約3.5cm（バーコードと同じ 2:1 比率）カメラ枠 */}
          <div className="flex flex-col items-center gap-2">
            <div className="relative w-[min(100%,7cm)] aspect-[2/1] rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-950 overflow-hidden flex items-center justify-center">
              <video
                ref={videoRef}
                muted
                playsInline
                autoPlay
                className={`w-full h-full object-cover ${isCameraActive ? 'block' : 'hidden'}`}
              />

              {isCameraActive ? (
                <>
                  {/* バーコードガイドライン */}
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4">
                    <div className="w-full h-[64%] border border-white/75 rounded-sm relative flex items-center justify-center">
                      <div
                        className="w-[92%] h-[2px]"
                        style={{ backgroundColor: accentColor }}
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={stopCamera}
                    title="カメラを停止"
                    className="absolute right-1.5 bottom-1.5 px-2 py-0.5 rounded bg-black/70 text-[10px] font-semibold text-white hover:bg-black/85 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <VideoOff className="w-3 h-3" />
                    <span>停止</span>
                  </button>
                </>
              ) : (
                <div className="px-3 py-2 text-center space-y-2 w-full">
                  <p className="text-[11px] text-zinc-300 leading-snug line-clamp-2">
                    {cameraError || 'カメラを起動中...'}
                  </p>
                  <div className="flex items-center justify-center gap-2">
                    {liveCameraUnavailable ? (
                      <>
                        <label
                          htmlFor={cameraCaptureInputId}
                          role="button"
                          tabIndex={0}
                          className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-md text-[11px] font-bold cursor-pointer whitespace-nowrap"
                          style={{ backgroundColor: accentColor, color: accentForeground }}
                        >
                          <Camera className="w-3.5 h-3.5" />
                          <span>カメラで撮影</span>
                        </label>
                        <button
                          type="button"
                          disabled={isLookingUp}
                          onClick={() => void startCamera()}
                          className="inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded-md border border-zinc-600 text-[11px] font-semibold text-zinc-200 hover:bg-zinc-800 cursor-pointer whitespace-nowrap"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>再試行</span>
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={isLookingUp}
                        onClick={() => void startCamera()}
                        className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-md text-[11px] font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                        style={{ backgroundColor: accentColor, color: accentForeground }}
                      >
                        <Camera className="w-3.5 h-3.5" />
                        <span>カメラを起動</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {isLookingUp && (
                <div className="absolute inset-0 bg-black/75 flex flex-col items-center justify-center gap-1.5 text-white px-2 text-center">
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span className="text-[11px] font-semibold">4つの書籍DBを照会中...</span>
                </div>
              )}
            </div>

            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 text-center">
              上段「978」から始まる書籍バーコードを枠内に合わせてください
            </div>
          </div>

          {/* カメラの下: ファイル・ギャラリーから「読み込む」ボタン */}
          <div
            className={
              compactLayout
                ? 'flex flex-col items-stretch gap-2'
                : 'flex flex-col sm:flex-row items-stretch sm:items-center gap-2'
            }
          >
            <label
              htmlFor={galleryInputId}
              role="button"
              tabIndex={0}
              className="min-h-[40px] px-3.5 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-bold text-zinc-800 dark:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-zinc-800 inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              <FolderOpen className="w-4 h-4 shrink-0" style={{ color: accentColor }} />
              <span>読み込む（ファイル・ギャラリーから）</span>
            </label>

            <div className="flex flex-1 min-w-0 gap-1.5">
              <input
                id={isbnInputId}
                type="text"
                inputMode="numeric"
                placeholder={compactLayout ? 'ISBN直接入力 (978...)' : 'ISBN直接入力（例: 9784410105784）'}
                value={isbnInput}
                onChange={(e) => {
                  setIsbnInput(e.target.value);
                  if (lookupNotice) setLookupNotice('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    void lookupBookByIsbn(isbnInput);
                  }
                }}
                className="flex-1 min-w-0 h-[40px] px-3 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-mono tabular-nums text-zinc-900 dark:text-zinc-100 focus:outline-hidden focus:border-zinc-500"
              />
              <button
                type="button"
                disabled={isLookingUp || !isbnInput.trim()}
                onClick={() => void lookupBookByIsbn(isbnInput)}
                className="h-[40px] px-3.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-bold text-zinc-800 dark:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-zinc-800 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0 transition-colors"
              >
                {isLookingUp ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Search className="w-3.5 h-3.5" />
                )}
                <span>検索</span>
              </button>
            </div>
          </div>

          {scanHint && (
            <div className="p-2.5 rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-800 dark:text-amber-200 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{scanHint}</span>
            </div>
          )}

          {lookupNotice && (
            <div className="p-2.5 rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-900 dark:text-amber-200 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <span>{lookupNotice}</span>
            </div>
          )}
        </>
      ) : (
        /* 4つの書籍DB照合結果（書影・書誌・補完元・再スキャン） */
        <div
          className={`${
            compactLayout
              ? 'py-2.5 border-y border-zinc-200 dark:border-zinc-800'
              : 'p-3 rounded-md border border-zinc-200 dark:border-zinc-800'
          } flex gap-3 items-start`}
        >
          <div className="w-14 aspect-[3/4] rounded border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 overflow-hidden shrink-0 flex items-center justify-center">
            {imagePreviewUrl ? (
              <img
                src={imagePreviewUrl}
                alt={lookupResult.title}
                referrerPolicy="no-referrer"
                onError={() => setImagePreviewUrl(undefined)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="flex flex-col items-center justify-center gap-1 text-zinc-400 p-1 text-center">
                <BookOpen className="w-4 h-4" />
                <span className="text-[9px] leading-tight">書影なし</span>
              </div>
            )}
          </div>

          <div className="flex-1 min-w-0 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
                ISBN {lookupResult.isbn}
              </span>
              <button
                type="button"
                onClick={handleResetScan}
                className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              >
                <RefreshCw className="w-3 h-3" />
                <span>再スキャン</span>
              </button>
            </div>
            <div className="text-xs font-bold text-zinc-900 dark:text-zinc-100 leading-snug">
              {lookupResult.title}
            </div>
            {(lookupResult.author || lookupResult.publisher) && (
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                {[lookupResult.author, lookupResult.publisher].filter(Boolean).join(' · ')}
              </div>
            )}
            <div className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate">
              取得・補完:{' '}
              {lookupResult.sourceLabels && lookupResult.sourceLabels.length > 0
                ? lookupResult.sourceLabels.join(' · ')
                : '書籍DB'}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
