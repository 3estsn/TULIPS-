/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useId, useRef, useState } from 'react';
import { BookOpen, Camera, Image as ImageIcon, Link2, Loader2, Trash2 } from 'lucide-react';
import { normalizeManualCoverUrl, processCoverImageFile } from '../../utils/coverImageUtils.ts';

interface MaterialCoverPickerProps {
  imageUrl?: string;
  onChangeImageUrl: (nextUrl: string | undefined) => void;
  titleHint?: string;
  subjectColor?: string;
  subjectName?: string;
  accentColor: string;
  compact?: boolean;
}

export const MaterialCoverPicker: React.FC<MaterialCoverPickerProps> = ({
  imageUrl,
  onChangeImageUrl,
  titleHint,
  subjectColor = '#64748b',
  subjectName = '教材',
  accentColor,
  compact = false,
}) => {
  const uid = useId();
  const fileInputId = `cover-file-${uid}`;
  const cameraInputId = `cover-camera-${uid}`;

  const [urlInput, setUrlInput] = useState<string>(
    imageUrl && !imageUrl.startsWith('data:') ? imageUrl : ''
  );
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [previewError, setPreviewError] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [showUrlField, setShowUrlField] = useState<boolean>(
    Boolean(imageUrl && !imageUrl.startsWith('data:'))
  );

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setPreviewError(false);
    if (!imageUrl) {
      setUrlInput('');
    } else if (!imageUrl.startsWith('data:')) {
      setUrlInput(imageUrl);
    } else {
      setUrlInput('');
    }
  }, [imageUrl]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMsg('');
    setIsProcessing(true);
    try {
      const compressedDataUrl = await processCoverImageFile(file);
      setPreviewError(false);
      setUrlInput('');
      onChangeImageUrl(compressedDataUrl);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : '表紙画像の読み込みに失敗しました。'
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const handleApplyUrl = () => {
    const trimmed = urlInput.trim();
    if (!trimmed) {
      setErrorMsg('画像URLを入力してください。');
      return;
    }
    const normalized = normalizeManualCoverUrl(trimmed);
    if (!normalized) {
      setErrorMsg('https:// または / で始まる有効な画像URLを入力してください。');
      return;
    }
    setErrorMsg('');
    setPreviewError(false);
    onChangeImageUrl(normalized);
  };

  const handleClear = () => {
    setErrorMsg('');
    setPreviewError(false);
    setUrlInput('');
    onChangeImageUrl(undefined);
  };

  const hasImage = Boolean(imageUrl && !previewError);

  return (
    <div className="space-y-2.5">
      <div className="flex items-start gap-3.5">
        {/* 書籍縦長プレビュー (3:4) */}
        <div
          className={`${
            compact ? 'w-16' : 'w-20'
          } aspect-[3/4] rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 relative overflow-hidden shrink-0 flex items-center justify-center`}
        >
          {hasImage ? (
            <img
              src={imageUrl}
              alt={titleHint || '表紙画像プレビュー'}
              referrerPolicy="no-referrer"
              onError={() => {
                setPreviewError(true);
                setErrorMsg('指定されたURLの画像を読み込めませんでした。');
              }}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex flex-col justify-between p-2 relative bg-white dark:bg-zinc-900">
              <span
                className="absolute inset-y-0 left-0 w-1.5"
                style={{ backgroundColor: subjectColor }}
              />
              <span
                className="pl-1.5 text-[9px] font-bold truncate"
                style={{ color: subjectColor }}
              >
                {subjectName}
              </span>
              <div className="pl-1.5 my-auto flex justify-center">
                <BookOpen className="w-5 h-5 text-zinc-300 dark:text-zinc-600" />
              </div>
              <span className="pl-1.5 text-[8px] font-semibold text-zinc-400 truncate">
                {titleHint || '表紙未設定'}
              </span>
            </div>
          )}

          {isProcessing && (
            <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
              <Loader2 className="w-4 h-4 text-white animate-spin" />
            </div>
          )}
        </div>

        {/* 操作コントロール */}
        <div className="flex-1 min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <input
              ref={fileInputRef}
              id={fileInputId}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="sr-only"
            />
            <label
              htmlFor={fileInputId}
              className="inline-flex items-center space-x-1.5 px-2.5 py-1.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 text-xs font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              <ImageIcon className="w-3.5 h-3.5 shrink-0" style={{ color: accentColor }} />
              <span>{compact ? '画像を選択' : '端末から画像を選択'}</span>
            </label>

            <input
              ref={cameraInputRef}
              id={cameraInputId}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleFileChange}
              className="sr-only"
            />
            <label
              htmlFor={cameraInputId}
              className="inline-flex items-center space-x-1.5 px-2.5 py-1.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 text-xs font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              <Camera className="w-3.5 h-3.5 shrink-0" />
              <span>カメラ撮影</span>
            </label>

            <button
              type="button"
              onClick={() => setShowUrlField((prev) => !prev)}
              className={`inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-md border text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                showUrlField
                  ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
                  : 'border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
              }`}
            >
              <Link2 className="w-3.5 h-3.5 shrink-0" />
              <span>URL指定</span>
            </button>

            {imageUrl && (
              <button
                type="button"
                onClick={handleClear}
                className="inline-flex items-center space-x-1 px-2 py-1.5 rounded-md border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                <span>削除</span>
              </button>
            )}
          </div>

          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
            {compact
              ? '写真アップロード・URL指定で表紙を設定できます（自動最適化）。'
              : 'バーコード照会で見つからない教材も、写真アップロードや画像URLで表紙を設定できます（自動で最適化されます）。'}
          </p>

          {showUrlField && (
            <div className="flex items-center gap-1.5 pt-0.5">
              <input
                type="url"
                value={urlInput}
                onChange={(e) => {
                  setUrlInput(e.target.value);
                  if (errorMsg) setErrorMsg('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleApplyUrl();
                  }
                }}
                placeholder="https://example.com/book-cover.jpg"
                className="flex-1 min-w-0 px-2.5 py-1.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-xs font-mono focus:outline-hidden"
              />
              <button
                type="button"
                onClick={handleApplyUrl}
                className="px-3 py-1.5 rounded-md bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-bold hover:opacity-90 cursor-pointer whitespace-nowrap shrink-0"
              >
                適用
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="text-[11px] text-rose-600 dark:text-rose-400 font-medium">
              {errorMsg}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
