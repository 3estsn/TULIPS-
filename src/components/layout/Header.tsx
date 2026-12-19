/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { BookOpen, Sun, Moon, WifiOff } from 'lucide-react';
import { NavTab, useApp } from '../../context/AppContext.tsx';

const TAB_LABELS: Record<NavTab, string> = {
  home: 'ホーム',
  record: '記録する',
  stats: '統計',
  schedule: '計画・タスク',
  ranking: 'ランキング',
  settings: '設定',
  teacher_stats: '生徒学習統計',
  teacher_tasks: '課題配信',
  teacher_materials: '教材管理',
  system_portal: 'システム管理',
  system_users: 'アカウント管理',
  system_rank_animations: '昇段演出案',
};

export const Header: React.FC = () => {
  const { currentUser, activeTab, accentColor, accentForeground, theme, setTheme } = useApp();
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

  const currentTabLabel = TAB_LABELS[activeTab] || 'ホーム';
  const roleLabel =
    currentUser?.role === 'system'
      ? '管理者'
      : currentUser?.role === 'teacher'
      ? '教員'
      : '生徒';

  return (
    <header className="h-13 border-b border-zinc-200 dark:border-zinc-800 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-sm sticky top-0 z-20 px-4 sm:px-6 flex items-center justify-between shrink-0">
      {/* 左側：モバイル用アイコン＋パンくずタイトル */}
      <div className="flex items-center space-x-2.5 min-w-0">
        <div
          className="w-6 h-6 rounded-md flex items-center justify-center md:hidden shrink-0"
          style={{ backgroundColor: accentColor, color: accentForeground }}
        >
          <BookOpen className="w-3.5 h-3.5" />
        </div>
        <span className="text-sm font-bold tracking-tight text-zinc-900 dark:text-zinc-100 truncate">
          TULIPS <span className="text-zinc-400 dark:text-zinc-500 font-normal mx-0.5">/</span> {currentTabLabel}
        </span>
      </div>

      {/* 右側：控えめなユーザー表示 ＆ テーマ切替 */}
      <div className="flex items-center space-x-2 sm:space-x-3 shrink-0">
        {isOffline && (
          <div className="flex items-center space-x-1.5 px-2 py-1 rounded-md text-[11px] font-semibold bg-zinc-100 text-zinc-800 border border-zinc-300 dark:bg-zinc-900 dark:text-zinc-200 dark:border-zinc-700">
            <WifiOff className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">オフライン保存</span>
            <span className="sm:hidden">オフライン</span>
          </div>
        )}

        <span className="hidden sm:inline text-xs font-medium text-zinc-500 dark:text-zinc-400 truncate max-w-[220px]">
          {roleLabel}{currentUser?.name ? ` · ${currentUser.name}` : ''}
        </span>

        <button
          onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
          className="p-1.5 rounded-md text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          title={theme === 'light' ? 'ダークモードへ' : 'ライトモードへ'}
          aria-label="テーマ切替"
        >
          {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
        </button>
      </div>
    </header>
  );
};
