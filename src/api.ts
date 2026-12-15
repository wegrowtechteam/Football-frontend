import type {
  ClubState,
  Facility,
  FormationName,
  LeaderboardClub,
  MatchHistoryItem,
  MatchMode,
  Player,
  SeasonReward,
  StoreItem,
  TacticName,
} from './types';

const rawApiUrl = (import.meta.env.VITE_API_URL as string | undefined)?.trim();
const normalizedApiOrigin = rawApiUrl ? rawApiUrl.replace(/\/$/, '') : '';

const API_BASE = normalizedApiOrigin ? `${normalizedApiOrigin}/api` : '/api';

export function getMatchWsUrl(roomId: string): string {
  if (normalizedApiOrigin) {
    const wsOrigin = normalizedApiOrigin.replace(/^https:/i, 'wss:').replace(/^http:/i, 'ws:');
    return `${wsOrigin}/ws/match/${roomId}`;
  }
  const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
  return `${proto}://${window.location.host}/ws/match/${roomId}`;
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: 'Request failed' }));
    throw new Error(err.detail || `HTTP ${res.status}`);
  }
  return res.json();
}

export const api = {
  getClub: () => request<ClubState>('/club'),
  updateClub: (data: {
    name: string;
    short_code: string;
    country: string;
    primary_color: string;
    secondary_color: string;
    stadium_name: string;
  }) => request<{ club: ClubState['club'] }>('/club', { method: 'POST', body: JSON.stringify(data) }),

  updateFormation: (data: {
    formation: FormationName;
    tactic: TacticName;
    starter_ids: number[];
    sub_ids: number[];
  }) => request<ClubState>('/squad/formation', { method: 'PUT', body: JSON.stringify(data) }),

  getMarket: () => request<{ players: Player[] }>('/players/market'),
  recruitPlayer: (player_id: number, currency: 'coins' | 'gems') =>
    request<{ message: string; club_state: ClubState }>('/players/recruit', {
      method: 'POST',
      body: JSON.stringify({ player_id, currency }),
    }),

  trainPlayer: (player_id: number, drill: string) =>
    request<{ player: Player; xp_gained: number }>(`/players/${player_id}/train`, {
      method: 'POST',
      body: JSON.stringify({ drill }),
    }),

  getFacilities: () => request<{ facilities: Facility[] }>('/facilities'),
  upgradeFacility: (facility_id: string) =>
    request<{ facilities: Facility[] }>(`/facilities/${facility_id}/upgrade`, { method: 'POST' }),

  getStore: () => request<{ items: StoreItem[]; club: ClubState['club'] }>('/store'),
  buyStoreItem: (item_id: string) =>
    request<{ items: StoreItem[]; club: ClubState['club'] }>('/store/buy', {
      method: 'POST',
      body: JSON.stringify({ item_id }),
    }),
  equipStoreItem: (item_id: string) =>
    request<{ items: StoreItem[]; club: ClubState['club'] }>('/store/equip', {
      method: 'POST',
      body: JSON.stringify({ item_id }),
    }),

  getSeasonPass: () => request<{ season_xp: number; tiers: SeasonReward[] }>('/season-pass'),
  claimSeasonReward: (tier: number) =>
    request<{ season_xp: number; tiers: SeasonReward[] }>('/season-pass/claim', {
      method: 'POST',
      body: JSON.stringify({ tier }),
    }),

  getRankings: () =>
    request<{ leaderboard: LeaderboardClub[]; recent_matches: MatchHistoryItem[] }>('/rankings'),

  recordMatch: (data: {
    mode: MatchMode;
    opponent_name: string;
    goals_for: number;
    goals_against: number;
    possession: number;
    shots: number;
    passes_completed: number;
    tackles_won: number;
    scorer_ids: number[];
  }) =>
    request<{
      coins_earned: number;
      gems_earned: number;
      xp_gained: number;
      rating_delta: number;
      club_state: ClubState;
    }>('/matches/record', { method: 'POST', body: JSON.stringify(data) }),
};
