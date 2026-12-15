import React from 'react';
import { Sparkles, Zap, Shield, Target } from 'lucide-react';
import type { Player, Rarity } from '../types';

interface PlayerCardProps {
  player: Player;
  selected?: boolean;
  compact?: boolean;
  onClick?: () => void;
  actionSlot?: React.ReactNode;
}

const RARITY_STYLES: Record<Rarity, { border: string; bg: string; badge: string; text: string }> = {
  Bronze: {
    border: 'border-amber-700/60',
    bg: 'from-amber-950/80 via-slate-900 to-slate-950',
    badge: 'bg-amber-800/80 text-amber-200',
    text: 'text-amber-400',
  },
  Silver: {
    border: 'border-slate-400/60',
    bg: 'from-slate-700/50 via-slate-900 to-slate-950',
    badge: 'bg-slate-600/80 text-slate-100',
    text: 'text-slate-300',
  },
  Gold: {
    border: 'border-yellow-500/70',
    bg: 'from-yellow-900/40 via-slate-900 to-slate-950',
    badge: 'bg-yellow-500/20 text-yellow-300 border border-yellow-500/40',
    text: 'text-yellow-400',
  },
  Elite: {
    border: 'border-orange-500/80',
    bg: 'from-orange-900/50 via-slate-900 to-slate-950',
    badge: 'bg-orange-500/25 text-orange-300 border border-orange-500/50',
    text: 'text-orange-400',
  },
  Icon: {
    border: 'border-cyan-400/80',
    bg: 'from-cyan-950/60 via-slate-900 to-slate-950',
    badge: 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/50',
    text: 'text-cyan-300',
  },
  Legend: {
    border: 'border-amber-300/90',
    bg: 'from-amber-500/25 via-indigo-950 to-slate-950',
    badge: 'bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-bold',
    text: 'text-amber-300',
  },
};

function AbilityIcon({ ability }: { ability: string }) {
  if (ability === 'Power Shot') return <Target className="w-3 h-3 text-orange-400" />;
  if (ability === 'Speed Burst') return <Zap className="w-3 h-3 text-yellow-400" />;
  if (ability === 'Defensive Wall') return <Shield className="w-3 h-3 text-cyan-400" />;
  return <Sparkles className="w-3 h-3 text-emerald-400" />;
}

export const PlayerCard: React.FC<PlayerCardProps> = ({
  player,
  selected = false,
  compact = false,
  onClick,
  actionSlot,
}) => {
  const style = RARITY_STYLES[player.rarity] || RARITY_STYLES.Silver;

  return (
    <div
      onClick={onClick}
      className={`relative rounded-xl border bg-gradient-to-br ${style.bg} ${style.border} ${
        selected ? 'ring-2 ring-emerald-400 shadow-lg shadow-emerald-500/20 scale-[1.01]' : ''
      } ${onClick ? 'cursor-pointer hover:border-emerald-400/80 transition-all' : ''} p-3 flex flex-col gap-2`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          {!compact && (
            <img
              src="/assets/player_face.jpg"
              alt={player.name}
              className="w-12 h-12 rounded-full object-cover border-2 border-slate-600 shrink-0"
            />
          )}
          <div>
            <div className="flex items-center gap-1.5">
              <span className={`text-2xl font-black leading-none ${style.text}`}>{player.ovr}</span>
              <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-slate-800 text-slate-200">
                {player.position}
              </span>
            </div>
            <h4 className="font-bold text-sm text-white mt-1 leading-tight">{player.name}</h4>
            <p className="text-[11px] text-slate-400">
              {player.nationality} · {player.play_style}
            </p>
          </div>
        </div>
        <span className={`px-2 py-0.5 rounded-full text-[10px] uppercase tracking-wider ${style.badge}`}>
          {player.rarity}
        </span>
      </div>

      {!compact && (
        <div className="grid grid-cols-6 gap-1 text-center bg-[#03120B]/70 rounded-lg p-1.5 border border-emerald-500/20">
          {[
            ['PAC', player.pac],
            ['SHO', player.sho],
            ['PAS', player.pas],
            ['DRI', player.dri],
            ['DEF', player.def],
            ['PHY', player.phy],
          ].map(([label, val]) => (
            <div key={String(label)}>
              <div className="text-[9px] text-slate-400 font-semibold">{label}</div>
              <div className="text-xs font-bold text-slate-100">{val}</div>
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between gap-2 text-[11px]">
        {player.special_ability ? (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-800/90 text-slate-200 border border-slate-700">
            <AbilityIcon ability={player.special_ability} />
            {player.special_ability}
          </span>
        ) : (
          <span className="text-slate-500 text-[10px]">Lv.{player.evolution_level} Evo</span>
        )}
        <span className="text-[10px] text-slate-400">
          Evo Lv.{player.evolution_level} ({player.evolution_xp}%)
        </span>
      </div>

      {actionSlot && <div className="pt-1 border-t border-emerald-500/20">{actionSlot}</div>}
    </div>
  );
};
