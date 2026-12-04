/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

const SESSION_UID_COOKIE = 'tulips_uid';
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days

function buildCookieAttributes(maxAge: number): string {
  const isHttps = typeof window !== 'undefined' && window.location.protocol === 'https:';
  return isHttps
    ? `Path=/; Max-Age=${maxAge}; SameSite=None; Secure`
    : `Path=/; Max-Age=${maxAge}; SameSite=Lax`;
}

export function setClientSessionUidCookie(uid: string): void {
  if (typeof document === 'undefined' || !uid) return;
  document.cookie = `${SESSION_UID_COOKIE}=${encodeURIComponent(uid)}; ${buildCookieAttributes(SESSION_MAX_AGE_SECONDS)}`;
}

export function getClientSessionUidCookie(): string | null {
  if (typeof document === 'undefined') return null;
  const cookies = document.cookie ? document.cookie.split('; ') : [];
  for (const item of cookies) {
    const eqIndex = item.indexOf('=');
    if (eqIndex === -1) continue;
    const key = item.slice(0, eqIndex).trim();
    if (key === SESSION_UID_COOKIE) {
      const value = item.slice(eqIndex + 1).trim();
      return value ? decodeURIComponent(value) : null;
    }
  }
  return null;
}

export function clearClientSessionUidCookie(): void {
  if (typeof document === 'undefined') return;
  document.cookie = `${SESSION_UID_COOKIE}=; ${buildCookieAttributes(0)}`;
}
