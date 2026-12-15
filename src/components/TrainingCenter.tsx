import React, { useEffect, useState } from 'react';
import { ArrowUpCircle, Building2, Dumbbell, Flame, Shield, Sparkles, Target, Zap } from 'lucide-react';
import { api } from '../api';
import type { ClubState, Facility, Player } from '../types';
import { PlayerCard } from './PlayerCard';

interface TrainingCenterProps {
  clubState: ClubState;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
}

const DRILLS = [
  { id: 'sprint', label: 'Speed Burst Sprint', attr: 'PAC', icon: Zap, desc: '+2 PAC & Speed Burst progression' },
  { id: 'finishing', label: 'Power Shot Finishing', attr: 'SHO', icon: Target, desc: '+2 SHO & Power Shot progression' },
  { id: 'playmaking', label: 'Precision Passing', attr: 'PAS', icon: Sparkles, desc: '+2 PAS & Precision Pass progression' },
  { id: 'dribbling', label: 'Cone Slalom Dribble', attr: 'DRI', icon: Flame, desc: '+2 DRI & agility control' },
  { id: 'defending', label: 'Defensive Wall Tackling', attr: 'DEF', icon: Shield, desc: '+2 DEF & Defensive Wall progression' },
  { id: 'fitness', label: 'Match Stamina Conditioning', attr: 'PHY', icon: Dumbbell, desc: '+2 PHY & match endurance' },
];

export const TrainingCenter: React.FC<TrainingCenterProps> = ({ clubState, onRefresh, onNotify }) => {
  const allOwned = [...clubState.starters, ...clubState.subs, ...clubState.reserves];
  const [selectedId, setSelectedId] = useState<number>(allOwned[0]?.id ?? 0);
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [busy, setBusy] = useState(false);

  const selectedPlayer: Player | undefined = allOwned.find((p) => p.id === selectedId) || allOwned[0];

  const loadFacilities = async () => {
    try {
      const res = await api.getFacilities();
      setFacilities(res.facilities);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadFacilities();
  }, []);

  const handleTrain = async (drill: string) => {
    if (!selectedPlayer) return;
    setBusy(true);
    try {
      const res = await api.trainPlayer(selectedPlayer.id, drill);
      await onRefresh();
      onNotify(`${res.player.name} completed drill (+${res.xp_gained} Evo XP)!`);
    } catch (e: unknown) {
      onNotify(e instanceof Error ? e.message : 'Training failed');
    } finally {
      setBusy(false);
    }
  };

  const handleUpgradeFacility = async (id: string) => {
    setBusy(true);
    try {
      const res = await api.upgradeFacility(id);
      setFacilities(res.facilities);
      await onRefresh();
      onNotify('Facility upgraded! Club fans & bonuses increased.');
    } catch (e: unknown) {
      onNotify(e instanceof Error ? e.message : 'Upgrade failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Section 1: Player Evolution */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-black text-white">Player Evolution & Training</h2>
            <p className="text-xs text-slate-400">
              Train players (400 Coins/drill) to boost attributes, level up Evolution, and unlock Special Abilities.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-3">
            {selectedPlayer && <PlayerCard player={selectedPlayer} selected />}
            <div className="bg-[#061D13]/85 backdrop-blur-md border border-emerald-500/25 rounded-xl p-3">
              <div className="text-xs font-bold text-emerald-100 mb-2">Select Squad Player</div>
              <div className="grid grid-cols-2 gap-1.5 max-h-56 overflow-y-auto pr-1">
                {allOwned.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => setSelectedId(p.id)}
                    className={`px-2.5 py-2 rounded-lg text-left text-xs border transition cursor-pointer ${
                      p.id === selectedPlayer?.id
                        ? 'bg-emerald-500/20 border-emerald-400 text-white'
                        : 'bg-[#03120B]/80 border-emerald-500/20 text-slate-300 hover:border-emerald-400/50'
                    }`}
                  >
                    <div className="font-bold truncate">{p.name}</div>
                    <div className="text-[10px] text-slate-400">
                      {p.position} · OVR {p.ovr}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3 content-start">
            {DRILLS.map((d) => {
              const Icon = d.icon;
              return (
                <button
                  key={d.id}
                  disabled={busy || !selectedPlayer}
                  onClick={() => handleTrain(d.id)}
                  className="p-4 rounded-xl bg-[#061D13]/85 backdrop-blur-md border border-emerald-500/20 hover:border-emerald-400/70 text-left transition group cursor-pointer disabled:opacity-50"
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="p-2 rounded-lg bg-emerald-500/15 text-emerald-400 group-hover:bg-emerald-400 group-hover:text-slate-950 transition">
                      <Icon className="w-4 h-4" />
                    </span>
                    <span className="text-xs font-bold text-amber-400">400 Coins</span>
                  </div>
                  <div className="font-bold text-sm text-white">{d.label}</div>
                  <div className="text-xs text-slate-400 mt-1">{d.desc}</div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Section 2: Stadium Facilities */}
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <Building2 className="w-5 h-5 text-emerald-400" />
          <div>
            <h2 className="text-xl font-black text-white">Club & Stadium Facilities</h2>
            <p className="text-xs text-slate-400">
              Develop your stadium infrastructure to boost matchday income, training XP, scouting, and player stamina.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {facilities.map((fac) => {
            const maxed = fac.level >= fac.max_level;
            return (
              <div
                key={fac.id}
                className="rounded-2xl bg-[#061D13]/85 backdrop-blur-md border border-emerald-500/20 p-4 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-base text-white">{fac.name}</h3>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-500/20 text-blue-300 border border-blue-500/30">
                      Lv.{fac.level} / {fac.max_level}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">{fac.description}</p>
                  <div className="mt-2 inline-block px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[11px] font-semibold">
                    {fac.bonus_label}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-emerald-500/20">
                  <div className="flex gap-1">
                    {Array.from({ length: fac.max_level }).map((_, i) => (
                      <div
                        key={i}
                        className={`w-6 h-2 rounded-full ${
                          i < fac.level ? 'bg-emerald-400' : 'bg-[#03120B]'
                        }`}
                      />
                    ))}
                  </div>
                  <button
                    disabled={maxed || busy}
                    onClick={() => handleUpgradeFacility(fac.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 disabled:bg-[#03120B] disabled:text-slate-500 text-slate-950 font-bold text-xs transition cursor-pointer"
                  >
                    <ArrowUpCircle className="w-3.5 h-3.5" />
                    {maxed ? 'Max Level' : `Upgrade (${fac.upgrade_cost.toLocaleString()} C)`}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
