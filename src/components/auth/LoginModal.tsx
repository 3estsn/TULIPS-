/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { useApp } from '../../context/AppContext.tsx';
import { User as UserIcon, Check, ArrowRight, RefreshCw, AlertCircle } from 'lucide-react';

export const LoginModal: React.FC = () => {
  const { loginWithGoogle, accentColor, accentForeground } = useApp();
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string>('');

  const handleGoogleLogin = async () => {
    setErrorMessage('');
    setIsLoading(true);
    try {
      await loginWithGoogle('student');
    } catch (err: any) {
      console.error('Google login error:', err);
      setErrorMessage(err?.message || 'Googleアカウントでのログインに失敗しました。もう一度お試しください。');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-zinc-50/95 dark:bg-zinc-950/95 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto overscroll-contain">
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl max-w-lg w-full p-6 sm:p-8 shadow-2xl space-y-6 my-auto">
        {/* 見出し（既存の見出しを維持） */}
        <div className="text-center space-y-1.5">
          <h1 className="text-2xl sm:text-3xl font-black text-zinc-900 dark:text-zinc-100 tracking-tight">
            おかえりなさい！
          </h1>
          <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 font-medium">
            またお会いしましたね
          </p>
          <div className="pt-2 text-xs font-semibold text-zinc-600 dark:text-zinc-300">
            ご利用のアカウントでログインしてください
          </div>
        </div>

        {/* 生徒アカウント（単一選択カード・他ロール選択ボタンは非表示） */}
        <div className="p-4 rounded-xl border border-emerald-500 ring-2 ring-emerald-500/20 bg-emerald-50/70 dark:bg-emerald-950/30 shadow-xs flex items-start justify-between gap-3">
          <div className="flex items-start space-x-3.5">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 shadow-2xs mt-0.5 bg-emerald-100 dark:bg-emerald-900/50 text-emerald-600 dark:text-emerald-400">
              <UserIcon className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="font-bold text-sm text-zinc-900 dark:text-zinc-100">
                  生徒アカウント
                </span>
                <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                  · 生徒画面専用
                </span>
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 leading-relaxed">
                日々の学習記録の登録、タイマー計測、統計グラフ、日割り計画タスクのチェック
              </p>
            </div>
          </div>

          <div className="flex items-center shrink-0 self-center">
            <div className="w-5 h-5 rounded-full flex items-center justify-center bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900">
              <Check className="w-3 h-3 stroke-[3]" />
            </div>
          </div>
        </div>

        {errorMessage && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-medium flex items-start space-x-2">
            <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Firebase Googleアカウント連携ログイン実行ボタン */}
        <div className="pt-1 space-y-2.5">
          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={isLoading}
            className="w-full py-3.5 px-5 rounded-xl font-bold text-sm shadow-md hover:opacity-95 transition-all cursor-pointer flex items-center justify-center space-x-2.5 disabled:opacity-50"
            style={{ backgroundColor: accentColor, color: accentForeground }}
          >
            {isLoading ? (
              <RefreshCw className="w-5 h-5 animate-spin" />
            ) : (
              <>
                <span className="w-5 h-5 rounded-full bg-white text-zinc-900 flex items-center justify-center shrink-0 shadow-2xs">
                  <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.37 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.37 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                    />
                  </svg>
                </span>
                <span>Googleアカウントでログイン</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>

          <p className="text-[11px] text-center text-zinc-500 dark:text-zinc-400 leading-relaxed">
            ※ メールアドレス・パスワードを入力せず、Googleアカウントからそのままログインできます。
          </p>
        </div>
      </div>
    </div>
  );
};
