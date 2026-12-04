/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { BookOpen, GraduationCap, Sun, Moon, WifiOff } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';

export const Header: React.FC = () => {
  const { currentUser, accentColor, accentForeground, theme, setTheme } = useApp();
  const isTeacher = currentUser?.role === 'teacher';
  const [isOffline, setIsOffline] = useState(!navigator.onLine);

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return (
    <header className="h-14 sm:h-16 border-b border-zinc-200 dark:border-zinc-800 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md sticky top-0 z-20 px-4 sm:px-6 flex items-center justify-between">
      {/* モバイル用ブランド表示 */}
      <div className="flex items-center space-x-2 md:hidden">
        <div
          className="w-8 h-8 rounded-lg flex items-center justify-center font-bold text-sm shadow-xs"
          style={{ backgroundColor: accentColor, color: accentForeground }}
        >
          <BookOpen className="w-4 h-4" />
        </div>
        <span className="font-extrabold text-base tracking-tight text-zinc-900 dark:text-zinc-100">
          TULIPS
        </span>
      </div>

      <div className="hidden md:block">
        <span className="text-xs font-semibold text-zinc-400">高校生向け学習記録システム</span>
      </div>

      {/* 右側アクション：ロール表示・切替 ＆ テーマ切替 */}
      <div className="flex items-center space-x-2 sm:space-x-3">
        {isOffline && (
          <div className="flex items-center space-x-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800">
            <WifiOff className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">オフライン（ローカル保存）</span>
            <span className="sm:hidden">オフライン</span>
          </div>
        )}
        {currentUser?.role === 'system' ? (
          <div className="flex items-center space-x-1.5 px-1 text-xs font-bold text-indigo-700 dark:text-indigo-300 max-w-[180px] sm:max-w-[260px]">
            <GraduationCap className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              管理者{currentUser?.name ? ` · ${currentUser.name}` : ''}
            </span>
          </div>
        ) : isTeacher ? (
          <div className="flex items-center space-x-1.5 px-1 text-xs font-bold text-amber-700 dark:text-amber-300 max-w-[180px] sm:max-w-[260px]">
            <GraduationCap className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              教員専用{currentUser?.name ? ` · ${currentUser.name}` : ''}
            </span>
          </div>
        ) : (
          <div className="flex items-center space-x-1.5 px-1 text-xs font-bold text-emerald-700 dark:text-emerald-300 max-w-[180px] sm:max-w-[260px]">
            <GraduationCap className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              生徒専用{currentUser?.name ? ` · ${currentUser.name}` : ''}
            </span>
          </div>
        )}

        {/* テーマ切替アイコン */}
        <button
          onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
          className="p-2 rounded-xl text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          title={theme === 'light' ? 'ダークモードへ' : 'ライトモードへ'}
          aria-label="テーマ切替"
        >
          {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
        </button>
      </div>
    </header>
  );
};
