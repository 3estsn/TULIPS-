/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  Menu,
  Home,
  PlusCircle,
  BarChart3,
  CalendarCheck,
  Settings,
  Users,
  ClipboardList,
  BookOpen,
  Layers,
  ShieldCheck,
  UserCog,
  type LucideIcon,
} from 'lucide-react';
import { NavTab, useApp } from '../../context/AppContext.tsx';

export const Sidebar: React.FC = () => {
  const {
    currentUser,
    activeTab,
    setActiveTab,
    isSidebarCollapsed,
    toggleSidebar,
    accentColor,
    accentForeground,
  } = useApp();

  const [avatarBroken, setAvatarBroken] = useState(false);

  useEffect(() => {
    setAvatarBroken(false);
  }, [currentUser?.avatarUrl, currentUser?.id]);

  const isSystem = currentUser?.role === 'system';
  const isTeacher = currentUser?.role === 'teacher';

  const studentMenuItems: { id: NavTab; label: string; icon: LucideIcon }[] = [
    { id: 'home', label: 'ホーム', icon: Home },
    { id: 'record', label: '記録する', icon: PlusCircle },
    { id: 'stats', label: '統計', icon: BarChart3 },
    { id: 'schedule', label: '計画・タスク', icon: CalendarCheck },
    { id: 'settings', label: '設定', icon: Settings },
  ];

  const teacherMenuItems: { id: NavTab; label: string; icon: LucideIcon }[] = [
    { id: 'teacher_stats', label: '生徒学習統計', icon: Users },
    { id: 'teacher_tasks', label: '課題配信', icon: ClipboardList },
    { id: 'teacher_materials', label: '教材構造マスター', icon: Layers },
    { id: 'settings', label: '設定', icon: Settings },
  ];

  const systemMenuItems: { id: NavTab; label: string; icon: LucideIcon }[] = [
    { id: 'system_users', label: 'アカウント管理', icon: UserCog },
    { id: 'system_portal', label: 'システム管理', icon: ShieldCheck },
    { id: 'teacher_stats', label: '教員画面', icon: Users },
    { id: 'home', label: '生徒画面', icon: Home },
    { id: 'settings', label: '設定', icon: Settings },
  ];

  const menuItems = isSystem ? systemMenuItems : isTeacher ? teacherMenuItems : studentMenuItems;

  return (
    <aside
      className={`hidden md:flex flex-col border-r transition-all duration-200 select-none ${
        isSidebarCollapsed ? 'w-16' : 'w-60'
      } bg-zinc-50/70 dark:bg-zinc-900/80 border-zinc-200 dark:border-zinc-800 shrink-0 h-full z-30`}
    >
      {/* スリムなブランドヘッダー ＆ 折りたたみボタン */}
      <div
        className={`h-13 flex items-center px-3 border-b border-zinc-200 dark:border-zinc-800 shrink-0 ${
          isSidebarCollapsed ? 'justify-center' : 'justify-between'
        }`}
      >
        {!isSidebarCollapsed && (
          <div className="flex items-center space-x-2.5 overflow-hidden px-1">
            <div
              className="w-7 h-7 rounded-md flex items-center justify-center font-bold shrink-0"
              style={{ backgroundColor: accentColor, color: accentForeground }}
            >
              {isSystem ? <ShieldCheck className="w-4 h-4" /> : <BookOpen className="w-4 h-4" />}
            </div>
            <span className="font-bold text-sm tracking-tight text-zinc-900 dark:text-zinc-100 whitespace-nowrap truncate">
              TULIPS
            </span>
          </div>
        )}

        <button
          onClick={toggleSidebar}
          aria-label="メニュー開閉"
          title={isSidebarCollapsed ? 'メニューを展開' : 'メニューを収納'}
          className="p-1.5 rounded-md text-zinc-500 hover:text-zinc-900 hover:bg-zinc-200/60 dark:text-zinc-400 dark:hover:text-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
        >
          <Menu className="w-4 h-4" />
        </button>
      </div>

      {/* システム管理者用：コンパクトモノクロ画面切替スイッチャー */}
      {!isSidebarCollapsed && isSystem && (
        <div className="px-3 pt-3">
          <div className="grid grid-cols-3 gap-1 p-1 rounded-md bg-zinc-200/70 dark:bg-zinc-800/80 text-[11px]">
            <button
              onClick={() => setActiveTab('home')}
              className={`px-1.5 py-1 rounded text-center font-semibold transition-colors cursor-pointer truncate ${
                activeTab === 'home' || activeTab === 'record' || activeTab === 'stats' || activeTab === 'schedule'
                  ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100'
                  : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              生徒
            </button>
            <button
              onClick={() => setActiveTab('teacher_stats')}
              className={`px-1.5 py-1 rounded text-center font-semibold transition-colors cursor-pointer truncate ${
                activeTab === 'teacher_stats' || activeTab === 'teacher_tasks' || activeTab === 'teacher_materials'
                  ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100'
                  : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              教員
            </button>
            <button
              onClick={() => setActiveTab('system_users')}
              className={`px-1.5 py-1 rounded text-center font-semibold transition-colors cursor-pointer truncate ${
                activeTab === 'system_users' || activeTab === 'system_portal'
                  ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100'
                  : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              管理
            </button>
          </div>
        </div>
      )}

      {/* ナビゲーションメニュー */}
      <nav className="flex-1 px-2.5 py-3 space-y-0.5 overflow-y-auto overscroll-contain">
        {menuItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              title={isSidebarCollapsed ? item.label : undefined}
              className={`w-full flex items-center rounded-md text-xs transition-colors duration-150 cursor-pointer ${
                isSidebarCollapsed ? 'justify-center px-0 py-2.5' : 'px-3 py-2 space-x-2.5'
              } ${
                isActive
                  ? 'bg-zinc-200/70 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50 font-bold'
                  : 'text-zinc-600 font-medium hover:text-zinc-900 hover:bg-zinc-200/40 dark:text-zinc-400 dark:hover:text-zinc-200 dark:hover:bg-zinc-800/50'
              }`}
            >
              <Icon
                className={`w-4 h-4 shrink-0 transition-colors ${
                  isActive ? '' : 'text-zinc-500 dark:text-zinc-400'
                }`}
                style={{ color: isActive ? accentColor : undefined }}
              />
              {!isSidebarCollapsed && (
                <span className="truncate">{item.label}</span>
              )}
            </button>
          );
        })}
      </nav>

      {/* 控えめな下部ユーザー情報 */}
      <div className="p-2.5 border-t border-zinc-200 dark:border-zinc-800">
        <div
          onClick={() => setActiveTab('settings')}
          className={`flex items-center rounded-md p-2 cursor-pointer hover:bg-zinc-200/50 dark:hover:bg-zinc-800/60 transition-colors ${
            isSidebarCollapsed ? 'justify-center' : 'space-x-2.5'
          }`}
        >
          {currentUser?.avatarUrl && !avatarBroken ? (
            <img
              src={currentUser.avatarUrl}
              alt={currentUser.name || 'ユーザー'}
              referrerPolicy="no-referrer"
              onError={() => setAvatarBroken(true)}
              className="w-7 h-7 rounded-full object-cover border border-zinc-200 dark:border-zinc-700 shrink-0"
            />
          ) : (
            <div
              className="w-7 h-7 rounded-full flex items-center justify-center font-bold text-xs shrink-0"
              style={{ backgroundColor: accentColor, color: accentForeground }}
            >
              {currentUser?.name ? currentUser.name.charAt(0) : 'U'}
            </div>
          )}
          {!isSidebarCollapsed && (
            <div className="flex-1 min-w-0 overflow-hidden">
              <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate whitespace-nowrap">
                {currentUser?.name || 'ログイン中'}
              </div>
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate whitespace-nowrap font-mono tabular-nums">
                {isSystem
                  ? '管理者'
                  : isTeacher
                  ? `教員 · ${currentUser?.classRoom || '担当教諭'}`
                  : `生徒 · ${currentUser?.grade || 2}年${currentUser?.classRoom || '1組'}${currentUser?.studentNumber ? ` ${currentUser.studentNumber}番` : ''}`}
              </div>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};
