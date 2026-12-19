/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  Lock,
  Maximize2,
  Play,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { RANK_TIERS, RankTier } from '../../utils/rankCalculator.ts';
import { RankSquareBadge } from '../student/RankingView.tsx';

type ProposalId = 'stamp' | 'flip' | 'cutin' | 'trace' | 'toast';

interface TransitionScenario {
  id: string;
  label: string;
  note: string;
  fromId: string;
  toId: string;
}

interface AnimationProposal {
  id: ProposalId;
  number: number;
  title: string;
  subtitle: string;
  description: string;
  durationLabel: string;
  durationMs: number;
  presenceLabel: string;
  nonBlockingLabel: string;
  bestFor: string;
  highlights: string[];
}

const SCENARIOS: TransitionScenario[] = [
  { id: 'first', label: '原点 → 初志', note: '初の昇格', fromId: 'genten', toId: 'shoshi' },
  { id: 'kyu', label: '十級 → 九級', note: '初の倍率付与', fromId: 'kyu_10', toId: 'kyu_9' },
  { id: 'dan', label: '一級 → 初段', note: '級から段への節目', fromId: 'kyu_1', toId: 'dan_1' },
  { id: 'mid_dan', label: '五段 → 六段', note: '二桁倍率到達', fromId: 'dan_5', toId: 'dan_6' },
  { id: 'master', label: '十段 → 刻励位', note: '最高段位到達', fromId: 'dan_10', toId: 'kokureii' },
];

const PROPOSALS: AnimationProposal[] = [
  {
    id: 'stamp',
    number: 1,
    title: '落款印（らっかんいん）スタンプ',
    subtitle: '和モダン・重厚',
    description:
      '旧段位が静かに退いた直後、新しい四角い段位アイコンが上から勢いよく押印され、四角い波紋が広がって定着します。TULIPSの四角い段位枠と最も相性が良い王道案です。',
    durationLabel: '約1.4秒',
    durationMs: 1450,
    presenceLabel: '中〜高',
    nonBlockingLabel: '短いモーダル',
    bestFor: '通常の昇級・昇段全般（毎日見ても飽きにくい）',
    highlights: [
      '押印の瞬間にわずかなスケール反動（1.9→0.94→1.0）を入れて手応えを演出',
      '波紋を丸ではなく四角形に統一し、段位アイコンの幾何学美を保持',
      '落ち着いたモノクロ＋アクセントカラーで学習アプリの品位を崩さない',
    ],
  },
  {
    id: 'flip',
    number: 2,
    title: 'ゲージ突破＋フリップ昇格',
    subtitle: '連続性・達成感',
    description:
      '横向きのポイントバーが100%を突き抜けて一閃した反動で、段位アイコンが3D回転（裏返し）しながら新段位へ切り替わります。記録保存から昇段までの因果が直感的に伝わります。',
    durationLabel: '約1.7秒',
    durationMs: 1750,
    presenceLabel: '中',
    nonBlockingLabel: '短いモーダル',
    bestFor: '学習記録を保存した直後のフィードバック演出',
    highlights: [
      'ランキング上部の「横向きポイントバー」と同じ文脈で自然に繋がる',
      '90度回転の瞬間に旧段位から新段位・倍率表記へ切り替わる',
      'バー先端のフラッシュ光が昇格のきっかけを視覚的に示す',
    ],
  },
  {
    id: 'cutin',
    number: 3,
    title: '軸線スライド・カットイン',
    subtitle: 'シャープ・帯演出',
    description:
      '2本の極細水平線が画面を横断してモノクロの帯を展開し、旧段位が左へ流れると同時に新段位と倍率変化が中央にロックします。節目らしい引き締まった演出です。',
    durationLabel: '約1.8秒',
    durationMs: 1850,
    presenceLabel: '高',
    nonBlockingLabel: '一時オーバーレイ',
    bestFor: '級から段への昇格や大きな節目をしっかり祝いたい時',
    highlights: [
      '上下の水平ラインが定規のように正確に走る設計図的トーン',
      '段位名・旧倍率→新倍率が帯の中に大きく整理され一目で伝わる',
      '画面全体に余白を多く取るため、ダークモードでもライトモードでも明瞭',
    ],
  },
  {
    id: 'trace',
    number: 4,
    title: '刻励・光彩フレーム',
    subtitle: '繊細・特別感',
    description:
      'アクセントカラーの光線が四角い段位枠の4辺を正確にトレースして一周し、描き切った瞬間に四隅のマークが広がって新段位が浮かび上がります。静かな達成感を持つ案です。',
    durationLabel: '約2.0秒',
    durationMs: 2050,
    presenceLabel: '中〜高',
    nonBlockingLabel: '短いモーダル',
    bestFor: '高段位（六段〜刻励位）や特別演出に使い分けたい時',
    highlights: [
      'SVGストロークの描画アニメーションで枠そのものが光って完成する',
      '字間（letter-spacing）をわずかに詰めながら定着させ、緊張感と静謐さを両立',
      '「通常は案1・刻励位は案4」のような段階的使い分けにも最適',
    ],
  },
  {
    id: 'toast',
    number: 5,
    title: '二段階ミニマルトースト',
    subtitle: '非遮断・最速',
    description:
      '画面操作を一切止めず、上部からスリムな通知帯が滑り込んで旧→新の四角アイコンと倍率変化を見せます。下端の細いゲージが進みきると自動で静かに閉じます。',
    durationLabel: '約3.2秒（自動終了）',
    durationMs: 3200,
    presenceLabel: '低（控えめ）',
    nonBlockingLabel: '操作を遮らない',
    bestFor: '学習記録のテンポを絶対に妨げたくない日常利用',
    highlights: [
      '全画面を覆わないため、連続入力やタイマー操作を中断させない',
      '昇段の瞬間を見逃しにくい位置・コントラストでありつつタップで即終了',
      '案1〜4と組み合わせて「通常昇級は案5、昇段は案1/4」の運用も有力',
    ],
  },
];

function findRankById(id: string): RankTier {
  return RANK_TIERS.find((tier) => tier.id === id) ?? RANK_TIERS[0];
}

interface AnimationStageProps {
  proposalId: ProposalId;
  fromRank: RankTier;
  toRank: RankTier;
  accentColor: string;
  playKey: number;
  mode: 'card' | 'overlay';
  onClose?: () => void;
}

/**
 * 案1〜5を実際に再生するステージコンポーネント。
 * インラインカード内でも全画面オーバーレイでも同じモーションを再現する。
 */
const RankUpAnimationStage: React.FC<AnimationStageProps> = ({
  proposalId,
  fromRank,
  toRank,
  accentColor,
  playKey,
  mode,
  onClose,
}) => {
  const isOverlay = mode === 'overlay';
  const badgeSize: 'md' | 'lg' = isOverlay ? 'lg' : 'lg';

  // --- 案1: 落款印スタンプ ---
  if (proposalId === 'stamp') {
    return (
      <div
        key={`stamp-${playKey}`}
        className={`relative w-full h-full flex flex-col items-center justify-center overflow-hidden ${
          isOverlay ? 'px-6' : 'px-4'
        }`}
      >
        {/* 旧段位フェードアウト */}
        <motion.div
          className="absolute flex flex-col items-center justify-center pointer-events-none"
          initial={{ opacity: 1, scale: 1 }}
          animate={{ opacity: 0, scale: 0.78 }}
          transition={{ duration: 0.28, ease: 'easeIn' }}
        >
          <RankSquareBadge rank={fromRank} size={badgeSize} accentColor={accentColor} />
        </motion.div>

        {/* 四角い衝撃波リング（2重） */}
        <motion.div
          className="absolute w-24 h-24 sm:w-28 sm:h-28 rounded-md border-2 pointer-events-none"
          style={{ borderColor: accentColor }}
          initial={{ opacity: 0, scale: 0.85 }}
          animate={{ opacity: [0, 0.85, 0], scale: [0.85, 1.55, 1.85] }}
          transition={{ duration: 0.65, delay: 0.44, ease: 'easeOut' }}
        />
        <motion.div
          className="absolute w-24 h-24 sm:w-28 sm:h-28 rounded-md border border-zinc-400 dark:border-zinc-500 pointer-events-none"
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: [0, 0.65, 0], scale: [0.9, 1.35, 1.6] }}
          transition={{ duration: 0.55, delay: 0.47, ease: 'easeOut' }}
        />

        {/* 新段位押印スタンプ */}
        <motion.div
          className="relative flex flex-col items-center"
          initial={{ opacity: 0, scale: 1.95, y: -22, rotate: -6 }}
          animate={{
            opacity: [0, 1, 1, 1],
            scale: [1.95, 0.92, 1.04, 1],
            y: [-22, 2, -1, 0],
            rotate: [-6, 1.5, -0.5, 0],
          }}
          transition={{
            duration: 0.58,
            delay: 0.22,
            times: [0, 0.42, 0.72, 1],
            ease: [0.22, 1, 0.36, 1],
          }}
        >
          <RankSquareBadge rank={toRank} size={badgeSize} accentColor={accentColor} />
        </motion.div>

        <motion.div
          className="mt-4 text-center space-y-1"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.38, delay: 0.56, ease: 'easeOut' }}
        >
          <div className="text-[11px] font-bold tracking-[0.28em] text-zinc-500 dark:text-zinc-400">
            昇 段
          </div>
          <div className="text-lg sm:text-xl font-extrabold tracking-tight text-zinc-900 dark:text-zinc-50">
            {toRank.name}
          </div>
          <div className="inline-flex items-center gap-1.5 text-xs font-mono tabular-nums text-zinc-600 dark:text-zinc-300">
            <span>×{fromRank.bonus}</span>
            <ArrowRight className="w-3 h-3 text-zinc-400" />
            <span className="font-bold" style={{ color: accentColor }}>
              ×{toRank.bonus}
            </span>
          </div>
        </motion.div>
      </div>
    );
  }

  // --- 案2: ゲージ突破＋フリップ昇格 ---
  if (proposalId === 'flip') {
    return (
      <div
        key={`flip-${playKey}`}
        className={`relative w-full h-full flex flex-col items-center justify-center overflow-hidden ${
          isOverlay ? 'px-6 max-w-sm mx-auto' : 'px-5'
        }`}
      >
        {/* 3Dフリップする四角い段位バッジ */}
        <div className="relative w-24 h-24 sm:w-28 sm:h-28 flex items-center justify-center [perspective:700px]">
          <motion.div
            className="absolute inset-0 flex items-center justify-center"
            initial={{ rotateY: 0, opacity: 1 }}
            animate={{ rotateY: [0, 90], opacity: [1, 0] }}
            transition={{ duration: 0.24, delay: 0.62, ease: 'easeIn' }}
          >
            <RankSquareBadge rank={fromRank} size={badgeSize} accentColor={accentColor} />
          </motion.div>

          <motion.div
            className="absolute inset-0 flex items-center justify-center"
            initial={{ rotateY: -90, opacity: 0, scale: 0.94 }}
            animate={{ rotateY: [-90, 0], opacity: [0, 1], scale: [0.94, 1.06, 1] }}
            transition={{ duration: 0.36, delay: 0.86, ease: [0.22, 1, 0.36, 1] }}
          >
            <RankSquareBadge rank={toRank} size={badgeSize} accentColor={accentColor} />
          </motion.div>
        </div>

        {/* 100%を突破してリセットするポイント進捗バー */}
        <div className="w-full max-w-[260px] mt-5 space-y-2">
          <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
            <span>{fromRank.minPoints.toLocaleString()}pt</span>
            <motion.span
              className="font-bold text-zinc-900 dark:text-zinc-100"
              initial={{ opacity: 0 }}
              animate={{ opacity: [0, 1, 1] }}
              transition={{ duration: 0.4, delay: 0.52 }}
            >
              100% 突破
            </motion.span>
            <span>{toRank.minPoints.toLocaleString()}pt</span>
          </div>

          <div className="relative h-3 w-full rounded-sm bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
            <motion.div
              className="h-full rounded-xs"
              style={{ backgroundColor: accentColor }}
              initial={{ width: '62%' }}
              animate={{ width: ['62%', '100%', '100%', '12%'] }}
              transition={{
                duration: 1.25,
                delay: 0.08,
                times: [0, 0.42, 0.62, 1],
                ease: [0.22, 1, 0.36, 1],
              }}
            />
            <motion.div
              className="absolute inset-y-0 right-0 w-10 pointer-events-none"
              style={{
                background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.85))',
              }}
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: [0, 1, 0], x: [-20, 0, 10] }}
              transition={{ duration: 0.38, delay: 0.52, ease: 'easeOut' }}
            />
          </div>
        </div>

        <motion.div
          className="mt-3 text-center"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32, delay: 1.0, ease: 'easeOut' }}
        >
          <span className="text-sm font-extrabold text-zinc-900 dark:text-zinc-50">
            {fromRank.name} → {toRank.name}
          </span>
          <span className="ml-2 text-xs font-mono tabular-nums font-bold" style={{ color: accentColor }}>
            ×{toRank.bonus}
          </span>
        </motion.div>
      </div>
    );
  }

  // --- 案3: 軸線スライド・カットイン ---
  if (proposalId === 'cutin') {
    return (
      <div
        key={`cutin-${playKey}`}
        className="relative w-full h-full flex items-center justify-center overflow-hidden"
      >
        {/* 背景の走る極細水平ガイド線 */}
        <motion.div
          className="absolute inset-x-0 top-[26%] h-px"
          style={{ backgroundColor: accentColor }}
          initial={{ scaleX: 0, transformOrigin: 'left' }}
          animate={{ scaleX: 1 }}
          transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
        />
        <motion.div
          className="absolute inset-x-0 bottom-[26%] h-px"
          style={{ backgroundColor: accentColor }}
          initial={{ scaleX: 0, transformOrigin: 'right' }}
          animate={{ scaleX: 1 }}
          transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
        />

        {/* 開くモノクロ帯 */}
        <motion.div
          className="relative w-full py-5 sm:py-6 px-4 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 flex items-center justify-center gap-4 sm:gap-5 overflow-hidden"
          initial={{ scaleY: 0, opacity: 0.8 }}
          animate={{ scaleY: 1, opacity: 1 }}
          transition={{ duration: 0.32, delay: 0.24, ease: [0.22, 1, 0.36, 1] }}
        >
          {/* 旧段位が左へ流れる */}
          <motion.div
            className="hidden sm:flex items-center gap-2 text-xs font-semibold opacity-55 shrink-0"
            initial={{ x: 0, opacity: 0.7 }}
            animate={{ x: -12, opacity: 0.45 }}
            transition={{ duration: 0.5, delay: 0.48 }}
          >
            <span>{fromRank.name}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </motion.div>

          {/* 新段位の四角アイコン */}
          <motion.div
            initial={{ x: 48, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            transition={{ duration: 0.42, delay: 0.42, ease: [0.22, 1, 0.36, 1] }}
          >
            <RankSquareBadge rank={toRank} size="md" accentColor={accentColor} />
          </motion.div>

          {/* 段位タイトル・倍率 */}
          <motion.div
            className="min-w-0"
            initial={{ x: 28, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            transition={{ duration: 0.42, delay: 0.5, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="text-[10px] font-bold tracking-[0.3em] opacity-65">
              RANK UP
            </div>
            <div className="text-xl sm:text-2xl font-extrabold tracking-tight leading-tight whitespace-nowrap">
              {toRank.name}
            </div>
            <div className="text-[11px] font-mono tabular-nums opacity-80 whitespace-nowrap">
              ボーナス ×{fromRank.bonus} → ×{toRank.bonus}
            </div>
          </motion.div>
        </motion.div>
      </div>
    );
  }

  // --- 案4: 刻励・光彩フレーム ---
  if (proposalId === 'trace') {
    return (
      <div
        key={`trace-${playKey}`}
        className="relative w-full h-full flex flex-col items-center justify-center overflow-hidden px-4"
      >
        <div className="relative flex items-center justify-center w-28 h-28 sm:w-32 sm:h-32">
          {/* 四角外周をトレースするSVGライン */}
          <svg
            viewBox="0 0 120 120"
            className="absolute inset-0 w-full h-full pointer-events-none"
            aria-hidden="true"
          >
            <motion.rect
              x="6"
              y="6"
              width="108"
              height="108"
              rx="8"
              fill="none"
              stroke={accentColor}
              strokeWidth="2.5"
              initial={{ pathLength: 0, opacity: 0.9 }}
              animate={{ pathLength: 1, opacity: [0.9, 1, 0.55] }}
              transition={{ duration: 0.85, ease: [0.4, 0, 0.2, 1] }}
            />
          </svg>

          {/* 四隅の精密コーナーマーク */}
          <motion.div
            className="absolute inset-0 pointer-events-none"
            initial={{ opacity: 0, scale: 0.88 }}
            animate={{ opacity: [0, 1, 0.85], scale: [0.88, 1.08, 1] }}
            transition={{ duration: 0.45, delay: 0.8, ease: 'easeOut' }}
          >
            <span className="absolute top-0 left-0 w-2.5 h-2.5 border-t-2 border-l-2" style={{ borderColor: accentColor }} />
            <span className="absolute top-0 right-0 w-2.5 h-2.5 border-t-2 border-r-2" style={{ borderColor: accentColor }} />
            <span className="absolute bottom-0 left-0 w-2.5 h-2.5 border-b-2 border-l-2" style={{ borderColor: accentColor }} />
            <span className="absolute bottom-0 right-0 w-2.5 h-2.5 border-b-2 border-r-2" style={{ borderColor: accentColor }} />
          </motion.div>

          {/* 旧段位ディゾルブ */}
          <motion.div
            className="absolute pointer-events-none"
            initial={{ opacity: 1, y: 0 }}
            animate={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.35, delay: 0.15, ease: 'easeIn' }}
          >
            <RankSquareBadge rank={fromRank} size="lg" accentColor={accentColor} />
          </motion.div>

          {/* 新段位定着 */}
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.5, delay: 0.68, ease: [0.22, 1, 0.36, 1] }}
          >
            <RankSquareBadge rank={toRank} size="lg" accentColor={accentColor} />
          </motion.div>
        </div>

        {/* 字間が引き締まって定着するタイトル */}
        <motion.div
          className="mt-4 text-center"
          initial={{ opacity: 0, letterSpacing: '0.4em' }}
          animate={{ opacity: 1, letterSpacing: '0.08em' }}
          transition={{ duration: 0.58, delay: 0.92, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="text-base sm:text-lg font-extrabold text-zinc-900 dark:text-zinc-50">
            {toRank.name} 到達
          </div>
        </motion.div>
        <motion.div
          className="mt-1 text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.35, delay: 1.15 }}
        >
          段位ボーナス ×{toRank.bonus}（{fromRank.name}から昇格）
        </motion.div>
      </div>
    );
  }

  // --- 案5: 二段階ミニマルトースト（非遮断） ---
  return (
    <div
      key={`toast-${playKey}`}
      className={`relative w-full h-full flex ${
        isOverlay ? 'items-start justify-center pt-5 px-4' : 'items-center justify-center px-3'
      }`}
    >
      <motion.div
        className="w-full max-w-md bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-md overflow-hidden shadow-lg"
        initial={{ y: -28, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: -20, opacity: 0 }}
        transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="flex items-center gap-3 px-3.5 py-3">
          <div className="flex items-center gap-1.5 shrink-0">
            <div className="opacity-50 scale-90">
              <RankSquareBadge rank={fromRank} size="sm" accentColor={accentColor} />
            </div>
            <ArrowRight className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
            <motion.div
              initial={{ scale: 0.7, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.32, delay: 0.25, ease: [0.22, 1, 0.36, 1] }}
            >
              <RankSquareBadge rank={toRank} size="sm" accentColor={accentColor} />
            </motion.div>
          </div>

          <div className="flex-1 min-w-0">
            <div className="text-[11px] font-bold tracking-wider" style={{ color: accentColor }}>
              昇段しました
            </div>
            <div className="text-sm font-extrabold text-zinc-900 dark:text-zinc-50 truncate">
              {toRank.name}
              <span className="ml-2 text-xs font-mono tabular-nums font-semibold text-zinc-500 dark:text-zinc-400">
                ×{fromRank.bonus} → ×{toRank.bonus}
              </span>
            </div>
          </div>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="通知を閉じる"
              className="w-8 h-8 rounded-md flex items-center justify-center text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* 自動クローズカウントダウンライン */}
        <div className="h-1 w-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
          <motion.div
            className="h-full origin-left"
            style={{ backgroundColor: accentColor }}
            initial={{ scaleX: 1 }}
            animate={{ scaleX: 0 }}
            transition={{ duration: 3.1, ease: 'linear' }}
          />
        </div>
      </motion.div>
    </div>
  );
};

export const RankUpAnimationProposalsView: React.FC = () => {
  const { currentUser, accentColor } = useApp();

  const [scenarioId, setScenarioId] = useState<string>('dan');
  const [playCounts, setPlayCounts] = useState<Record<ProposalId, number>>({
    stamp: 1,
    flip: 1,
    cutin: 1,
    trace: 1,
    toast: 1,
  });
  const [overlayProposalId, setOverlayProposalId] = useState<ProposalId | null>(null);
  const [overlayPlayCount, setOverlayPlayCount] = useState<number>(0);

  const scenario = useMemo(
    () => SCENARIOS.find((s) => s.id === scenarioId) ?? SCENARIOS[2],
    [scenarioId]
  );
  const fromRank = useMemo(() => findRankById(scenario.fromId), [scenario.fromId]);
  const toRank = useMemo(() => findRankById(scenario.toId), [scenario.toId]);

  const activeOverlayProposal = useMemo(
    () => (overlayProposalId ? PROPOSALS.find((p) => p.id === overlayProposalId) ?? null : null),
    [overlayProposalId]
  );

  const replayCard = useCallback((id: ProposalId) => {
    setPlayCounts((prev) => ({ ...prev, [id]: prev[id] + 1 }));
  }, []);

  const replayAll = useCallback(() => {
    setPlayCounts((prev) => ({
      stamp: prev.stamp + 1,
      flip: prev.flip + 1,
      cutin: prev.cutin + 1,
      trace: prev.trace + 1,
      toast: prev.toast + 1,
    }));
  }, []);

  const openOverlay = useCallback((id: ProposalId) => {
    setOverlayProposalId(id);
    setOverlayPlayCount((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!overlayProposalId) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOverlayProposalId(null);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [overlayProposalId]);

  // 厳格なロールガード（システム管理者のみ閲覧可能）
  if (currentUser?.role !== 'system') {
    return (
      <div className="max-w-lg mx-auto py-16 px-4 text-center space-y-3">
        <div className="w-11 h-11 mx-auto rounded-md bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-center text-zinc-500">
          <Lock className="w-5 h-5" />
        </div>
        <h1 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
          システム管理者専用のページです
        </h1>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          この画面はシステム管理者アカウントでのみ閲覧できます。
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-5 sm:space-y-6">
      {/* ページ見出し */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
            <Lock className="w-3.5 h-3.5" />
            <span>システム管理者限定 · 内部プレビュー</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 flex items-center gap-2">
            <Sparkles className="w-5 h-5 shrink-0" style={{ color: accentColor }} />
            <span>昇段アニメーション演出案</span>
          </h1>
          <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400">
            段位が上がった際の演出を5案作成しました。各カードの「再生」または「全画面で再生」で実際の動きを比較できます。
          </p>
        </div>

        <button
          type="button"
          onClick={replayAll}
          className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 rounded-md text-xs font-semibold border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>全案を一斉再生</span>
        </button>
      </div>

      {/* 昇格シナリオ切替バー */}
      <section
        aria-label="検証する昇格パターン"
        className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg p-3.5 sm:p-4 space-y-2.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-zinc-700 dark:text-zinc-300">
            再生シナリオ（旧段位 → 新段位）
          </span>
          <span className="text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
            {scenario.note} · ×{fromRank.bonus} → ×{toRank.bonus}
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {SCENARIOS.map((item) => {
            const active = item.id === scenarioId;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setScenarioId(item.id);
                  replayAll();
                }}
                className={`min-h-[38px] px-3 rounded-md text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 border-zinc-900 dark:border-zinc-100'
                    : 'bg-zinc-50 dark:bg-zinc-800/60 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* 5案のインタラクティブプレビューカード */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
        {PROPOSALS.map((proposal, index) => {
          const isFullWidthLast = index === PROPOSALS.length - 1 && PROPOSALS.length % 2 === 1;
          return (
            <article
              key={proposal.id}
              className={`bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden flex flex-col ${
                isFullWidthLast ? 'lg:col-span-2' : ''
              }`}
            >
              {/* ヘッダー */}
              <div className="px-4 sm:px-5 pt-4 pb-3 border-b border-zinc-100 dark:border-zinc-800 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                    <span className="font-mono tabular-nums">案{proposal.number}</span>
                    <span>·</span>
                    <span>{proposal.subtitle}</span>
                    <span>·</span>
                    <span className="font-mono tabular-nums">{proposal.durationLabel}</span>
                  </div>
                  <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-50 mt-0.5">
                    {proposal.title}
                  </h2>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => replayCard(proposal.id)}
                    className="min-h-[36px] inline-flex items-center gap-1 px-2.5 rounded-md text-xs font-semibold border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>再生</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openOverlay(proposal.id)}
                    title="全画面で再生"
                    aria-label={`${proposal.title}を全画面で再生`}
                    className="min-h-[36px] inline-flex items-center gap-1 px-2.5 rounded-md text-xs font-semibold bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">全画面</span>
                  </button>
                </div>
              </div>

              {/* インライン再生ステージ */}
              <div
                className={`relative bg-zinc-50 dark:bg-zinc-950/70 border-b border-zinc-100 dark:border-zinc-800 ${
                  proposal.id === 'toast' ? 'h-32 sm:h-36' : 'h-56 sm:h-60'
                }`}
              >
                <RankUpAnimationStage
                  proposalId={proposal.id}
                  fromRank={fromRank}
                  toRank={toRank}
                  accentColor={accentColor}
                  playKey={playCounts[proposal.id]}
                  mode="card"
                />
              </div>

              {/* 解説・ポイント */}
              <div className="p-4 sm:p-5 space-y-3 flex-1 flex flex-col justify-between">
                <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
                  {proposal.description}
                </p>

                <ul className="space-y-1 text-xs text-zinc-500 dark:text-zinc-400 list-disc pl-4">
                  {proposal.highlights.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>

                <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 text-xs text-zinc-600 dark:text-zinc-300">
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100">おすすめの使いどころ: </span>
                  {proposal.bestFor}
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* 比較まとめテーブル */}
      <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800">
          <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
            各案の比較まとめ
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse min-w-[560px]">
            <thead>
              <tr className="bg-zinc-50 dark:bg-zinc-800/60 border-b border-zinc-200 dark:border-zinc-800 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                <th className="text-left px-4 py-2.5">案</th>
                <th className="text-left px-3 py-2.5">長さ</th>
                <th className="text-left px-3 py-2.5">存在感</th>
                <th className="text-left px-3 py-2.5">操作への影響</th>
                <th className="text-left px-4 py-2.5">おすすめの採用方針</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {PROPOSALS.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-2.5 font-semibold text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                    案{p.number}: {p.title}
                  </td>
                  <td className="px-3 py-2.5 font-mono tabular-nums text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                    {p.durationLabel}
                  </td>
                  <td className="px-3 py-2.5 text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                    {p.presenceLabel}
                  </td>
                  <td className="px-3 py-2.5 text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                    {p.nonBlockingLabel}
                  </td>
                  <td className="px-4 py-2.5 text-zinc-600 dark:text-zinc-400">
                    {p.bestFor}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 全画面オーバーレイデモ（案5は非遮断UXのまま表示） */}
      <AnimatePresence>
        {activeOverlayProposal && (
          <motion.div
            key="overlay-wrapper"
            role="dialog"
            aria-modal={activeOverlayProposal.id !== 'toast'}
            aria-label={`${activeOverlayProposal.title} 全画面プレビュー`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className={`fixed inset-0 z-50 flex flex-col ${
              activeOverlayProposal.id === 'toast'
                ? 'pointer-events-none bg-transparent'
                : 'bg-white/95 dark:bg-zinc-950/95 backdrop-blur-sm'
            }`}
            onClick={() => {
              if (activeOverlayProposal.id !== 'toast') {
                setOverlayProposalId(null);
              }
            }}
          >
            {activeOverlayProposal.id !== 'toast' && (
              <div
                className="flex items-center justify-between px-4 sm:px-6 py-3.5 border-b border-zinc-200 dark:border-zinc-800 shrink-0"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                    案{activeOverlayProposal.number} · {scenario.label}
                  </div>
                  <div className="text-sm font-bold text-zinc-900 dark:text-zinc-50 truncate">
                    {activeOverlayProposal.title}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setOverlayPlayCount((n) => n + 1)}
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-3 rounded-md text-xs font-semibold border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>もう一度再生</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setOverlayProposalId(null)}
                    aria-label="閉じる"
                    className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            <div
              className={`flex-1 flex items-center justify-center ${
                activeOverlayProposal.id === 'toast' ? 'pointer-events-auto items-start' : ''
              }`}
              onClick={(e) => {
                if (activeOverlayProposal.id !== 'toast') e.stopPropagation();
              }}
            >
              <RankUpAnimationStage
                proposalId={activeOverlayProposal.id}
                fromRank={fromRank}
                toRank={toRank}
                accentColor={accentColor}
                playKey={overlayPlayCount}
                mode="overlay"
                onClose={() => setOverlayProposalId(null)}
              />
            </div>

            {activeOverlayProposal.id !== 'toast' && (
              <div className="px-4 py-3 text-center text-[11px] text-zinc-500 dark:text-zinc-400 shrink-0">
                背景をクリック、または Esc キーでプレビューを閉じます
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
