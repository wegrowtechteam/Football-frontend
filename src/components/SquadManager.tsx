import React, { useState } from 'react';
import { Check, Edit3, Play, Save, Shield, Users } from 'lucide-react';
import { api } from '../api';
import { FORMATIONS } from '../formations';
import type { ClubState, FormationName, Player, TacticName } from '../types';
import { PlayerCard } from './PlayerCard';

interface SquadManagerProps {
  clubState: ClubState;
  onRefresh: () => Promise<void>;
  onStartMatch: () => void;
  onNotify: (msg: string) => void;
}

const FORMATION_OPTIONS: FormationName[] = ['4-3-3', '4-4-2', '3-5-2', '4-2-3-1', '1-3-4-3'];
const TACTIC_OPTIONS: TacticName[] = [
  'Balanced',
  'High Press',
  'Counter Attack',
  'Possession',
  'Park the Bus',
];

export const SquadManager: React.FC<SquadManagerProps> = ({
  clubState,
  onRefresh,
  onStartMatch,
  onNotify,
}) => {
  const { club, starters, subs, reserves } = clubState;
  const [formation, setFormation] = useState<FormationName>(club.formation);
  const [tactic, setTactic] = useState<TacticName>(club.tactic);
  const [localStarters, setLocalStarters] = useState<Player[]>(starters);
  const [localSubs, setLocalSubs] = useState<Player[]>(subs);
  const [localReserves, setLocalReserves] = useState<Player[]>(reserves);
  const [selectedSlot, setSelectedSlot] = useState<{
    group: 'STARTER' | 'SUB' | 'RESERVE';
    index: number;
  } | null>(null);
  const [saving, setSaving] = useState(false);

  // Club identity editor
  const [editingClub, setEditingClub] = useState(false);
  const [clubForm, setClubForm] = useState({
    name: club.name,
    short_code: club.short_code,
    country: club.country,
    primary_color: club.primary_color,
    secondary_color: club.secondary_color,
    stadium_name: club.stadium_name,
  });

  // Sync if parent refreshes
  React.useEffect(() => {
    setFormation(clubState.club.formation);
    setTactic(clubState.club.tactic);
    setLocalStarters(clubState.starters);
    setLocalSubs(clubState.subs);
    setLocalReserves(clubState.reserves);
  }, [clubState]);

  const handleSelectPlayer = (group: 'STARTER' | 'SUB' | 'RESERVE', index: number) => {
    if (!selectedSlot) {
      setSelectedSlot({ group, index });
      return;
    }
    if (selectedSlot.group === group && selectedSlot.index === index) {
      setSelectedSlot(null);
      return;
    }

    const nextStarters = [...localStarters];
    const nextSubs = [...localSubs];
    const nextReserves = [...localReserves];

    const getArr = (g: 'STARTER' | 'SUB' | 'RESERVE') =>
      g === 'STARTER' ? nextStarters : g === 'SUB' ? nextSubs : nextReserves;

    const aArr = getArr(selectedSlot.group);
    const bArr = getArr(group);
    const temp = aArr[selectedSlot.index];
    aArr[selectedSlot.index] = bArr[index];
    bArr[index] = temp;

    setLocalStarters(nextStarters);
    setLocalSubs(nextSubs);
    setLocalReserves(nextReserves);
    setSelectedSlot(null);
  };

  const handleSaveFormation = async () => {
    setSaving(true);
    try {
      await api.updateFormation({
        formation,
        tactic,
        starter_ids: localStarters.map((p) => p.id),
        sub_ids: localSubs.map((p) => p.id),
      });
      await onRefresh();
      onNotify('Squad formation & tactics saved!');
    } catch (e: unknown) {
      onNotify(e instanceof Error ? e.message : 'Failed to save squad');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveClub = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.updateClub(clubForm);
      await onRefresh();
      setEditingClub(false);
      onNotify('Club identity updated!');
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'Failed to update club');
    }
  };

  const slots = FORMATIONS[formation];

  return (
    <div className="space-y-6">
      {/* Top Club Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-[#061D13]/90 via-[#0A2C1D]/90 to-[#061D13]/90 backdrop-blur-md border border-emerald-500/25 p-5 flex flex-wrap items-center justify-between gap-4 shadow-xl">
        <div className="flex items-center gap-4">
          <div
            className="w-14 h-14 rounded-2xl flex items-center justify-center font-black text-xl border-2 shadow-lg"
            style={{
              backgroundColor: club.primary_color,
              borderColor: club.secondary_color,
              color: '#fff',
            }}
          >
            {club.short_code}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-black tracking-tight text-white">{club.name}</h2>
              <button
                onClick={() => setEditingClub((v) => !v)}
                className="p-1.5 rounded-lg bg-[#03120B]/80 hover:bg-emerald-900/70 border border-emerald-500/20 text-emerald-200 transition cursor-pointer"
                title="Customize Club"
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="text-xs text-slate-300">
              {club.stadium_name} · {club.country} · Record: {club.wins}W-{club.draws}D-{club.losses}L
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="px-4 py-2 rounded-xl bg-[#03120B]/80 border border-emerald-500/25 text-center">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">Team OVR</div>
            <div className="text-xl font-black text-amber-400">{clubState.team_ovr}</div>
          </div>
          <button
            onClick={handleSaveFormation}
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#072115] hover:bg-[#0B301F] text-white font-semibold text-sm border border-emerald-500/30 transition cursor-pointer"
          >
            <Save className="w-4 h-4 text-emerald-400" />
            {saving ? 'Saving...' : 'Save Lineup'}
          </button>
          <button
            onClick={onStartMatch}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-400 to-lime-400 hover:from-emerald-300 hover:to-lime-300 text-slate-950 font-black text-sm shadow-lg shadow-emerald-500/25 transition cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            PLAY 3D MATCH
          </button>
        </div>
      </div>

      {/* Club Customization Form */}
      {editingClub && (
        <form
          onSubmit={handleSaveClub}
          className="rounded-2xl bg-[#061D13]/90 backdrop-blur-md border border-emerald-400/40 p-5 grid grid-cols-1 md:grid-cols-3 gap-4"
        >
          <div>
            <label className="block text-xs text-slate-300 mb-1">Club Name</label>
            <input
              value={clubForm.name}
              onChange={(e) => setClubForm({ ...clubForm, name: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-[#03120B]/90 border border-emerald-500/30 text-sm text-white"
              required
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">Short Code (2-4 chars)</label>
            <input
              value={clubForm.short_code}
              maxLength={4}
              onChange={(e) => setClubForm({ ...clubForm, short_code: e.target.value.toUpperCase() })}
              className="w-full px-3 py-2 rounded-lg bg-[#03120B]/90 border border-emerald-500/30 text-sm text-white"
              required
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">Stadium Name</label>
            <input
              value={clubForm.stadium_name}
              onChange={(e) => setClubForm({ ...clubForm, stadium_name: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-[#03120B]/90 border border-emerald-500/30 text-sm text-white"
              required
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">Country / Market</label>
            <select
              value={clubForm.country}
              onChange={(e) => setClubForm({ ...clubForm, country: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-[#03120B]/90 border border-emerald-500/30 text-sm text-white"
            >
              {['India', 'United Kingdom', 'Brazil', 'Spain', 'Germany', 'France', 'United States', 'Middle East'].map(
                (c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                )
              )}
            </select>
          </div>
          <div className="flex items-center gap-4">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Primary Kit</label>
              <input
                type="color"
                value={clubForm.primary_color}
                onChange={(e) => setClubForm({ ...clubForm, primary_color: e.target.value })}
                className="w-14 h-9 rounded cursor-pointer bg-transparent border-0"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Accent Trim</label>
              <input
                type="color"
                value={clubForm.secondary_color}
                onChange={(e) => setClubForm({ ...clubForm, secondary_color: e.target.value })}
                className="w-14 h-9 rounded cursor-pointer bg-transparent border-0"
              />
            </div>
          </div>
          <div className="flex items-end gap-2">
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-sm cursor-pointer"
            >
              <Check className="w-4 h-4" /> Apply Identity
            </button>
            <button
              type="button"
              onClick={() => setEditingClub(false)}
              className="px-4 py-2 rounded-lg bg-[#072115] border border-emerald-500/25 text-slate-300 text-sm cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Main Split: 2D Tactical Pitch + Substitutes/Reserves */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Tactical Pitch */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-[#061D13]/85 backdrop-blur-md border border-emerald-500/25 rounded-xl p-3">
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-emerald-400" />
              <span className="text-xs font-bold uppercase tracking-wider text-slate-300">Formation</span>
              <div className="flex flex-wrap gap-1">
                {FORMATION_OPTIONS.map((f) => (
                  <button
                    key={f}
                    onClick={() => setFormation(f)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                      formation === f
                        ? 'bg-emerald-400 text-slate-950'
                        : 'bg-[#03120B]/80 text-slate-300 border border-emerald-500/20 hover:bg-emerald-900/60'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-300">Tactic</span>
              <select
                value={tactic}
                onChange={(e) => setTactic(e.target.value as TacticName)}
                className="px-2.5 py-1 rounded-lg bg-[#03120B]/90 border border-emerald-500/30 text-xs font-semibold text-white"
              >
                {TACTIC_OPTIONS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* 2D Pitch Canvas */}
          <div className="relative w-full aspect-[4/5] max-h-[540px] rounded-2xl overflow-hidden border-2 border-emerald-700/50 bg-gradient-to-b from-emerald-900 via-emerald-800 to-emerald-900 shadow-2xl select-none">
            {/* Pitch Stripes & Markings */}
            <div className="absolute inset-0 opacity-20 bg-[repeating-linear-gradient(0deg,transparent,transparent_40px,rgba(255,255,255,0.15)_40px,rgba(255,255,255,0.15)_80px)]" />
            <div className="absolute inset-4 border-2 border-white/35 rounded-sm pointer-events-none" />
            <div className="absolute left-4 right-4 top-1/2 h-0.5 bg-white/35 pointer-events-none" />
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-28 h-28 rounded-full border-2 border-white/35 pointer-events-none" />
            <div className="absolute left-1/2 bottom-4 -translate-x-1/2 w-48 h-20 border-2 border-b-0 border-white/35 pointer-events-none" />
            <div className="absolute left-1/2 top-4 -translate-x-1/2 w-48 h-20 border-2 border-t-0 border-white/35 pointer-events-none" />

            {/* 11 Starter Tokens */}
            {localStarters.map((player, idx) => {
              const coord = slots[idx] || { label: player.position, x: 0, z: 0.5 };
              const leftPct = 50 + coord.x * 42;
              const topPct = 92 - coord.z * 82;
              const isSelected = selectedSlot?.group === 'STARTER' && selectedSlot.index === idx;

              return (
                <button
                  key={player.id}
                  onClick={() => handleSelectPlayer('STARTER', idx)}
                  style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center group cursor-pointer transition-transform ${
                    isSelected ? 'scale-115 z-20' : 'hover:scale-105 z-10'
                  }`}
                >
                  <div
                    className={`w-11 h-11 rounded-full flex flex-col items-center justify-center border-2 shadow-lg ${
                      isSelected ? 'ring-4 ring-amber-400' : ''
                    }`}
                    style={{
                      backgroundColor: club.primary_color,
                      borderColor: club.secondary_color,
                    }}
                  >
                    <span className="text-xs font-black text-white leading-none">{player.ovr}</span>
                    <span className="text-[9px] font-bold text-amber-300 leading-none">{coord.label}</span>
                  </div>
                  <span className="mt-1 px-1.5 py-0.5 rounded bg-[#03120B]/90 text-[10px] font-bold text-white whitespace-nowrap border border-emerald-500/30">
                    {player.name.split(' ').slice(-1)[0]}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="text-xs text-slate-400 text-center">
            Tip: Click any player on the pitch, bench, or reserves to swap positions, then click <b>Save Lineup</b>.
          </p>
        </div>

        {/* Right: Substitutes & Reserves */}
        <div className="lg:col-span-5 space-y-5">
          <div>
            <div className="flex items-center gap-2 mb-2.5">
              <Users className="w-4 h-4 text-emerald-400" />
              <h3 className="text-sm font-bold uppercase tracking-wider text-slate-200">
                Matchday Substitutes ({localSubs.length})
              </h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5">
              {localSubs.map((player, idx) => (
                <PlayerCard
                  key={player.id}
                  player={player}
                  compact
                  selected={selectedSlot?.group === 'SUB' && selectedSlot.index === idx}
                  onClick={() => handleSelectPlayer('SUB', idx)}
                />
              ))}
            </div>
          </div>

          {localReserves.length > 0 && (
            <div>
              <h3 className="text-sm font-bold uppercase tracking-wider text-slate-300 mb-2.5">
                Club Reserves ({localReserves.length})
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5 max-h-64 overflow-y-auto pr-1">
                {localReserves.map((player, idx) => (
                  <PlayerCard
                    key={player.id}
                    player={player}
                    compact
                    selected={selectedSlot?.group === 'RESERVE' && selectedSlot.index === idx}
                    onClick={() => handleSelectPlayer('RESERVE', idx)}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
