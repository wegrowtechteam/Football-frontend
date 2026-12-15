import React, { useEffect, useState } from 'react';
import { Award, CheckCircle2, Coins, Gem, Palette, ShoppingBag, UserPlus } from 'lucide-react';
import { api } from '../api';
import type { Club, Player, SeasonReward, StoreItem } from '../types';
import { PlayerCard } from './PlayerCard';

interface MarketAndStoreProps {
  club: Club;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
}

export const MarketAndStore: React.FC<MarketAndStoreProps> = ({ club, onRefresh, onNotify }) => {
  const [subTab, setSubTab] = useState<'market' | 'store' | 'season'>('market');
  const [rarityFilter, setRarityFilter] = useState<'ALL' | 'LOW' | 'GOLD' | 'ELITE'>('ALL');
  const [marketPlayers, setMarketPlayers] = useState<Player[]>([]);
  const [storeItems, setStoreItems] = useState<StoreItem[]>([]);
  const [seasonXp, setSeasonXp] = useState(0);
  const [seasonTiers, setSeasonTiers] = useState<SeasonReward[]>([]);
  const [busy, setBusy] = useState(false);

  const loadAll = async () => {
    try {
      const [mRes, sRes, pRes] = await Promise.all([
        api.getMarket(),
        api.getStore(),
        api.getSeasonPass(),
      ]);
      setMarketPlayers(mRes.players);
      setStoreItems(sRes.items);
      setSeasonXp(pRes.season_xp);
      setSeasonTiers(pRes.tiers);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleRecruit = async (player: Player, currency: 'coins' | 'gems') => {
    setBusy(true);
    try {
      const res = await api.recruitPlayer(player.id, currency);
      await Promise.all([loadAll(), onRefresh()]);
      onNotify(res.message);
    } catch (e: unknown) {
      onNotify(e instanceof Error ? e.message : 'Recruit failed');
    } finally {
      setBusy(false);
    }
  };

  const handleBuyItem = async (itemId: string) => {
    setBusy(true);
    try {
      const res = await api.buyStoreItem(itemId);
      setStoreItems(res.items);
      await onRefresh();
      onNotify('Customisation item unlocked!');
    } catch (e: unknown) {
      onNotify(e instanceof Error ? e.message : 'Purchase failed');
    } finally {
      setBusy(false);
    }
  };

  const handleEquipItem = async (itemId: string) => {
    setBusy(true);
    try {
      const res = await api.equipStoreItem(itemId);
      setStoreItems(res.items);
      await onRefresh();
      onNotify('Item equipped for your next 3D match!');
    } catch (e: unknown) {
      onNotify(e instanceof Error ? e.message : 'Equip failed');
    } finally {
      setBusy(false);
    }
  };

  const handleClaimTier = async (tier: number) => {
    setBusy(true);
    try {
      const res = await api.claimSeasonReward(tier);
      setSeasonTiers(res.tiers);
      setSeasonXp(res.season_xp);
      await onRefresh();
      onNotify(`Season Pass Tier ${tier} reward claimed!`);
    } catch (e: unknown) {
      onNotify(e instanceof Error ? e.message : 'Claim failed');
    } finally {
      setBusy(false);
    }
  };

  const filteredMarket = marketPlayers.filter((p) => {
    if (rarityFilter === 'LOW') return p.rarity === 'Bronze' || p.rarity === 'Silver';
    if (rarityFilter === 'GOLD') return p.rarity === 'Gold';
    if (rarityFilter === 'ELITE') return p.rarity === 'Elite' || p.rarity === 'Icon' || p.rarity === 'Legend';
    return true;
  });

  const isEquipped = (item: StoreItem) =>
    item.id === club.equipped_kit ||
    item.id === club.equipped_boots ||
    item.id === club.equipped_stadium_theme ||
    item.id === club.equipped_celebration;

  return (
    <div className="space-y-6">
      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2 bg-[#061D13]/85 backdrop-blur-md p-1.5 rounded-xl border border-emerald-500/25 w-fit">
        {[
          { id: 'market', label: 'Player Market', icon: UserPlus },
          { id: 'store', label: 'Customisation Store', icon: Palette },
          { id: 'season', label: 'Season Pass', icon: Award },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setSubTab(t.id as 'market' | 'store' | 'season')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                subTab === t.id
                  ? 'bg-emerald-400 text-slate-950'
                  : 'text-slate-300 hover:bg-emerald-900/50'
              }`}
            >
              <Icon className="w-4 h-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Player Market */}
      {subTab === 'market' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-black text-white">Direct Player Market</h2>
              <p className="text-xs text-slate-400">
                Transparent direct signings — choose the exact player card you want with Coins or Premium Gems.
              </p>
            </div>
            <div className="flex gap-1.5">
              {[
                { id: 'ALL', label: 'All Tiers' },
                { id: 'LOW', label: 'Bronze / Silver (50-74)' },
                { id: 'GOLD', label: 'Gold (75-84)' },
                { id: 'ELITE', label: 'Elite / Icon / Legend (85-99)' },
              ].map((f) => (
                <button
                  key={f.id}
                  onClick={() => setRarityFilter(f.id as 'ALL' | 'LOW' | 'GOLD' | 'ELITE')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    rarityFilter === f.id
                      ? 'bg-emerald-400 text-slate-950 font-bold'
                      : 'bg-[#061D13]/85 text-slate-300 border border-emerald-500/20'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredMarket.map((p) => (
              <PlayerCard
                key={p.id}
                player={p}
                actionSlot={
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      disabled={busy}
                      onClick={() => handleRecruit(p, 'coins')}
                      className="inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 text-xs font-bold cursor-pointer"
                    >
                      <Coins className="w-3.5 h-3.5" /> {p.price_coins.toLocaleString()}
                    </button>
                    <button
                      disabled={busy}
                      onClick={() => handleRecruit(p, 'gems')}
                      className="inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-cyan-300 text-xs font-bold cursor-pointer"
                    >
                      <Gem className="w-3.5 h-3.5" /> {p.price_gems}
                    </button>
                  </div>
                }
              />
            ))}
          </div>
          {filteredMarket.length === 0 && (
            <div className="p-8 text-center rounded-2xl bg-[#061D13]/75 border border-emerald-500/20 text-slate-300 text-sm">
              All players in this tier have already been signed to your club!
            </div>
          )}
        </div>
      )}

      {/* Customisation Store */}
      {subTab === 'store' && (
        <div className="space-y-4">
          <div>
            <h2 className="text-xl font-black text-white">Customisation Store</h2>
            <p className="text-xs text-slate-400">
              Personalise your Kits, Boots, 3D Stadium Themes, and Goal Celebrations.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {storeItems.map((item) => {
              const equipped = isEquipped(item);
              return (
                <div
                  key={item.id}
                  className="rounded-2xl bg-[#061D13]/85 backdrop-blur-md border border-emerald-500/20 p-4 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start gap-3">
                    <div
                      className="w-11 h-11 rounded-xl border border-white/20 shrink-0 flex items-center justify-center"
                      style={{ backgroundColor: item.preview_color }}
                    >
                      <ShoppingBag className="w-5 h-5 text-white/90" />
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                        {item.category}
                      </span>
                      <h4 className="font-bold text-sm text-white">{item.name}</h4>
                      <p className="text-xs text-slate-300/80 mt-0.5">{item.description}</p>
                    </div>
                  </div>
                  <div className="pt-2 border-t border-emerald-500/20 flex justify-end">
                    {equipped ? (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-400">
                        <CheckCircle2 className="w-4 h-4" /> Equipped
                      </span>
                    ) : item.owned ? (
                      <button
                        disabled={busy}
                        onClick={() => handleEquipItem(item.id)}
                        className="px-3 py-1.5 rounded-lg bg-[#072115] border border-emerald-500/30 hover:bg-emerald-900/60 text-white text-xs font-bold cursor-pointer"
                      >
                        Equip
                      </button>
                    ) : (
                      <button
                        disabled={busy}
                        onClick={() => handleBuyItem(item.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-bold cursor-pointer"
                      >
                        <Coins className="w-3.5 h-3.5" /> {item.price_coins.toLocaleString()}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Season Pass */}
      {subTab === 'season' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-gradient-to-r from-[#061D13]/90 via-[#0C3321]/90 to-[#061D13]/90 backdrop-blur-md border border-emerald-500/25 p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
                Season 1 · Global Kick-Off
              </span>
              <h2 className="text-xl font-black text-white mt-0.5">Season Pass Progression</h2>
              <p className="text-xs text-slate-300 mt-1">
                Earn Season XP by playing 3D matches and completing player training drills.
              </p>
            </div>
            <div className="px-4 py-2 rounded-xl bg-[#03120B]/80 border border-emerald-500/25 text-right">
              <div className="text-[10px] uppercase text-slate-400">Your Season XP</div>
              <div className="text-2xl font-black text-emerald-400">{seasonXp} XP</div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {seasonTiers.map((t) => {
              const unlocked = seasonXp >= t.xp_required;
              return (
                <div
                  key={t.tier}
                  className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 ${
                    t.claimed
                      ? 'bg-[#061D13]/65 border-emerald-500/40'
                      : unlocked
                      ? 'bg-[#082619]/90 border-amber-400/60'
                      : 'bg-[#03120B]/75 border-emerald-500/15 opacity-75'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-emerald-400">TIER {t.tier}</span>
                      <span className="text-xs text-slate-400">{t.xp_required} XP</span>
                    </div>
                    <h4 className="font-bold text-base text-white mt-1">{t.title}</h4>
                    <p className="text-sm font-bold text-amber-300 mt-1">
                      +{t.reward_amount.toLocaleString()} {t.reward_type === 'coins' ? 'Coins' : 'Premium Gems'}
                    </p>
                  </div>
                  <div>
                    {t.claimed ? (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-400">
                        <CheckCircle2 className="w-4 h-4" /> Claimed
                      </span>
                    ) : (
                      <button
                        disabled={!unlocked || busy}
                        onClick={() => handleClaimTier(t.tier)}
                        className="w-full py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 disabled:bg-[#03120B] disabled:text-slate-500 text-slate-950 font-bold text-xs cursor-pointer"
                      >
                        {unlocked ? 'Claim Reward' : `Need ${t.xp_required - seasonXp} more XP`}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
