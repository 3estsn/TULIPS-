/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Home, BarChart3, Plus, CalendarCheck, Trophy, Settings, Users, ClipboardList, ShieldCheck, UserCog } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';

export const BottomNav: React.FC = () => {
  const { currentUser, activeTab, setActiveTab, accentColor, accentForeground } = useApp();
  const isSystem = currentUser?.role === 'system';
  const isTeacher = currentUser?.role === 'teacher';

  if (isSystem) {
    return (
      <nav
        aria-label="モバイルナビゲーション"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-sm border-t border-zinc-200 dark:border-zinc-800 px-2 pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom,0px))] flex items-center justify-around"
      >
        <button
          onClick={() => setActiveTab('system_users')}
          className={`flex flex-col items-center py-1 px-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
            activeTab === 'system_users'
              ? 'text-zinc-900 dark:text-zinc-100 font-bold'
              : 'text-zinc-500 dark:text-zinc-400'
          }`}
          style={{ color: activeTab === 'system_users' ? accentColor : undefined }}
        >
          <UserCog className="w-5 h-5 mb-0.5" />
          <span className="text-[10px]">アカウント</span>
        </button>

        <button
          onClick={() => setActiveTab('system_portal')}
          className={`flex flex-col items-center py-1 px-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
            activeTab === 'system_portal' || activeTab === 'system_rank_animations'
              ? 'text-zinc-900 dark:text-zinc-100 font-bold'
              : 'text-zinc-500 dark:text-zinc-400'
          }`}
          style={{
            color:
              activeTab === 'system_portal' || activeTab === 'system_rank_animations'
                ? accentColor
                : undefined,
          }}
        >
          <ShieldCheck className="w-5 h-5 mb-0.5" />
          <span className="text-[10px]">システム</span>
        </button>

        <button
          onClick={() => setActiveTab('teacher_stats')}
          className={`flex flex-col items-center py-1 px-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
            activeTab === 'teacher_stats' || activeTab === 'teacher_tasks' || activeTab === 'teacher_materials'
              ? 'text-zinc-900 dark:text-zinc-100 font-bold'
              : 'text-zinc-500 dark:text-zinc-400'
          }`}
          style={{ color: (activeTab === 'teacher_stats' || activeTab === 'teacher_tasks' || activeTab === 'teacher_materials') ? accentColor : undefined }}
        >
          <Users className="w-5 h-5 mb-0.5" />
          <span className="text-[10px]">教員画面</span>
        </button>

        <button
          onClick={() => setActiveTab('home')}
          className={`flex flex-col items-center py-1 px-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
            activeTab === 'home' || activeTab === 'record' || activeTab === 'stats' || activeTab === 'schedule' || activeTab === 'ranking'
              ? 'text-zinc-900 dark:text-zinc-100 font-bold'
              : 'text-zinc-500 dark:text-zinc-400'
          }`}
          style={{ color: (activeTab === 'home' || activeTab === 'record' || activeTab === 'stats' || activeTab === 'schedule' || activeTab === 'ranking') ? accentColor : undefined }}
        >
          <Home className="w-5 h-5 mb-0.5" />
          <span className="text-[10px]">生徒画面</span>
        </button>

        <button
          onClick={() => setActiveTab('settings')}
          className={`flex flex-col items-center py-1 px-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
            activeTab === 'settings'
              ? 'text-zinc-900 dark:text-zinc-100 font-bold'
              : 'text-zinc-500 dark:text-zinc-400'
          }`}
          style={{ color: activeTab === 'settings' ? accentColor : undefined }}
        >
          <Settings className="w-5 h-5 mb-0.5" />
          <span className="text-[10px]">設定</span>
        </button>
      </nav>
    );
  }

  if (isTeacher) {
    return (
      <nav
        aria-label="モバイルナビゲーション"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-sm border-t border-zinc-200 dark:border-zinc-800 px-3 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))]"
      >
        <div className="grid grid-cols-3 items-center w-full max-w-md mx-auto">
          <div className="flex justify-center">
            <button
              onClick={() => setActiveTab('teacher_stats')}
              className={`flex flex-col items-center py-1 px-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                activeTab === 'teacher_stats'
                  ? 'text-zinc-900 dark:text-zinc-100 font-bold'
                  : 'text-zinc-500 dark:text-zinc-400'
              }`}
              style={{ color: activeTab === 'teacher_stats' ? accentColor : undefined }}
            >
              <Users className="w-5 h-5 mb-0.5" />
              <span className="text-[11px]">生徒統計</span>
            </button>
          </div>

          <div className="flex justify-center">
            <button
              onClick={() => setActiveTab('teacher_tasks')}
              aria-label="課題配信"
              className="flex flex-col items-center -top-3 relative cursor-pointer group"
            >
              <div
                className="w-12 h-12 rounded-md flex items-center justify-center ring-4 ring-white dark:ring-zinc-950 border border-black/10 dark:border-white/10 transition-transform duration-150 active:scale-95"
                style={{ backgroundColor: accentColor, color: accentForeground }}
              >
                <ClipboardList className="w-5 h-5 stroke-[2]" />
              </div>
              <span
                className="text-[11px] font-bold mt-0.5"
                style={{ color: activeTab === 'teacher_tasks' ? accentColor : undefined }}
              >
                課題配信
              </span>
            </button>
          </div>

          <div className="flex justify-center">
            <button
              onClick={() => setActiveTab('settings')}
              className={`flex flex-col items-center py-1 px-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                activeTab === 'settings'
                  ? 'text-zinc-900 dark:text-zinc-100 font-bold'
                  : 'text-zinc-500 dark:text-zinc-400'
              }`}
              style={{ color: activeTab === 'settings' ? accentColor : undefined }}
            >
              <Settings className="w-5 h-5 mb-0.5" />
              <span className="text-[11px]">設定</span>
            </button>
          </div>
        </div>
      </nav>
    );
  }

  return (
    <nav
      aria-label="モバイルナビゲーション"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-sm border-t border-zinc-200 dark:border-zinc-800 px-1 pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom,0px))] grid grid-cols-6 items-center"
    >
      <button
        onClick={() => setActiveTab('home')}
        className={`flex flex-col items-center justify-center min-h-[44px] py-1 px-0.5 rounded-md text-xs font-medium transition-colors cursor-pointer min-w-0 ${
          activeTab === 'home'
            ? 'text-zinc-900 dark:text-zinc-100 font-bold'
            : 'text-zinc-500 dark:text-zinc-400'
        }`}
        style={{ color: activeTab === 'home' ? accentColor : undefined }}
      >
        <Home className="w-5 h-5 mb-0.5 shrink-0" />
        <span className="text-[10px] tracking-tighter whitespace-nowrap">ホーム</span>
      </button>

      <button
        onClick={() => setActiveTab('stats')}
        className={`flex flex-col items-center justify-center min-h-[44px] py-1 px-0.5 rounded-md text-xs font-medium transition-colors cursor-pointer min-w-0 ${
          activeTab === 'stats'
            ? 'text-zinc-900 dark:text-zinc-100 font-bold'
            : 'text-zinc-500 dark:text-zinc-400'
        }`}
        style={{ color: activeTab === 'stats' ? accentColor : undefined }}
      >
        <BarChart3 className="w-5 h-5 mb-0.5 shrink-0" />
        <span className="text-[10px] tracking-tighter whitespace-nowrap">統計</span>
      </button>

      <button
        onClick={() => setActiveTab('record')}
        aria-label="記録する"
        className="flex flex-col items-center justify-center -top-2.5 relative cursor-pointer group min-w-0"
      >
        <div
          className="w-11 h-11 rounded-md flex items-center justify-center ring-4 ring-white dark:ring-zinc-950 border border-black/10 dark:border-white/10 transition-transform duration-150 active:scale-95 shrink-0"
          style={{ backgroundColor: accentColor, color: accentForeground }}
        >
          <Plus className="w-5 h-5 stroke-[2.5]" />
        </div>
        <span
          className="text-[10px] tracking-tighter font-bold mt-0.5 whitespace-nowrap"
          style={{ color: activeTab === 'record' ? accentColor : undefined }}
        >
          記録する
        </span>
      </button>

      <button
        onClick={() => setActiveTab('schedule')}
        className={`flex flex-col items-center justify-center min-h-[44px] py-1 px-0.5 rounded-md text-xs font-medium transition-colors cursor-pointer min-w-0 ${
          activeTab === 'schedule'
            ? 'text-zinc-900 dark:text-zinc-100 font-bold'
            : 'text-zinc-500 dark:text-zinc-400'
        }`}
        style={{ color: activeTab === 'schedule' ? accentColor : undefined }}
      >
        <CalendarCheck className="w-5 h-5 mb-0.5 shrink-0" />
        <span className="text-[10px] tracking-tighter whitespace-nowrap">計画</span>
      </button>

      <button
        onClick={() => setActiveTab('ranking')}
        className={`flex flex-col items-center justify-center min-h-[44px] py-1 px-0.5 rounded-md text-xs font-medium transition-colors cursor-pointer min-w-0 ${
          activeTab === 'ranking'
            ? 'text-zinc-900 dark:text-zinc-100 font-bold'
            : 'text-zinc-500 dark:text-zinc-400'
        }`}
        style={{ color: activeTab === 'ranking' ? accentColor : undefined }}
      >
        <Trophy className="w-5 h-5 mb-0.5 shrink-0" />
        <span className="text-[10px] tracking-tighter whitespace-nowrap">ランキング</span>
      </button>

      <button
        onClick={() => setActiveTab('settings')}
        className={`flex flex-col items-center justify-center min-h-[44px] py-1 px-0.5 rounded-md text-xs font-medium transition-colors cursor-pointer min-w-0 ${
          activeTab === 'settings'
            ? 'text-zinc-900 dark:text-zinc-100 font-bold'
            : 'text-zinc-500 dark:text-zinc-400'
        }`}
        style={{ color: activeTab === 'settings' ? accentColor : undefined }}
      >
        <Settings className="w-5 h-5 mb-0.5 shrink-0" />
        <span className="text-[10px] tracking-tighter whitespace-nowrap">設定</span>
      </button>
    </nav>
  );
};
