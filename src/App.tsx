import React, { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  Coins,
  Gem,
  Globe,
  Play,
  Shield,
  ShoppingBag,
  Trophy,
  Users,
} from 'lucide-react';
import { api } from './api';
import { GlobalCommunity } from './components/GlobalCommunity';
import { MarketAndStore } from './components/MarketAndStore';
import { MatchEngine3D } from './components/MatchEngine3D';
import { OnboardingFlow } from './components/OnboardingFlow';
import { SquadManager } from './components/SquadManager';
import { TrainingCenter } from './components/TrainingCenter';
import type { ClubState, MatchMode } from './types';

type TabId = 'squad' | 'training' | 'market' | 'community';

export function App() {
  const [clubState, setClubState] = useState<ClubState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<TabId>('squad');
  const [showOnboarding, setShowOnboarding] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  const [matchConfig, setMatchConfig] = useState<{
    active: boolean;
    mode: MatchMode;
    opponentName: string;
  }>({ active: false, mode: 'Quick Match', opponentName: 'Sivakasi Sparks FC' });

  const notify = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3200);
  }, []);

  const loadClub = useCallback(async () => {
    try {
      const data = await api.getClub();
      setClubState(data);
      setError(null);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Unable to connect to FOOTBALLVERSE backend');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadClub();
  }, [loadClub]);

  if (loading) {
    return (
      <div className="min-h-screen fv-stadium-bg flex items-center justify-center text-white">
        <div className="text-center space-y-3">
          <div className="w-12 h-12 border-4 border-emerald-400 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-bold tracking-wider uppercase text-emerald-100">
            Loading FOOTBALLVERSE Ecosystem...
          </p>
        </div>
      </div>
    );
  }

  if (error || !clubState) {
    return (
      <div className="min-h-screen fv-stadium-bg flex items-center justify-center p-6 text-white">
        <div className="max-w-md w-full rounded-2xl bg-[#051810]/90 backdrop-blur-md border border-red-500/40 p-6 text-center space-y-4 shadow-2xl">
          <h1 className="text-xl font-black text-red-400">Backend Connection Needed</h1>
          <p className="text-xs text-slate-300">{error}</p>
          <button
            onClick={loadClub}
            className="px-4 py-2 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-xs cursor-pointer transition"
          >
            Retry Connection
          </button>
        </div>
      </div>
    );
  }

  const { club } = clubState;

  if (showOnboarding && !matchConfig.active) {
    return (
      <OnboardingFlow
        clubState={clubState}
        onComplete={async () => {
          await loadClub();
          setShowOnboarding(false);
          notify('Club & T-Shirt registered!');
        }}
        onSkipToHub={() => setShowOnboarding(false)}
        onQuickPlay={() => {
          setShowOnboarding(false);
          setMatchConfig({
            active: true,
            mode: 'Quick Match',
            opponentName: 'Sivakasi Sparks FC',
          });
        }}
      />
    );
  }

  return (
    <div className="min-h-screen fv-stadium-bg text-slate-100 flex flex-col relative">
      {/* Subtle Tactical Pitch Lines Overlay */}
      <div className="fixed inset-0 fv-pitch-lines pointer-events-none z-0 opacity-70" />

      {/* Fullscreen 3D Match */}
      {matchConfig.active && (
        <MatchEngine3D
          clubState={clubState}
          mode={matchConfig.mode}
          opponentName={matchConfig.opponentName}
          onExit={() => setMatchConfig((m) => ({ ...m, active: false }))}
          onMatchRecorded={loadClub}
        />
      )}

      {/* Top Header */}
      <header className="sticky top-0 z-30 bg-[#04150D]/90 backdrop-blur-md border-b border-emerald-500/25 shadow-lg shadow-black/30">
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-400 via-emerald-500 to-amber-400 flex items-center justify-center font-black text-slate-950 shadow-lg shadow-emerald-500/25">
              FV
            </div>
            <div>
              <div className="text-base font-black tracking-tight text-white leading-none">
                FOOTBALLVERSE
              </div>
              <div className="text-[10px] font-semibold text-emerald-400 tracking-wider uppercase mt-0.5">
                Build Your Club · Collect Legends · Rule The World
              </div>
            </div>
          </div>

          {/* Economy & Club Stats */}
          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#03120B]/80 border border-emerald-500/25">
              <Coins className="w-3.5 h-3.5 text-amber-400" />
              <span className="font-bold text-amber-300">{club.coins.toLocaleString()}</span>
            </div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#03120B]/80 border border-emerald-500/25">
              <Gem className="w-3.5 h-3.5 text-cyan-400" />
              <span className="font-bold text-cyan-300">{club.gems.toLocaleString()}</span>
            </div>
            <div className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#03120B]/80 border border-emerald-500/25">
              <Users className="w-3.5 h-3.5 text-emerald-400" />
              <span className="font-bold text-slate-200">{club.fans.toLocaleString()} Fans</span>
            </div>
            <div className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#03120B]/80 border border-emerald-500/25">
              <Trophy className="w-3.5 h-3.5 text-amber-400" />
              <span className="font-bold text-slate-200">{club.rating_points} Pts</span>
            </div>
            <button
              onClick={() => setShowOnboarding(true)}
              className="px-3 py-1.5 rounded-xl bg-emerald-950/70 hover:bg-emerald-900/70 border border-emerald-500/25 text-emerald-100 font-bold cursor-pointer transition"
            >
              Kit &amp; Setup
            </button>
            <button
              onClick={() =>
                setMatchConfig({
                  active: true,
                  mode: 'Quick Match',
                  opponentName: 'Sivakasi Sparks FC',
                })
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-emerald-400 to-lime-400 hover:from-emerald-300 hover:to-lime-300 text-slate-950 font-black cursor-pointer transition shadow-lg shadow-emerald-500/25"
            >
              <Play className="w-3.5 h-3.5 fill-current" /> Kick Off
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="max-w-7xl mx-auto px-4 flex gap-1 overflow-x-auto">
          {[
            { id: 'squad', label: 'Club & Squad', icon: Shield },
            { id: 'training', label: 'Training & Stadium', icon: Building2 },
            { id: 'market', label: 'Market, Store & Pass', icon: ShoppingBag },
            { id: 'community', label: 'Play & Global Rankings', icon: Globe },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as TabId)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 whitespace-nowrap transition cursor-pointer ${
                  active
                    ? 'border-emerald-400 text-emerald-300 bg-emerald-950/50'
                    : 'border-transparent text-slate-400 hover:text-emerald-200'
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1 max-w-7xl w-full mx-auto px-4 py-6">
        {activeTab === 'squad' && (
          <SquadManager
            clubState={clubState}
            onRefresh={loadClub}
            onStartMatch={() =>
              setMatchConfig({
                active: true,
                mode: 'Quick Match',
                opponentName: 'Sivakasi Sparks FC',
              })
            }
            onNotify={notify}
          />
        )}
        {activeTab === 'training' && (
          <TrainingCenter clubState={clubState} onRefresh={loadClub} onNotify={notify} />
        )}
        {activeTab === 'market' && (
          <MarketAndStore club={club} onRefresh={loadClub} onNotify={notify} />
        )}
        {activeTab === 'community' && (
          <GlobalCommunity
            clubName={club.name}
            onLaunchMatch={(mode, opponentName) =>
              setMatchConfig({ active: true, mode, opponentName })
            }
          />
        )}
      </main>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-40 px-4 py-3 rounded-xl bg-[#061D13]/95 backdrop-blur-md border border-emerald-400/70 text-xs font-bold text-white shadow-2xl">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
