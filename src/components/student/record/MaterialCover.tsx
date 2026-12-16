/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { BookOpen, FileText } from 'lucide-react';
import { Material, Subject, getMaterialCategory } from '../../../domain/models/index.ts';

interface MaterialCoverProps {
  material: Material;
  subject?: Subject;
  size?: 'xs' | 'sm' | 'md';
}

export const MaterialCover: React.FC<MaterialCoverProps> = ({
  material,
  subject,
  size = 'md',
}) => {
  const [imageError, setImageError] = useState<boolean>(false);

  useEffect(() => {
    setImageError(false);
  }, [material.imageUrl]);

  const color = subject?.color || '#64748b';
  const subjectLabel = subject?.name || 'その他';
  const isTextbook = getMaterialCategory(material) === 'textbook';
  const shortTitle = material.name.replace(/\s+/g, ' ').trim();
  const hasValidImage = Boolean(material.imageUrl && !imageError);

  if (size === 'xs') {
    if (hasValidImage) {
      return (
        <div className="w-8 h-[42px] rounded border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 relative overflow-hidden shrink-0 select-none">
          <img
            src={material.imageUrl}
            alt={material.name}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImageError(true)}
            className="w-full h-full object-cover"
          />
        </div>
      );
    }

    return (
      <div
        className="w-8 h-[42px] rounded border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 relative overflow-hidden shrink-0 flex items-center justify-center select-none"
        aria-hidden="true"
      >
        <span
          className="absolute inset-y-0 left-0 w-1"
          style={{ backgroundColor: color }}
        />
        <span className="pl-1">
          {isTextbook ? (
            <BookOpen className="w-3.5 h-3.5 text-zinc-400 dark:text-zinc-500" />
          ) : (
            <FileText className="w-3.5 h-3.5 text-zinc-400 dark:text-zinc-500" />
          )}
        </span>
      </div>
    );
  }

  if (size === 'sm') {
    if (hasValidImage) {
      return (
        <div className="w-11 h-14 rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 relative overflow-hidden shrink-0 select-none">
          <img
            src={material.imageUrl}
            alt={material.name}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImageError(true)}
            className="w-full h-full object-cover"
          />
        </div>
      );
    }

    return (
      <div
        className="w-11 h-14 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 relative overflow-hidden shrink-0 flex flex-col justify-between p-1.5 select-none"
        aria-hidden="true"
      >
        <span
          className="absolute inset-y-0 left-0 w-1.5"
          style={{ backgroundColor: color }}
        />
        <span
          className="pl-1.5 text-[8px] font-bold leading-none truncate"
          style={{ color }}
        >
          {subjectLabel}
        </span>
        <div className="pl-1.5 flex items-center justify-center flex-1">
          {isTextbook ? (
            <BookOpen className="w-4 h-4 text-zinc-400 dark:text-zinc-500" />
          ) : (
            <FileText className="w-4 h-4 text-zinc-400 dark:text-zinc-500" />
          )}
        </div>
        <span className="pl-1.5 text-[7px] font-semibold text-zinc-500 dark:text-zinc-400 leading-none truncate">
          {shortTitle}
        </span>
      </div>
    );
  }

  if (hasValidImage) {
    return (
      <div className="w-20 h-26 sm:w-22 sm:h-28 mx-auto rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 relative overflow-hidden select-none">
        <img
          src={material.imageUrl}
          alt={material.name}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setImageError(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className="w-20 h-26 sm:w-22 sm:h-28 mx-auto rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/90 relative overflow-hidden flex flex-col justify-between p-2.5 select-none"
      aria-hidden="true"
    >
      {/* 背表紙カラーライン */}
      <span
        className="absolute inset-y-0 left-0 w-2"
        style={{ backgroundColor: color }}
      />
      {/* 上部教科名 */}
      <div className="pl-2 flex items-center justify-between gap-1">
        <span
          className="text-[10px] font-bold leading-none tracking-tight truncate"
          style={{ color }}
        >
          {subjectLabel}
        </span>
      </div>

      {/* 中央アクセントアイコン */}
      <div
        className="ml-2 my-auto w-9 h-9 rounded-md flex items-center justify-center"
        style={{ backgroundColor: `${color}1A`, color }}
      >
        {isTextbook ? <BookOpen className="w-4.5 h-4.5" /> : <FileText className="w-4.5 h-4.5" />}
      </div>

      {/* 下部書名マイクロライン */}
      <div className="pl-2 text-[9px] font-bold text-zinc-700 dark:text-zinc-200 leading-tight line-clamp-2 text-left">
        {shortTitle}
      </div>
    </div>
  );
};
