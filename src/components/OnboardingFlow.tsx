import React, { useState } from 'react';
import { ArrowRight, Check, Play, Shield, Shirt, Sparkles, Trophy, Users } from 'lucide-react';
import { api } from '../api';
import type { ClubState, FormationName } from '../types';

interface OnboardingFlowProps {
  clubState: ClubState;
  onComplete: () => Promise<void>;
  onSkipToHub: () => void;
  onQuickPlay: () => void;
}

const KIT_PRESETS = [
  { name: 'WeGrow Navy', primary: '#0B2447', secondary: '#F26419' },
  { name: 'Royal Gold', primary: '#1E293B', secondary: '#EAB308' },
  { name: 'Crimson Blaze', primary: '#991B1B', secondary: '#F8FAFC' },
  { name: 'Emerald Pulse', primary: '#065F46', secondary: '#34D399' },
  { name: 'Electric Blue', primary: '#1D4ED8', secondary: '#FDE047' },
];

export const OnboardingFlow: React.FC<OnboardingFlowProps> = ({
  clubState,
  onComplete,
  onSkipToHub,
  onQuickPlay,
}) => {
  const [step, setStep] = useState<'welcome' | 'club' | 'jersey' | 'players'>('welcome');
  const [clubName, setClubName] = useState(clubState.club.name);
  const [shortCode, setShortCode] = useState(clubState.club.short_code);
  const [country, setCountry] = useState(clubState.club.country);
  const [stadiumName, setStadiumName] = useState(clubState.club.stadium_name);

  const [primaryColor, setPrimaryColor] = useState(clubState.club.primary_color);
  const [secondaryColor, setSecondaryColor] = useState(clubState.club.secondary_color);
  const [jerseyPattern, setJerseyPattern] = useState<'solid' | 'stripes' | 'sash' | 'band'>('stripes');
  const [captainNum, setCaptainNum] = useState('10');

  const [formation, setFormation] = useState<FormationName>(clubState.club.formation);
  const [captainId, setCaptainId] = useState<number>(clubState.starters[9]?.id ?? clubState.starters[0]?.id);
  const [saving, setSaving] = useState(false);

  const handleFinishRegistration = async () => {
    setSaving(true);
    try {
      await api.updateClub({
        name: clubName || 'GOLIVERSE UNITED',
        short_code: (shortCode || 'GLV').slice(0, 4).toUpperCase(),
        country,
        primary_color: primaryColor,
        secondary_color: secondaryColor,
        stadium_name: stadiumName || 'Goliverse Arena',
      });
      await api.updateFormation({
        formation,
        tactic: clubState.club.tactic,
        starter_ids: clubState.starters.map((p) => p.id),
        sub_ids: clubState.subs.map((p) => p.id),
      });
      await onComplete();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen fv-stadium-bg text-white flex flex-col justify-center items-center p-4 sm:p-8 relative overflow-hidden">
      {/* Subtle Pitch Lines Overlay */}
      <div className="fixed inset-0 fv-pitch-lines pointer-events-none z-0 opacity-85" />

      {/* Top Progress Dots */}
      {step !== 'welcome' && (
        <div className="relative z-10 flex items-center gap-3 mb-6">
          {[
            { id: 'club', label: '1. Group & Club' },
            { id: 'jersey', label: '2. T-Shirt & Kit' },
            { id: 'players', label: '3. Select Players' },
          ].map((s) => (
            <button
              key={s.id}
              onClick={() => setStep(s.id as 'club' | 'jersey' | 'players')}
              className={`px-3 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                step === s.id
                  ? 'bg-emerald-400 text-slate-950 shadow-lg shadow-emerald-500/25'
                  : 'bg-[#051810]/85 text-emerald-100 border border-emerald-500/30 hover:border-emerald-400/60'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      )}

      {/* WELCOME FIRST-OPEN SCREEN */}
      {step === 'welcome' && (
        <div className="relative z-10 max-w-3xl w-full rounded-3xl bg-[#04150D]/80 border border-emerald-500/25 p-8 sm:p-12 text-center space-y-6 shadow-2xl shadow-black/60 backdrop-blur-md">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 text-xs font-black tracking-widest uppercase">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" /> FOOTBALLVERSE · GOLIVERSE × WEGROW
          </div>

          <h1 className="text-4xl sm:text-6xl font-black tracking-tight leading-none">
            BUILD YOUR CLUB.
            <span className="block bg-gradient-to-r from-emerald-400 via-lime-300 to-amber-300 bg-clip-text text-transparent mt-1">
              RULE THE WORLD.
            </span>
          </h1>

          <p className="text-sm sm:text-base text-slate-200 max-w-xl mx-auto">
            Register your football group, design your custom T-shirt &amp; kit, select your starting XI,
            and step onto the live 3D stadium pitch with full crowd atmosphere &amp; sound effects.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-left pt-2">
            {[
              { icon: Shield, title: 'Register Group', desc: 'Create your club crest, stadium & country.' },
              { icon: Shirt, title: 'Custom T-Shirt', desc: 'Design kit colors, stripes & captain number.' },
              { icon: Trophy, title: '3D 11v11 Stadium', desc: 'Clear player faces, live audience & audio.' },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="rounded-2xl bg-[#072115]/80 border border-emerald-500/20 p-4">
                  <Icon className="w-5 h-5 text-emerald-400 mb-2" />
                  <div className="font-bold text-sm text-white">{item.title}</div>
                  <div className="text-xs text-slate-300/80 mt-0.5">{item.desc}</div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-4">
            <button
              onClick={() => setStep('club')}
              className="inline-flex items-center gap-2 px-7 py-3.5 rounded-2xl bg-gradient-to-r from-emerald-400 to-lime-400 hover:from-emerald-300 hover:to-lime-300 text-slate-950 font-black text-sm shadow-xl shadow-emerald-500/25 cursor-pointer transition"
            >
              Register Club &amp; Jersey <ArrowRight className="w-4 h-4" />
            </button>
            <button
              onClick={onQuickPlay}
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-[#082417]/90 hover:bg-[#0B301F] text-white font-bold text-sm border border-emerald-500/30 cursor-pointer transition"
            >
              <Play className="w-4 h-4 text-amber-400 fill-current" /> Instant 3D Kick-Off
            </button>
            <button
              onClick={onSkipToHub}
              className="px-5 py-3.5 rounded-2xl text-emerald-200 hover:text-white font-semibold text-sm cursor-pointer transition"
            >
              Open Club Hub →
            </button>
          </div>
        </div>
      )}

      {/* STEP 1: REGISTER GROUP / CLUB */}
      {step === 'club' && (
        <div className="relative z-10 max-w-xl w-full rounded-3xl bg-[#04150D]/85 backdrop-blur-md border border-emerald-500/25 p-6 sm:p-8 space-y-5 shadow-2xl">
          <div>
            <span className="text-xs font-bold text-emerald-400 uppercase tracking-wider">Step 1 of 3</span>
            <h2 className="text-2xl font-black mt-1">Register Your Group &amp; Club</h2>
            <p className="text-xs text-slate-300/80 mt-1">
              Personalise your football club identity for online leagues and the 3D stadium scoreboard.
            </p>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-bold text-emerald-100 mb-1">Club / Group Name</label>
              <input
                value={clubName}
                onChange={(e) => setClubName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#03120B]/90 border border-emerald-500/30 text-sm text-white focus:outline-none focus:border-emerald-400"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-emerald-100 mb-1">3-Letter Tag</label>
                <input
                  value={shortCode}
                  maxLength={4}
                  onChange={(e) => setShortCode(e.target.value.toUpperCase())}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#03120B]/90 border border-emerald-500/30 text-sm text-white uppercase focus:outline-none focus:border-emerald-400"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-emerald-100 mb-1">Home Country</label>
                <select
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#03120B]/90 border border-emerald-500/30 text-sm text-white focus:outline-none focus:border-emerald-400"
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
            </div>
            <div>
              <label className="block text-xs font-bold text-emerald-100 mb-1">Home Stadium Name</label>
              <input
                value={stadiumName}
                onChange={(e) => setStadiumName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#03120B]/90 border border-emerald-500/30 text-sm text-white focus:outline-none focus:border-emerald-400"
              />
            </div>
          </div>

          <div className="flex justify-between pt-2">
            <button
              onClick={() => setStep('welcome')}
              className="px-4 py-2.5 rounded-xl bg-[#072115] border border-emerald-500/25 text-emerald-100 text-xs font-bold cursor-pointer"
            >
              Back
            </button>
            <button
              onClick={() => setStep('jersey')}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-black text-xs cursor-pointer transition"
            >
              Next: Design T-Shirt <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 2: T-SHIRT / JERSEY DESIGNER */}
      {step === 'jersey' && (
        <div className="relative z-10 max-w-2xl w-full rounded-3xl bg-[#04150D]/85 backdrop-blur-md border border-emerald-500/25 p-6 sm:p-8 space-y-6 shadow-2xl">
          <div>
            <span className="text-xs font-bold text-emerald-400 uppercase tracking-wider">Step 2 of 3</span>
            <h2 className="text-2xl font-black mt-1">Design Your Club T-Shirt &amp; Kit</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
            {/* Live Visual SVG Jersey Preview */}
            <div className="rounded-2xl bg-[#072115]/85 border border-emerald-500/25 p-6 flex flex-col items-center justify-center">
              <svg viewBox="0 0 200 210" className="w-48 h-48 drop-shadow-2xl">
                {/* Sleeves & Body */}
                <path
                  d="M55 25 L20 55 L42 82 L60 66 L60 185 L140 185 L140 66 L158 82 L180 55 L145 25 L122 20 Q100 38 78 20 Z"
                  fill={primaryColor}
                  stroke={secondaryColor}
                  strokeWidth="4"
                />
                {/* Pattern Overlay */}
                {jerseyPattern === 'stripes' && (
                  <>
                    <rect x="74" y="34" width="12" height="148" fill={secondaryColor} opacity="0.85" />
                    <rect x="114" y="34" width="12" height="148" fill={secondaryColor} opacity="0.85" />
                  </>
                )}
                {jerseyPattern === 'sash' && (
                  <polygon points="62,40 85,28 138,165 138,183 115,183 62,62" fill={secondaryColor} opacity="0.85" />
                )}
                {jerseyPattern === 'band' && (
                  <rect x="62" y="74" width="76" height="28" fill={secondaryColor} opacity="0.9" />
                )}
                {/* Collar */}
                <path d="M78 20 Q100 40 122 20" fill="none" stroke={secondaryColor} strokeWidth="5" />
                {/* Short Code Crest */}
                <circle cx="120" cy="60" r="11" fill="#06152B" stroke={secondaryColor} strokeWidth="2" />
                <text x="120" y="64" textAnchor="middle" fill="#fff" fontSize="8" fontWeight="bold">
                  {shortCode.slice(0, 3)}
                </text>
                {/* Captain Number */}
                <text
                  x="100"
                  y="138"
                  textAnchor="middle"
                  fill="#ffffff"
                  stroke="#06152B"
                  strokeWidth="2"
                  fontSize="42"
                  fontWeight="900"
                >
                  {captainNum || '10'}
                </text>
              </svg>
              <div className="text-xs font-bold text-slate-300 mt-2">
                {clubName} Home Kit
              </div>
            </div>

            {/* Kit Controls */}
            <div className="space-y-4">
              <div>
                <div className="text-xs font-bold text-slate-300 mb-2">Preset Club Palettes</div>
                <div className="flex flex-wrap gap-2">
                  {KIT_PRESETS.map((p) => (
                    <button
                      key={p.name}
                      onClick={() => {
                        setPrimaryColor(p.primary);
                        setSecondaryColor(p.secondary);
                      }}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#03120B]/90 border border-emerald-500/30 text-xs cursor-pointer hover:border-emerald-400/60"
                    >
                      <span className="w-3 h-3 rounded-full" style={{ backgroundColor: p.primary }} />
                      <span className="w-3 h-3 rounded-full" style={{ backgroundColor: p.secondary }} />
                      <span>{p.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Shirt Color</label>
                  <input
                    type="color"
                    value={primaryColor}
                    onChange={(e) => setPrimaryColor(e.target.value)}
                    className="w-full h-9 rounded cursor-pointer bg-transparent"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Trim Color</label>
                  <input
                    type="color"
                    value={secondaryColor}
                    onChange={(e) => setSecondaryColor(e.target.value)}
                    className="w-full h-9 rounded cursor-pointer bg-transparent"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Shirt #</label>
                  <input
                    value={captainNum}
                    maxLength={2}
                    onChange={(e) => setCaptainNum(e.target.value.replace(/\D/g, ''))}
                    className="w-full h-9 px-2 rounded-lg bg-[#03120B]/90 border border-emerald-500/30 text-sm text-white text-center font-bold"
                  />
                </div>
              </div>

              <div>
                <div className="text-xs font-bold text-slate-300 mb-2">Jersey Style</div>
                <div className="grid grid-cols-4 gap-2">
                  {(['solid', 'stripes', 'sash', 'band'] as const).map((pat) => (
                    <button
                      key={pat}
                      onClick={() => setJerseyPattern(pat)}
                      className={`py-1.5 rounded-lg text-xs font-bold capitalize cursor-pointer ${
                        jerseyPattern === pat
                          ? 'bg-emerald-400 text-slate-950'
                          : 'bg-[#03120B]/90 text-slate-300 border border-emerald-500/30'
                      }`}
                    >
                      {pat}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-between pt-2">
            <button
              onClick={() => setStep('club')}
              className="px-4 py-2.5 rounded-xl bg-[#072115] border border-emerald-500/25 text-emerald-100 text-xs font-bold cursor-pointer"
            >
              Back
            </button>
            <button
              onClick={() => setStep('players')}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-black text-xs cursor-pointer transition"
            >
              Next: Select Players <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 3: SELECT PLAYERS & FORMATION */}
      {step === 'players' && (
        <div className="relative z-10 max-w-2xl w-full rounded-3xl bg-[#04150D]/85 backdrop-blur-md border border-emerald-500/25 p-6 sm:p-8 space-y-5 shadow-2xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-xs font-bold text-emerald-400 uppercase tracking-wider">Step 3 of 3</span>
              <h2 className="text-2xl font-black mt-1">Select Formation &amp; Team Captain</h2>
            </div>
            <div className="flex items-center gap-1.5 text-xs text-emerald-100">
              <Users className="w-4 h-4 text-emerald-400" /> {clubState.starters.length} Starters Ready
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {(['4-3-3', '4-4-2', '3-5-2', '4-2-3-1', '1-3-4-3'] as FormationName[]).map((f) => (
              <button
                key={f}
                onClick={() => setFormation(f)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  formation === f
                    ? 'bg-emerald-400 text-slate-950'
                    : 'bg-[#03120B]/90 text-slate-300 border border-emerald-500/30'
                }`}
              >
                {f}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-1">
            {clubState.starters.map((p) => {
              const isCap = p.id === captainId;
              return (
                <button
                  key={p.id}
                  onClick={() => setCaptainId(p.id)}
                  className={`p-3 rounded-xl border text-left flex items-center justify-between cursor-pointer transition ${
                    isCap
                      ? 'bg-emerald-500/20 border-emerald-400 text-white'
                      : 'bg-[#072115]/75 border-emerald-500/20 text-slate-300'
                  }`}
                >
                  <div>
                    <div className="font-bold text-sm">{p.name}</div>
                    <div className="text-[11px] text-slate-300/75">
                      {p.position} · {p.play_style}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-lg font-black text-amber-400">{p.ovr}</div>
                    {isCap && <div className="text-[10px] font-bold text-emerald-400">CAPTAIN</div>}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex justify-between pt-2">
            <button
              onClick={() => setStep('jersey')}
              className="px-4 py-2.5 rounded-xl bg-[#072115] border border-emerald-500/25 text-emerald-100 text-xs font-bold cursor-pointer"
            >
              Back
            </button>
            <button
              disabled={saving}
              onClick={handleFinishRegistration}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-emerald-400 to-lime-400 hover:from-emerald-300 hover:to-lime-300 text-slate-950 font-black text-xs cursor-pointer transition shadow-lg shadow-emerald-500/25"
            >
              <Check className="w-4 h-4" />
              {saving ? 'Saving Club...' : 'Complete & Enter Club'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
