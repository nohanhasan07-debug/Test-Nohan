import React, { useState, useMemo, useRef, useEffect } from 'react';
import html2canvas from 'html2canvas';
import { X, Trophy, Award } from 'lucide-react';
import ClubLogo from '@/components/ClubLogo';
import { Player, Match } from '../types/playerCard';
import { PlayerCard } from './PlayerCard';
import { AdminPhotoUploadModal } from './AdminPhotoUploadModal';
import { fetchPlayers, fetchMatches } from '@/lib/clubData';
import { computeStats, sortStandings } from '@/lib/stats';

interface PlayerCardsViewProps {
  players: Player[];
  matches: Match[];
  currentUserEmail?: string;
  currentUserRole?: string;
  currentUserId?: string;
  currentUsername?: string;
}

export const PlayerCardsView: React.FC<PlayerCardsViewProps> = ({
  players = [],
  matches = [],
  currentUserEmail = '',
  currentUserRole = 'member',
  currentUserId = '',
  currentUsername = '',
}) => {
  const [selectedPlayerForEdit, setSelectedPlayerForEdit] = useState<Player | null>(null);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [playerList, setPlayerList] = useState<Player[]>(players);
  const [matchList, setMatchList] = useState<Match[]>(matches);
  const [isGeneratingBanner, setIsGeneratingBanner] = useState(false);

  const [focusedPlayer, setFocusedPlayer] = useState<{
    player: Player;
    totalMatches: number;
    wins: number;
    losses: number;
    winRate: number;
    isPOTM: boolean;
  } | null>(null);

  const storyExportRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFocusedPlayer(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    async function refreshData() {
      try {
        const [latestPlayers, latestMatches] = await Promise.all([
          fetchPlayers(),
          fetchMatches(),
        ]);
        if (latestPlayers && latestPlayers.length > 0) setPlayerList(latestPlayers as any);
        if (latestMatches) setMatchList(latestMatches as any);
      } catch (err) {
        console.warn('Sync error:', err);
      }
    }
    void refreshData();
  }, [players, matches]);

  const isMasterAdmin =
    currentUserRole === 'master' ||
    currentUserRole === 'admin' ||
    currentUserEmail.toLowerCase().includes('admin');

  const isCurrentPlayer = (p: Player) => {
    if (currentUserId && (p.id === currentUserId || (p as any).profileId === currentUserId)) return true;
    if (currentUsername && p.name.toLowerCase() === currentUsername.toLowerCase()) return true;
    return false;
  };

  // Periode Bulan dalam Bahasa Inggris
  const currentMonthNameEn = useMemo(() => {
    return new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(new Date()).toUpperCase();
  }, []);

  // 1. KLASEMEN RESMI UNTUK AMBIL RANK & PTS LEADERBOARD
  const overallStandings = useMemo(() => {
    const approvedMatches = matchList.filter((m: any) => (m.status ? m.status === 'approved' : true));
    return sortStandings(computeStats(playerList as any, approvedMatches as any));
  }, [playerList, matchList]);

  // 2. STATISTIK PERFORMA BULAN BERJALAN
  const monthlyStatsMap = useMemo(() => {
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();

    const currentMonthMatches = matchList.filter((m: any) => {
      const dateStr = m.date || m.match_date || m.created_at || '';
      if (!dateStr) return false;
      const d = new Date(dateStr);
      const isThisMonth = d.getFullYear() === currentYear && d.getMonth() === currentMonth;
      const isApproved = m.status ? m.status === 'approved' : true;
      return isThisMonth && isApproved;
    });

    const stats: Record<string, { total: number; wins: number; losses: number }> = {};

    playerList.forEach((p) => {
      stats[p.id] = { total: 0, wins: 0, losses: 0 };
    });

    currentMonthMatches.forEach((match: any) => {
      const teamA = match.teamA || match.team_a || [];
      const teamB = match.teamB || match.team_b || [];
      const gamesA = Number(match.gamesA ?? match.games_a ?? 0);
      const gamesB = Number(match.gamesB ?? match.games_b ?? 0);

      const isWonA = gamesA > gamesB;
      const isWonB = gamesB > gamesA;

      teamA.forEach((id: string) => {
        if (!stats[id]) stats[id] = { total: 0, wins: 0, losses: 0 };
        stats[id].total += 1;
        if (isWonA) stats[id].wins += 1;
        else if (isWonB) stats[id].losses += 1;
      });

      teamB.forEach((id: string) => {
        if (!stats[id]) stats[id] = { total: 0, wins: 0, losses: 0 };
        stats[id].total += 1;
        if (isWonB) stats[id].wins += 1;
        else if (isWonA) stats[id].losses += 1;
      });
    });

    return stats;
  }, [playerList, matchList]);

  // 3. RANKING POTM DENGAN BOBOT KEAKTIFAN & WINRATE
  const rankedMonthlyPlayers = useMemo(() => {
    const list = playerList.map((player) => {
      const s = monthlyStatsMap[player.id] || { total: 0, wins: 0, losses: 0 };
      const winRate = s.total > 0 ? (s.wins / s.total) * 100 : 0;
      const potmScore = (s.wins * 30) + (s.total * 10) + (winRate * 0.5);

      return {
        player,
        totalMatches: s.total,
        wins: s.wins,
        losses: s.losses,
        winRate,
        potmScore,
      };
    });

    return list.sort((a, b) => {
      if (b.potmScore !== a.potmScore) return b.potmScore - a.potmScore;
      if (b.wins !== a.wins) return b.wins - a.wins;
      if (b.totalMatches !== a.totalMatches) return b.totalMatches - a.totalMatches;
      return a.player.name.localeCompare(b.player.name);
    });
  }, [playerList, monthlyStatsMap]);

  const potmCandidate =
    rankedMonthlyPlayers.find((p) => p.totalMatches > 0) || rankedMonthlyPlayers[0] || null;

  // 4. STATISTIK DETAIL LEADERBOARD POTM
  const potmStatsDetail = useMemo(() => {
    if (!potmCandidate) return { rank: 1, pts: 0 };
    const idx = overallStandings.findIndex((s) => s.playerId === potmCandidate.player.id);
    const standing = idx !== -1 ? overallStandings[idx] : null;
    return {
      rank: idx !== -1 ? idx + 1 : 1,
      pts: standing ? standing.pts : 0,
    };
  }, [potmCandidate, overallStandings]);

  // 5. GENERATE BANNER STORY IG RESMI
  const handleGenerateStoryBanner = async () => {
    if (!storyExportRef.current || !potmCandidate) return;

    try {
      setIsGeneratingBanner(true);
      const canvas = await html2canvas(storyExportRef.current, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#0F0402',
        logging: false,
      });

      const image = canvas.toDataURL('image/png');
      const now = new Date();
      const monthYearStr = `${now.toLocaleString('default', { month: 'short' })}_${now.getFullYear()}`.toUpperCase();
      const cleanPlayerName = potmCandidate.player.name.replace(/\s+/g, '_').toUpperCase();
      const fileName = `POTM_${cleanPlayerName}_${monthYearStr}.png`;

      const link = document.createElement('a');
      link.href = image;
      link.download = fileName;
      link.click();
    } catch (error) {
      console.error('Failed to generate banner:', error);
      alert('Error generating banner. Please check image permissions.');
    } finally {
      setIsGeneratingBanner(false);
    }
  };

  const handlePhotoUpdateSuccess = (updatedPlayer: Player) => {
    setPlayerList((prev) =>
      prev.map((p) => (p.id === updatedPlayer.id ? updatedPlayer : p))
    );
  };

  const embers = useMemo(() => {
    return Array.from({ length: 24 }).map((_, i) => ({
      id: i,
      left: `${(i * 4.2 + (i % 3) * 2)}%`,
      delay: `${(i * 0.4) % 6}s`,
      duration: `${5 + ((i * 1.3) % 4)}s`,
      size: `${3 + (i % 4)}px`,
      drift: `${(i % 2 === 0 ? 1 : -1) * (20 + (i % 30))}px`,
    }));
  }, []);

  return (
    <div className="relative min-h-screen bg-gradient-to-b from-[#B84013] via-[#4A1504] to-[#0F0402] text-[#FDF8F5] px-4 py-8 md:py-12 overflow-hidden">
      {/* ANIMASI LIVE API */}
      <style>{`
        @keyframes riseEmber {
          0% { transform: translateY(105vh) translateX(0) scale(1); opacity: 0; }
          15% { opacity: 0.9; }
          85% { opacity: 0.6; }
          100% { transform: translateY(-10vh) translateX(var(--drift)) scale(0.2); opacity: 0; }
        }
        @keyframes flameFlicker {
          0%, 100% { opacity: 0.25; transform: scale(1); }
          50% { opacity: 0.45; transform: scale(1.08); }
        }
      `}</style>

      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        {embers.map((e) => (
          <span
            key={e.id}
            style={
              {
                left: e.left,
                width: e.size,
                height: e.size,
                animation: `riseEmber ${e.duration} linear infinite`,
                animationDelay: e.delay,
                '--drift': e.drift,
                backgroundColor: e.id % 2 === 0 ? '#FF5500' : '#FFAA00',
                boxShadow: '0 0 10px #FF5500, 0 0 20px #FF7A45',
              } as React.CSSProperties
            }
            className="absolute bottom-0 rounded-full"
          />
        ))}
      </div>

      <div className="pointer-events-none fixed inset-x-0 bottom-0 h-96 bg-gradient-to-t from-[#FF4500]/25 via-[#B84013]/15 to-transparent blur-3xl animate-[flameFlicker_4s_ease-in-out_infinite]" />
      <div className="absolute top-10 left-1/2 -translate-x-1/2 w-96 h-96 bg-[#FF5500]/20 rounded-full blur-[140px] pointer-events-none" />

      {/* KONTEN */}
      <div className={`max-w-6xl mx-auto space-y-12 relative z-10 transition-all duration-300 ${focusedPlayer ? 'filter blur-sm pointer-events-none' : ''}`}>
        
        {/* HEADER UTAMA */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-2 bg-black/60 backdrop-blur-md px-4 py-1.5 rounded-full border border-white/20 mb-2">
            <span className="w-2 h-2 rounded-full bg-[#FF7A45] animate-ping" />
            <span style={{ color: '#FF7A45' }} className="text-[11px] font-mono tracking-widest uppercase font-bold">
              PATC OFFICIAL ROSTER 🔥
            </span>
          </div>
          <h1 style={{ color: '#FFFFFF' }} className="text-4xl sm:text-5xl font-black tracking-tight uppercase">
            PLAYER <span style={{ color: '#FF7A45' }}>CARDS</span>
          </h1>
          <p style={{ color: 'rgba(253, 248, 245, 0.75)' }} className="text-xs sm:text-sm max-w-md mx-auto">
            Official monthly performance and membership cards for Panic at the Court. Click on any card for details.
          </p>
        </div>

        {/* ======================================================== */}
        {/* 1. SHOWCASE POSTER CARD PLAYER OF THE MONTH (SIAP SCREENSHOT) */}
        {/* ======================================================== */}
        {potmCandidate && (
          <div className="relative flex flex-col items-center">
            <div className="absolute -inset-4 bg-[#FF5500]/30 rounded-full blur-[110px] pointer-events-none animate-pulse" />

            {/* KARTU POSTER 9:16 SIAP SCREENSHOT (BERSIH DARI TOMBOL/IKON KAMERA) */}
            <div className="relative w-full max-w-[340px] sm:max-w-[380px] aspect-[9/16] rounded-3xl overflow-hidden border-2 border-[#FF7A45] shadow-[0_0_60px_rgba(255,100,0,0.4)] flex flex-col justify-between items-center p-6 sm:p-7 select-none text-[#FDF8F5] bg-[#0F0402]">
              {/* FOTO FULL SCREEN BACKGROUND (BLACK & WHITE HIGH-CONTRAST) */}
              {potmCandidate.player.photo_url ? (
                <img
                  src={potmCandidate.player.photo_url}
                  alt={potmCandidate.player.name}
                  crossOrigin="anonymous"
                  style={{ filter: 'grayscale(100%) contrast(125%) brightness(0.7)' }}
                  className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none"
                />
              ) : (
                <div className="absolute inset-0 w-full h-full bg-gradient-to-b from-[#2D0D06] via-[#1A0804] to-[#0F0402]" />
              )}

              {/* OVERLAY GRADIEN AGAR TEKS TAJAM TERBACA */}
              <div className="absolute inset-0 bg-gradient-to-b from-[#0F0402]/95 via-transparent to-[#0F0402]/98 pointer-events-none" />

              {/* BAGIAN ATAS: LOGO PATC, BRANDING & BULAN */}
              <div className="w-full flex flex-col items-center text-center space-y-2 z-10 pt-1">
                <div className="p-1.5 rounded-full border border-[#FF7A45] bg-[#120402]/90 shadow-xl mb-1">
                  <ClubLogo className="w-14 h-14 sm:w-16 sm:h-16" />
                </div>
                <p style={{ color: '#FF7A45' }} className="font-serif font-black text-xs sm:text-sm tracking-[0.3em] uppercase">
                  PANIC AT THE COURT
                </p>
                <h2 style={{ color: '#FFFFFF' }} className="text-2xl sm:text-3xl font-black uppercase tracking-tight drop-shadow-md leading-none">
                  PLAYER OF THE MONTH
                </h2>
                <div className="inline-flex items-center gap-1.5 px-3 py-0.5 bg-black/80 border border-[#FF7A45]/70 rounded-full shadow-lg">
                  <Award className="h-3.5 w-3.5 text-[#FF7A45]" />
                  <span style={{ color: '#FF7A45' }} className="text-[10px] sm:text-xs font-mono uppercase tracking-widest font-bold">
                    {currentMonthNameEn}
                  </span>
                </div>
              </div>

              {/* BAGIAN BAWAH: NAMA PEMAIN & 5 KOTAK STATISTIK LENGKAP */}
              <div className="w-full flex flex-col items-center space-y-3.5 z-10 pb-1">
                <div className="text-center space-y-1">
                  <div className="inline-flex items-center gap-1.5 bg-[#FF7A45]/20 border border-[#FF7A45]/60 px-3 py-0.5 rounded-full shadow backdrop-blur-md">
                    <Trophy className="h-3.5 w-3.5 text-[#D4AF37]" />
                    <span style={{ color: '#FFFFFF' }} className="text-[10px] font-mono uppercase tracking-wider font-bold">
                      OFFICIAL CLUB MVP
                    </span>
                  </div>
                  <h3 style={{ color: '#FFFFFF' }} className="font-serif text-3xl sm:text-4xl font-black uppercase tracking-wider leading-none drop-shadow-[0_4px_12px_rgba(0,0,0,0.9)]">
                    {potmCandidate.player.name}
                  </h3>
                </div>

                {/* GRID 5 STATISTIK LENGKAP (RANK, PTS, MATCH, WINS, RATE) */}
                <div className="w-full grid grid-cols-5 gap-1.5 bg-black/85 backdrop-blur-xl p-2 rounded-2xl border border-white/20 shadow-xl">
                  {/* 1. RANK */}
                  <div className="flex flex-col items-center justify-center p-1.5 rounded-xl bg-[#1A0804] border border-white/10">
                    <span className="text-[8px] font-mono font-bold text-[#D4AF37] uppercase">RANK</span>
                    <span style={{ color: '#FFFFFF' }} className="font-serif text-xs sm:text-sm font-black">
                      #{potmStatsDetail.rank}
                    </span>
                  </div>
                  {/* 2. PTS */}
                  <div className="flex flex-col items-center justify-center p-1.5 rounded-xl bg-[#1A0804] border border-white/10">
                    <span className="text-[8px] font-mono font-bold text-[#FF7A45] uppercase">PTS</span>
                    <span style={{ color: '#FF7A45' }} className="font-serif text-xs sm:text-sm font-black">
                      {potmStatsDetail.pts}
                    </span>
                  </div>
                  {/* 3. MATCH */}
                  <div className="flex flex-col items-center justify-center p-1.5 rounded-xl bg-[#1A0804] border border-white/10">
                    <span className="text-[8px] font-mono font-bold text-white/60 uppercase">MATCH</span>
                    <span style={{ color: '#FFFFFF' }} className="font-serif text-xs sm:text-sm font-black">
                      {potmCandidate.totalMatches}
                    </span>
                  </div>
                  {/* 4. WINS */}
                  <div className="flex flex-col items-center justify-center p-1.5 rounded-xl bg-[#1A0804] border border-white/10">
                    <span className="text-[8px] font-mono font-bold text-[#4ADE80] uppercase">WINS</span>
                    <span style={{ color: '#4ADE80' }} className="font-serif text-xs sm:text-sm font-black">
                      {potmCandidate.wins}
                    </span>
                  </div>
                  {/* 5. RATE */}
                  <div className="flex flex-col items-center justify-center p-1.5 rounded-xl bg-[#1A0804] border border-white/10">
                    <span className="text-[8px] font-mono font-bold text-[#FF7A45] uppercase">RATE</span>
                    <span style={{ color: '#FF7A45' }} className="font-serif text-xs sm:text-sm font-black">
                      {potmCandidate.winRate.toFixed(0)}%
                    </span>
                  </div>
                </div>

                {/* FOOTER INSTAGRAM */}
                <div className="text-center pt-0.5">
                  <span style={{ color: 'rgba(255, 255, 255, 0.45)' }} className="text-[9px] font-mono tracking-[0.25em] uppercase font-semibold">
                    @PATCTENNIS · OFFICIAL CLUB ROSTER
                  </span>
                </div>
              </div>
            </div>

            {/* TOMBOL GENERATE DIGESER KELUAR POSTER (AGAR TIDAK MERUSAK SCREENSHOT) */}
            {isMasterAdmin && (
              <button
                type="button"
                onClick={handleGenerateStoryBanner}
                disabled={isGeneratingBanner}
                style={{ background: 'linear-gradient(to right, #B84013, #FF7A45)', color: '#FFFFFF' }}
                className="mt-4 flex items-center gap-2 hover:brightness-110 active:scale-95 text-xs font-bold uppercase tracking-wider px-5 py-2.5 rounded-full shadow-xl transition-all"
              >
                <span>📸</span>
                <span>{isGeneratingBanner ? 'RENDERING HD IMAGE...' : 'DOWNLOAD STORY IMAGE (HD)'}</span>
              </button>
            )}
          </div>
        )}

        {/* ======================================================== */}
        {/* 2. DAFTAR SEMUA MEMBER KLUB */}
        {/* ======================================================== */}
        <div className="space-y-6">
          <div className="flex items-center justify-between border-b border-white/15 pb-4">
            <div>
              <h2 style={{ color: '#FFFFFF' }} className="text-2xl font-black uppercase tracking-wide">
                ALL PATC MEMBERS
              </h2>
              <p style={{ color: '#FF7A45' }} className="text-xs font-bold mt-0.5">
                Total {playerList.length} Registered Players
              </p>
            </div>
            {isMasterAdmin && (
              <span style={{ color: '#FF7A45', backgroundColor: 'rgba(255, 122, 69, 0.15)', borderColor: 'rgba(255, 122, 69, 0.4)' }} className="text-[10px] font-mono border px-3 py-1 rounded-full uppercase font-bold">
                ADMIN ACCESS ACTIVE
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
            {rankedMonthlyPlayers.map(({ player, totalMatches, wins, losses, winRate }) => {
              const isPOTM = potmCandidate?.player.id === player.id && totalMatches > 0;
              const isOwner = isCurrentPlayer(player);

              return (
                <PlayerCard
                  key={player.id}
                  player={player}
                  matchesCount={totalMatches}
                  winRate={winRate}
                  isPOTM={isPOTM}
                  isAdmin={isMasterAdmin}
                  isOwner={isOwner}
                  onClick={() =>
                    setFocusedPlayer({
                      player,
                      totalMatches,
                      wins,
                      losses,
                      winRate,
                      isPOTM,
                    })
                  }
                  onEditPhoto={() => {
                    setSelectedPlayerForEdit(player);
                    setIsUploadModalOpen(true);
                  }}
                />
              );
            })}
          </div>
        </div>
      </div>

      {/* MODAL ZOOM-IN FOCUS CARD (KETIKA MEMBER DIKLIK) */}
      {focusedPlayer && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center p-4 bg-black/85 backdrop-blur-xl animate-in fade-in duration-200"
          onClick={() => setFocusedPlayer(null)}
        >
          <div
            className="relative w-full max-w-[320px] sm:max-w-[360px] flex flex-col items-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="absolute -inset-8 bg-[#FF5500]/35 rounded-full blur-[90px] animate-pulse pointer-events-none" />

            <button
              type="button"
              onClick={() => setFocusedPlayer(null)}
              style={{
                color: '#FFFFFF',
                backgroundColor: 'rgba(255, 122, 69, 0.3)',
                borderColor: '#FF7A45',
              }}
              className="absolute -top-12 right-0 flex h-9 w-9 items-center justify-center rounded-full border text-xs font-bold transition-all hover:bg-[#FF7A45] hover:text-black shadow-lg"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="w-full transform scale-105 transition-all duration-300 shadow-[0_0_60px_rgba(255,100,0,0.5)] rounded-3xl overflow-hidden border-2 border-[#FF7A45]">
              <PlayerCard
                player={focusedPlayer.player}
                matchesCount={focusedPlayer.totalMatches}
                winRate={focusedPlayer.winRate}
                isPOTM={focusedPlayer.isPOTM}
                isAdmin={isMasterAdmin}
                isOwner={isCurrentPlayer(focusedPlayer.player)}
                onEditPhoto={() => {
                  setSelectedPlayerForEdit(focusedPlayer.player);
                  setIsUploadModalOpen(true);
                }}
              />
            </div>

            <div className="mt-5 flex items-center justify-center gap-4 bg-black/80 border border-white/20 px-6 py-2.5 rounded-2xl shadow-2xl backdrop-blur-md">
              <div className="text-center">
                <span className="block text-[10px] font-bold uppercase tracking-wider text-[#4ADE80]">WINS</span>
                <span style={{ color: '#FFFFFF' }} className="font-mono text-base font-extrabold">{focusedPlayer.wins}</span>
              </div>
              <span className="h-6 w-px bg-white/20" />
              <div className="text-center">
                <span className="block text-[10px] font-bold uppercase tracking-wider text-[#F87171]">LOSSES</span>
                <span style={{ color: '#FFFFFF' }} className="font-mono text-base font-extrabold">{focusedPlayer.losses}</span>
              </div>
              <span className="h-6 w-px bg-white/20" />
              <div className="text-center">
                <span className="block text-[10px] font-bold uppercase tracking-wider text-[#FF7A45]">WIN RATE</span>
                <span style={{ color: '#FF7A45' }} className="font-mono text-base font-extrabold">{focusedPlayer.winRate.toFixed(1)}%</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CONTAINER TERSEMBUNYI UNTUK DOWNLOAD HIGH-RES */}
      {potmCandidate && (
        <div style={{ position: 'absolute', left: '-9999px', top: '-9999px' }} className="pointer-events-none">
          <div
            ref={storyExportRef}
            className="w-[1080px] h-[1920px] bg-[#0F0402] flex flex-col justify-between items-center p-16 text-[#FDF8F5] relative overflow-hidden"
          >
            {potmCandidate.player.photo_url ? (
              <img
                src={potmCandidate.player.photo_url}
                alt={potmCandidate.player.name}
                crossOrigin="anonymous"
                style={{ filter: 'grayscale(100%) contrast(130%) brightness(0.68)' }}
                className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none"
              />
            ) : (
              <div className="absolute inset-0 w-full h-full bg-gradient-to-b from-[#2D0D06] via-[#1A0804] to-[#0F0402]" />
            )}

            <div className="absolute inset-0 bg-gradient-to-b from-[#0F0402]/95 via-transparent to-[#0F0402]/98 pointer-events-none" />

            {/* TOP HEADER */}
            <div className="w-full flex flex-col items-center text-center space-y-4 z-10 pt-8">
              <div className="p-2 rounded-full border-2 border-[#FF7A45] bg-[#120402]/90 shadow-2xl">
                <ClubLogo className="w-24 h-24" />
              </div>

              <div className="space-y-1">
                <p style={{ color: '#FF7A45' }} className="font-serif font-black text-2xl tracking-[0.35em] uppercase">
                  PANIC AT THE COURT
                </p>
                <h1 style={{ color: '#FFFFFF' }} className="text-6xl font-black uppercase tracking-tight drop-shadow-[0_4px_16px_rgba(0,0,0,0.9)]">
                  PLAYER OF THE MONTH
                </h1>
              </div>

              <div className="inline-flex items-center gap-2 px-7 py-2 bg-black/80 border-2 border-[#FF7A45] rounded-full shadow-xl">
                <Award className="h-5 w-5 text-[#FF7A45]" />
                <span style={{ color: '#FF7A45' }} className="text-xl font-mono uppercase tracking-[0.25em] font-extrabold">
                  {currentMonthNameEn}
                </span>
              </div>
            </div>

            {/* BOTTOM STATS */}
            <div className="w-full flex flex-col items-center space-y-8 z-10 pb-8">
              <div className="text-center space-y-2">
                <div className="inline-flex items-center gap-2 bg-[#FF7A45]/20 border border-[#FF7A45]/60 px-5 py-1.5 rounded-full shadow-lg">
                  <Trophy className="h-5 w-5 text-[#D4AF37]" />
                  <span style={{ color: '#FFFFFF' }} className="text-sm font-mono uppercase tracking-[0.2em] font-black">
                    OFFICIAL CLUB MVP
                  </span>
                </div>
                <h2 style={{ color: '#FFFFFF' }} className="font-serif text-8xl font-black uppercase tracking-wider leading-none drop-shadow-[0_8px_25px_rgba(0,0,0,0.95)]">
                  {potmCandidate.player.name}
                </h2>
              </div>

              <div className="w-full max-w-4xl grid grid-cols-5 gap-3.5 bg-black/85 backdrop-blur-2xl p-6 rounded-3xl border-2 border-white/20 shadow-2xl">
                <div className="flex flex-col items-center justify-center p-3 rounded-2xl bg-[#1A0804] border border-white/10">
                  <span className="text-xs font-mono font-bold text-[#D4AF37] uppercase">RANK</span>
                  <span style={{ color: '#FFFFFF' }} className="font-serif text-3xl font-black">#{potmStatsDetail.rank}</span>
                </div>
                <div className="flex flex-col items-center justify-center p-3 rounded-2xl bg-[#1A0804] border border-white/10">
                  <span className="text-xs font-mono font-bold text-[#FF7A45] uppercase">PTS</span>
                  <span style={{ color: '#FF7A45' }} className="font-serif text-3xl font-black">{potmStatsDetail.pts}</span>
                </div>
                <div className="flex flex-col items-center justify-center p-3 rounded-2xl bg-[#1A0804] border border-white/10">
                  <span className="text-xs font-mono font-bold text-white/60 uppercase">MATCH</span>
                  <span style={{ color: '#FFFFFF' }} className="font-serif text-3xl font-black">{potmCandidate.totalMatches}</span>
                </div>
                <div className="flex flex-col items-center justify-center p-3 rounded-2xl bg-[#1A0804] border border-white/10">
                  <span className="text-xs font-mono font-bold text-[#4ADE80] uppercase">WINS</span>
                  <span style={{ color: '#4ADE80' }} className="font-serif text-3xl font-black">{potmCandidate.wins}</span>
                </div>
                <div className="flex flex-col items-center justify-center p-3 rounded-2xl bg-[#1A0804] border border-white/10">
                  <span className="text-xs font-mono font-bold text-[#FF7A45] uppercase">RATE</span>
                  <span style={{ color: '#FF7A45' }} className="font-serif text-3xl font-black">{potmCandidate.winRate.toFixed(0)}%</span>
                </div>
              </div>

              <div className="pt-2 text-center">
                <span style={{ color: 'rgba(255, 255, 255, 0.65)' }} className="text-lg font-mono tracking-[0.4em] uppercase font-semibold">
                  @PATCTENNIS · OFFICIAL CLUB ROSTER
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {selectedPlayerForEdit && (
        <AdminPhotoUploadModal
          player={selectedPlayerForEdit}
          isOpen={isUploadModalOpen}
          onClose={() => {
            setIsUploadModalOpen(false);
            setSelectedPlayerForEdit(null);
          }}
          onSuccess={handlePhotoUpdateSuccess}
        />
      )}
    </div>
  );
};
