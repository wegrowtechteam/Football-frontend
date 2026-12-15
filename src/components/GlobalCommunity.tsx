import React, { useEffect, useRef, useState } from 'react';
import { Globe, Play, Radio, Shield, Trophy, Tv, Zap } from 'lucide-react';
import { api } from '../api';
import type { LeaderboardClub, MatchHistoryItem, MatchMode } from '../types';

interface GlobalCommunityProps {
  clubName: string;
  onLaunchMatch: (mode: MatchMode, opponentName: string) => void;
}

const MATCH_MODES: {
  mode: MatchMode;
  opponent: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
  badge: string;
}[] = [
  {
    mode: 'Quick Match',
    opponent: 'Sivakasi Sparks FC',
    desc: 'Casual 11v11 3D match to test tactics and earn matchday coins.',
    icon: Zap,
    badge: 'Casual',
  },
  {
    mode: 'Ranked Match',
    opponent: 'London Lions FC',
    desc: 'Skill-based matchmaking for Global Leaderboard rating points.',
    icon: Trophy,
    badge: 'Competitive',
  },
  {
    mode: 'Club League',
    opponent: 'Mumbai Strikers',
    desc: 'Club-versus-club seasonal league fixture with bonus fan growth.',
    icon: Shield,
    badge: 'League',
  },
  {
    mode: 'Weekly Cup',
    opponent: 'Sao Paulo Samba',
    desc: 'High-stakes knockout cup tie with extra Gem & Season XP rewards.',
    icon: Tv,
    badge: 'Tournament',
  },
];

export const GlobalCommunity: React.FC<GlobalCommunityProps> = ({ clubName, onLaunchMatch }) => {
  const [leaderboard, setLeaderboard] = useState<LeaderboardClub[]>([]);
  const [history, setHistory] = useState<MatchHistoryItem[]>([]);
  const [roomId, setRoomId] = useState('global-1v1-01');
  const [wsConnected, setWsConnected] = useState(false);
  const [chatLog, setChatLog] = useState<string[]>([]);
  const [chatInput, setChatInput] = useState('');
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    api
      .getRankings()
      .then((res) => {
        setLeaderboard(res.leaderboard);
        setHistory(res.recent_matches);
      })
      .catch(() => {});

    return () => {
      wsRef.current?.close();
    };
  }, []);

  const toggleWsRoom = () => {
    if (wsConnected) {
      wsRef.current?.close();
      wsRef.current = null;
      setWsConnected(false);
      return;
    }
    const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${proto}://${window.location.host}/ws/match/${roomId}`);
    ws.onopen = () => {
      setWsConnected(true);
      setChatLog((prev) => [...prev, `Connected to 1v1 Room "${roomId}"`]);
      ws.send(JSON.stringify({ type: 'join', club: clubName }));
    };
    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        if (msg.type === 'join') {
          setChatLog((prev) => [...prev, `${msg.club} joined the room.`]);
        } else if (msg.type === 'chat') {
          setChatLog((prev) => [...prev, `${msg.club}: ${msg.text}`]);
        }
      } catch {
        // ignore
      }
    };
    ws.onclose = () => {
      setWsConnected(false);
    };
    wsRef.current = ws;
  };

  const sendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || !wsRef.current) return;
    wsRef.current.send(JSON.stringify({ type: 'chat', club: clubName, text: chatInput.trim() }));
    setChatLog((prev) => [...prev, `${clubName} (You): ${chatInput.trim()}`]);
    setChatInput('');
  };

  return (
    <div className="space-y-6">
      {/* Match Modes Grid */}
      <div>
        <h2 className="text-xl font-black text-white">Play the World — Match Modes</h2>
        <p className="text-xs text-slate-400">
          Choose a competition mode to launch directly into the 3D 11v11 Three.js stadium with your active squad.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-4">
          {MATCH_MODES.map((m) => {
            const Icon = m.icon;
            return (
              <div
                key={m.mode}
                className="rounded-2xl bg-[#061D13]/85 backdrop-blur-md border border-emerald-500/20 hover:border-emerald-400/60 p-4 flex flex-col justify-between gap-4 transition"
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="p-2 rounded-lg bg-emerald-500/15 text-emerald-400">
                      <Icon className="w-4 h-4" />
                    </span>
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#03120B]/80 border border-emerald-500/25 text-emerald-200">
                      {m.badge}
                    </span>
                  </div>
                  <h3 className="font-bold text-base text-white">{m.mode}</h3>
                  <p className="text-xs text-slate-300/80 mt-1">{m.desc}</p>
                  <div className="text-[11px] text-amber-300 font-semibold mt-2">
                    vs {m.opponent}
                  </div>
                </div>
                <button
                  onClick={() => onLaunchMatch(m.mode, m.opponent)}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-black text-xs transition cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current" /> Kick Off
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Leaderboard + WebSocket 1v1 Lobby */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-2xl bg-[#061D13]/85 backdrop-blur-md border border-emerald-500/20 p-5">
          <div className="flex items-center gap-2 mb-4">
            <Globe className="w-5 h-5 text-emerald-400" />
            <h3 className="text-base font-black text-white">Global Club Rankings</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-emerald-500/20 text-slate-400">
                  <th className="py-2 pr-2">#</th>
                  <th className="py-2">Club</th>
                  <th className="py-2">Market</th>
                  <th className="py-2 text-center">OVR</th>
                  <th className="py-2 text-center">Wins</th>
                  <th className="py-2 text-right">Points</th>
                </tr>
              </thead>
              <tbody>
                {leaderboard.map((row, i) => (
                  <tr
                    key={`${row.club_name}-${i}`}
                    className={`border-b border-emerald-500/10 ${
                      row.is_user ? 'bg-emerald-500/15 text-emerald-200 font-bold' : 'text-slate-200'
                    }`}
                  >
                    <td className="py-2.5 pr-2 font-bold">{i + 1}</td>
                    <td className="py-2.5">{row.club_name}</td>
                    <td className="py-2.5 text-slate-400">{row.country}</td>
                    <td className="py-2.5 text-center">{row.ovr}</td>
                    <td className="py-2.5 text-center">{row.wins}</td>
                    <td className="py-2.5 text-right font-black text-amber-400">{row.points}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 space-y-4">
          {/* 1v1 WebSocket Lobby */}
          <div className="rounded-2xl bg-[#061D13]/85 backdrop-blur-md border border-emerald-500/20 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Radio className={`w-4 h-4 ${wsConnected ? 'text-emerald-400 animate-pulse' : 'text-slate-400'}`} />
                <h3 className="text-sm font-black text-white">1v1 Live Match Lobby (WebSocket)</h3>
              </div>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${wsConnected ? 'bg-emerald-500/20 text-emerald-300' : 'bg-[#03120B] text-slate-400'}`}>
                {wsConnected ? 'ONLINE' : 'OFFLINE'}
              </span>
            </div>

            <div className="flex gap-2">
              <input
                value={roomId}
                onChange={(e) => setRoomId(e.target.value)}
                disabled={wsConnected}
                placeholder="Room ID"
                className="flex-1 px-3 py-1.5 rounded-lg bg-[#03120B]/90 border border-emerald-500/25 text-xs text-white"
              />
              <button
                onClick={toggleWsRoom}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  wsConnected ? 'bg-red-500/20 text-red-300 border border-red-500/40' : 'bg-emerald-400 text-slate-950'
                }`}
              >
                {wsConnected ? 'Disconnect' : 'Join Room'}
              </button>
            </div>

            <div className="h-28 overflow-y-auto rounded-lg bg-[#03120B]/80 border border-emerald-500/20 p-2.5 text-[11px] space-y-1 text-slate-300">
              {chatLog.length === 0 ? (
                <div className="text-slate-500">Join a room to test real-time WebSocket lobby sync.</div>
              ) : (
                chatLog.map((line, i) => <div key={i}>{line}</div>)
              )}
            </div>

            {wsConnected && (
              <form onSubmit={sendChat} className="flex gap-2">
                <input
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Send matchday message..."
                  className="flex-1 px-3 py-1.5 rounded-lg bg-[#03120B]/90 border border-emerald-500/25 text-xs text-white"
                />
                <button type="submit" className="px-3 py-1.5 rounded-lg bg-emerald-950 border border-emerald-500/30 text-white text-xs font-bold cursor-pointer">
                  Send
                </button>
              </form>
            )}
          </div>

          {/* Recent Matches */}
          <div className="rounded-2xl bg-[#061D13]/85 backdrop-blur-md border border-emerald-500/20 p-5">
            <h3 className="text-sm font-black text-white mb-3">Recent Match Results</h3>
            {history.length === 0 ? (
              <p className="text-xs text-slate-400">Play a 3D match to record your club's match history.</p>
            ) : (
              <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                {history.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between text-xs bg-[#03120B]/75 border border-emerald-500/20 rounded-lg px-3 py-2"
                  >
                    <div>
                      <div className="font-bold text-white">
                        {m.goals_for} - {m.goals_against} vs {m.opponent_name}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {m.mode} · {m.possession}% Poss · {m.shots} Shots
                      </div>
                    </div>
                    <span className="text-amber-400 font-bold">+{m.coins_earned} C</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
