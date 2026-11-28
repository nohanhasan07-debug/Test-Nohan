import { useState, useMemo } from 'react';
import { Swords, Trophy, Calendar, Flame } from 'lucide-react';
import type { Match, Player } from '@/types';

interface HeadToHeadViewProps {
  players: Player[];
  matches: Match[];
}

export default function HeadToHeadView({ players, matches }: HeadToHeadViewProps) {
  // Default pemain A dan B (pemain ke-1 dan ke-2 dari daftar)
  const [playerAId, setPlayerAId] = useState<string>(() => players[0]?.id || '');
  const [playerBId, setPlayerBId] = useState<string>(() => players[1]?.id || players[0]?.id || '');

  const playerA = useMemo(() => players.find((p) => p.id === playerAId), [players, playerAId]);
  const playerB = useMemo(() => players.find((p) => p.id === playerBId), [players, playerBId]);

  const playerAName = playerA?.name || 'Pemain A';
  const playerBName = playerB?.name || 'Pemain B';

  // 1. Filter semua pertandingan di mana Pemain A bertanding MELAWAN Pemain B
  const matchesBetween = useMemo(() => {
    if (!playerAId || !playerBId || playerAId === playerBId) return [];

    return matches.filter((m) => {
      const teamA = m.teamA || [];
      const teamB = m.teamB || [];

      const aInTeamA = teamA.includes(playerAId);
      const bInTeamB = teamB.includes(playerBId);

      const aInTeamB = teamB.includes(playerAId);
      const bInTeamA = teamA.includes(playerBId);

      return (aInTeamA && bInTeamB) || (aInTeamB && bInTeamA);
    });
  }, [matches, playerAId, playerBId]);

  // 2. Kalkulasi Statistik Head to Head
  const stats = useMemo(() => {
    let winsA = 0;
    let winsB = 0;
    let draws = 0;
    let totalGamesA = 0;
    let totalGamesB = 0;

    for (const m of matchesBetween) {
      const aInTeamA = (m.teamA || []).includes(playerAId);
      const gamesA = aInTeamA ? m.gamesA : m.gamesB;
      const gamesB = aInTeamA ? m.gamesB : m.gamesA;

      totalGamesA += gamesA;
      totalGamesB += gamesB;

      if (gamesA > gamesB) winsA++;
      else if (gamesB > gamesA) winsB++;
      else draws++;
    }

    const gameDiff = totalGamesA - totalGamesB;
    const lastMatch = matchesBetween[0] || null;

    let lastWinnerName: string | null = null;
    if (lastMatch) {
      const aInTeamA = (lastMatch.teamA || []).includes(playerAId);
      const gA = aInTeamA ? lastMatch.gamesA : lastMatch.gamesB;
      const gB = aInTeamA ? lastMatch.gamesB : lastMatch.gamesA;

      if (gA > gB) lastWinnerName = playerAName;
      else if (gB > gA) lastWinnerName = playerBName;
      else lastWinnerName = 'Seri (Draw)';
    }

    return {
      winsA,
      winsB,
      draws,
      totalMeetings: matchesBetween.length,
      gameDiff,
      lastWinnerName,
    };
  }, [matchesBetween, playerAId, playerBId, playerAName, playerBName]);

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* ======================================================== */}
      {/* 1. SELECTOR PEMAIN A VS PEMAIN B */}
      {/* ======================================================== */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* DROPDOWN PEMAIN A */}
        <div>
          <label style={{ color: '#FF7A45' }} className="block text-xs font-bold uppercase tracking-widest mb-1.5">
            Pemain A
          </label>
          <div className="relative">
            <select
              value={playerAId}
              onChange={(e) => setPlayerAId(e.target.value)}
              style={{
                backgroundColor: '#120402',
                borderColor: 'rgba(255, 122, 69, 0.45)',
                color: '#FFFFFF',
              }}
              className="w-full appearance-none cursor-pointer rounded-2xl border-2 py-3 px-4 text-sm font-bold tracking-wide outline-none transition hover:border-[#FF7A45]"
            >
              {players.map((p) => (
                <option key={p.id} value={p.id} style={{ backgroundColor: '#1A0603', color: '#FFFFFF' }}>
                  {p.name}
                </option>
              ))}
            </select>
            <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-xs text-[#FF7A45]">
              ▾
            </span>
          </div>
        </div>

        {/* DROPDOWN PEMAIN B */}
        <div>
          <label style={{ color: '#FF7A45' }} className="block text-xs font-bold uppercase tracking-widest mb-1.5">
            Pemain B
          </label>
          <div className="relative">
            <select
              value={playerBId}
              onChange={(e) => setPlayerBId(e.target.value)}
              style={{
                backgroundColor: '#120402',
                borderColor: 'rgba(255, 122, 69, 0.45)',
                color: '#FFFFFF',
              }}
              className="w-full appearance-none cursor-pointer rounded-2xl border-2 py-3 px-4 text-sm font-bold tracking-wide outline-none transition hover:border-[#FF7A45]"
            >
              {players.map((p) => (
                <option key={p.id} value={p.id} style={{ backgroundColor: '#1A0603', color: '#FFFFFF' }}>
                  {p.name}
                </option>
              ))}
            </select>
            <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-xs text-[#FF7A45]">
              ▾
            </span>
          </div>
        </div>
      </div>

      {/* ======================================================== */}
      {/* 2. KARTU UTAMA RIVALITAS (THE ARENA SHOWDOWN) */}
      {/* ======================================================== */}
      <div className="relative overflow-hidden rounded-3xl border border-white/20 bg-gradient-to-b from-[#2D0D06] via-[#1E0904] to-[#0F0402] p-6 sm:p-8 shadow-2xl">
        {/* Pendar Ambient Glow di Belakang Kartu */}
        <div className="pointer-events-none absolute left-1/2 top-10 -translate-x-1/2 h-64 w-96 rounded-full bg-[#FF5500]/20 blur-[120px]" />

        {/* NAMA DAN SKOR HEAD TO HEAD */}
        <div className="relative grid grid-cols-[1fr_auto_1fr] items-center gap-4 text-center pb-6 border-b border-white/10">
          {/* SISI PEMAIN A */}
          <div className="space-y-2">
            <h3 style={{ color: '#FFFFFF' }} className="font-serif text-xl sm:text-3xl font-black uppercase tracking-wider truncate">
              {playerAName}
            </h3>
            <p style={{ color: '#FF7A45' }} className="font-serif text-5xl sm:text-7xl font-black leading-none drop-shadow-md">
              {stats.winsA}
            </p>
            <span style={{ color: 'rgba(253, 248, 245, 0.7)' }} className="inline-block text-[10px] sm:text-xs font-bold uppercase tracking-widest">
              MENANG
            </span>
          </div>

          {/* VS BADGE */}
          <div className="flex flex-col items-center justify-center px-2">
            <div className="flex h-12 w-12 items-center justify-center rounded-full border border-[#FF7A45]/40 bg-[#120402] text-[#FF7A45] shadow-lg">
              <Swords className="h-5 w-5" />
            </div>
            <span style={{ color: '#FF7A45' }} className="font-serif font-black text-xs tracking-widest mt-1">
              VS
            </span>
          </div>

          {/* SISI PEMAIN B */}
          <div className="space-y-2">
            <h3 style={{ color: '#FFFFFF' }} className="font-serif text-xl sm:text-3xl font-black uppercase tracking-wider truncate">
              {playerBName}
            </h3>
            <p style={{ color: '#FF7A45' }} className="font-serif text-5xl sm:text-7xl font-black leading-none drop-shadow-md">
              {stats.winsB}
            </p>
            <span style={{ color: 'rgba(253, 248, 245, 0.7)' }} className="inline-block text-[10px] sm:text-xs font-bold uppercase tracking-widest">
              MENANG
            </span>
          </div>
        </div>

        {/* 3 BOX DETAIL: SERI, SELISIH GAME, PERTEMUAN */}
        <div className="relative grid grid-cols-3 gap-2 sm:gap-4 my-6">
          {/* SERI */}
          <div className="flex flex-col items-center justify-center bg-[#140502]/80 border border-white/10 rounded-2xl py-3 px-2 shadow-inner text-center">
            <span style={{ color: '#FFFFFF' }} className="font-mono text-xl sm:text-3xl font-black">
              {stats.draws}
            </span>
            <span style={{ color: '#FF7A45' }} className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider mt-1">
              SERI
            </span>
          </div>

          {/* SELISIH GAME */}
          <div className="flex flex-col items-center justify-center bg-[#140502]/80 border border-white/10 rounded-2xl py-3 px-2 shadow-inner text-center">
            <span
              style={{
                color: stats.gameDiff > 0 ? '#4ADE80' : stats.gameDiff < 0 ? '#F87171' : '#FFFFFF',
              }}
              className="font-mono text-xl sm:text-3xl font-black"
            >
              {stats.gameDiff > 0 ? `+${stats.gameDiff}` : stats.gameDiff}
            </span>
            <span style={{ color: '#FF7A45' }} className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider mt-1">
              SELISIH GAME
            </span>
          </div>

          {/* TOTAL PERTEMUAN */}
          <div className="flex flex-col items-center justify-center bg-[#140502]/80 border border-white/10 rounded-2xl py-3 px-2 shadow-inner text-center">
            <span style={{ color: '#FFFFFF' }} className="font-mono text-xl sm:text-3xl font-black">
              {stats.totalMeetings}
            </span>
            <span style={{ color: '#FF7A45' }} className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider mt-1">
              PERTEMUAN
            </span>
          </div>
        </div>

        {/* BANNER PEMENANG PERTEMUAN TERAKHIR */}
        {stats.lastWinnerName && (
          <div className="relative flex items-center justify-center gap-2 rounded-2xl border border-[#FF7A45]/40 bg-[#120402]/90 py-3 px-4 text-center shadow-md">
            <Trophy className="h-4 w-4 text-[#D4AF37] shrink-0" />
            <span style={{ color: '#FFFFFF' }} className="text-xs sm:text-sm font-medium">
              Pemenang pertemuan terakhir:{' '}
              <strong style={{ color: '#FF7A45' }} className="uppercase font-bold">
                {stats.lastWinnerName}
              </strong>
            </span>
          </div>
        )}
      </div>

      {/* ======================================================== */}
      {/* 3. RIWAYAT PERTEMUAN LAGA (MATCH HISTORY LIST) */}
      {/* ======================================================== */}
      <div className="space-y-4">
        <div className="flex items-center gap-2 border-b border-white/10 pb-3">
          <Flame className="h-5 w-5 text-[#FF7A45]" />
          <h3 style={{ color: '#FFFFFF' }} className="font-serif text-lg font-bold uppercase tracking-wider">
            Riwayat Pertemuan ({matchesBetween.length})
          </h3>
        </div>

        {matchesBetween.length === 0 ? (
          <div className="py-12 text-center rounded-3xl border border-white/10 bg-[#120402]/60 text-xs text-white/50">
            Belum pernah ada pertandingan antara kedua pemain ini.
          </div>
        ) : (
          <div className="space-y-3">
            {matchesBetween.map((m) => {
              const aInTeamA = (m.teamA || []).includes(playerAId);
              const teamANames = m.teamA
                .map((id) => players.find((p) => p.id === id)?.name || id)
                .join(' & ');
              const teamBNames = m.teamB
                .map((id) => players.find((p) => p.id === id)?.name || id)
                .join(' & ');

              const isWonA = m.gamesA > m.gamesB;
              const isWonB = m.gamesB > m.gamesA;
              const isDraw = m.gamesA === m.gamesB;

              // Tentukan siapa pemenang laga ini untuk badge
              let winnerBadgeLabel = 'SERI';
              if (isWonA) {
                winnerBadgeLabel = `${teamANames.toUpperCase()} MENANG`;
              } else if (isWonB) {
                winnerBadgeLabel = `${teamBNames.toUpperCase()} MENANG`;
              }

              return (
                <div
                  key={m.id}
                  style={{ backgroundColor: '#140603', borderColor: 'rgba(255, 122, 69, 0.25)' }}
                  className="rounded-2xl border p-4 shadow-lg transition-all hover:border-[#FF7A45]/60"
                >
                  {/* BARIS INFO ATAS: TANGGAL, FORMAT & WINNER BADGE */}
                  <div className="flex items-center justify-between pb-3 border-b border-white/5 text-[11px]">
                    <div className="flex items-center gap-2">
                      <Calendar className="h-3.5 w-3.5 text-[#FF7A45]" />
                      <span style={{ color: '#FF7A45' }} className="font-mono font-bold">
                        {m.date}
                      </span>
                      <span className="rounded-full border border-white/20 bg-white/5 px-2 py-0.5 text-[9px] font-bold uppercase text-white/70">
                        {m.format}
                      </span>
                    </div>

                    <span
                      style={
                        isDraw
                          ? { color: '#FFFFFF', backgroundColor: 'rgba(255, 255, 255, 0.1)', borderColor: 'rgba(255, 255, 255, 0.2)' }
                          : { color: '#FF7A45', backgroundColor: 'rgba(255, 122, 69, 0.15)', borderColor: 'rgba(255, 122, 69, 0.4)' }
                      }
                      className="border px-2.5 py-0.5 rounded-full text-[9px] font-bold tracking-wider uppercase truncate max-w-[200px]"
                    >
                      {winnerBadgeLabel}
                    </span>
                  </div>

                  {/* BARIS PERTANDINGAN & SCOREBOARD DIGITAL */}
                  <div className="pt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
                    {/* TIM A */}
                    <div className="text-left min-w-0">
                      <p
                        style={{ color: isWonA ? '#FF7A45' : '#FFFFFF' }}
                        className={`truncate font-serif text-sm sm:text-base ${isWonA ? 'font-black' : 'font-medium'}`}
                      >
                        {teamANames}
                      </p>
                    </div>

                    {/* SCOREBOARD DIGITAL GELAP */}
                    <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-black/80 border border-white/15 font-mono font-black text-base shadow-inner shrink-0">
                      <span style={{ color: isWonA ? '#4ADE80' : '#FFFFFF' }}>{m.gamesA}</span>
                      <span className="text-white/40">-</span>
                      <span style={{ color: isWonB ? '#4ADE80' : '#FFFFFF' }}>{m.gamesB}</span>
                    </div>

                    {/* TIM B */}
                    <div className="text-right min-w-0">
                      <p
                        style={{ color: isWonB ? '#FF7A45' : '#FFFFFF' }}
                        className={`truncate font-serif text-sm sm:text-base ${isWonB ? 'font-black' : 'font-medium'}`}
                      >
                        {teamBNames}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
