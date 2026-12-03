import { useState, useEffect, useMemo } from 'react';
import {
  Shuffle,
  CheckSquare,
  Square,
  Play,
  RotateCcw,
  Plus,
  X,
  Check,
  Trophy,
  AlertCircle,
} from 'lucide-react';
import type { MatchInput, Player } from '@/types';

interface GeneratorMatch {
  id: string;
  order: number;
  playerAId: string;
  playerBId: string;
  status: 'waiting' | 'completed' | 'cancelled';
  gamesA?: number;
  gamesB?: number;
  isExtended?: boolean;
}

interface GeneratorSession {
  selectedPlayerIds: string[];
  isGenerated: boolean;
  matches: GeneratorMatch[];
}

interface MatchGeneratorViewProps {
  players: Player[];
  isMaster: boolean;
  todayIso: string;
  onSaveMatch: (input: MatchInput) => Promise<void>;
}

const STORAGE_KEY = 'patc_match_generator_v1';

export default function MatchGeneratorView({
  players,
  isMaster,
  todayIso,
  onSaveMatch,
}: MatchGeneratorViewProps) {
  // 1. Inisialisasi State dari LocalStorage
  const [session, setSession] = useState<GeneratorSession>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch {
      // Abaikan jika storage kosong
    }
    return {
      selectedPlayerIds: [],
      isGenerated: false,
      matches: [],
    };
  });

  // State form input skor partai biasa
  const [activeScoringMatchId, setActiveScoringMatchId] = useState<string | null>(null);
  const [gamesAInput, setGamesAInput] = useState('');
  const [gamesBInput, setGamesBInput] = useState('');
  const [savingScore, setSavingScore] = useState(false);

  // State modal Extended Match
  const [isExtendedOpen, setIsExtendedOpen] = useState(false);
  const [extPlayerA, setExtPlayerA] = useState('');
  const [extPlayerB, setExtPlayerB] = useState('');
  const [extGamesA, setExtGamesA] = useState('');
  const [extGamesB, setExtGamesB] = useState('');
  const [savingExtended, setSavingExtended] = useState(false);

  // Notifikasi
  const [feedbackNotice, setFeedbackNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Simpan setiap perubahan session ke LocalStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    } catch (err) {
      console.warn('Gagal menyimpan sesi ke localStorage:', err);
    }
  }, [session]);

  const playerMap = useMemo(() => {
    return new Map(players.map((p) => [p.id, p.name]));
  }, [players]);

  const togglePlayerSelect = (id: string) => {
    setSession((prev) => {
      const exists = prev.selectedPlayerIds.includes(id);
      return {
        ...prev,
        selectedPlayerIds: exists
          ? prev.selectedPlayerIds.filter((pId) => pId !== id)
          : [...prev.selectedPlayerIds, id],
      };
    });
  };

  const handleSelectAll = () => {
    setSession((prev) => ({
      ...prev,
      selectedPlayerIds: players.map((p) => p.id),
    }));
  };

  const handleResetSelect = () => {
    setSession((prev) => ({
      ...prev,
      selectedPlayerIds: [],
    }));
  };

  // 2. Algoritma Round-Robin Cerdas dengan Jeda Istirahat
  const handleGenerateSchedule = () => {
    const selectedIds = session.selectedPlayerIds;
    if (selectedIds.length < 3) {
      setErrorMessage('Pilih minimal 3 pemain untuk membuat jadwal tanding.');
      return;
    }

    setErrorMessage(null);
    setFeedbackNotice(null);

    const allPairs: [string, string][] = [];
    for (let i = 0; i < selectedIds.length; i++) {
      for (let j = i + 1; j < selectedIds.length; j++) {
        allPairs.push([selectedIds[i], selectedIds[j]]);
      }
    }

    const orderedMatches: GeneratorMatch[] = [];
    const remaining = [...allPairs];
    let lastPlayed: [string, string] | null = null;
    let matchCounter = 1;

    while (remaining.length > 0) {
      let chosenIdx = -1;

      if (!lastPlayed) {
        chosenIdx = 0;
      } else {
        chosenIdx = remaining.findIndex(
          ([pA, pB]) => !lastPlayed!.includes(pA) && !lastPlayed!.includes(pB)
        );

        if (chosenIdx === -1) {
          chosenIdx = 0;
        }
      }

      const [pA, pB] = remaining.splice(chosenIdx, 1)[0];
      lastPlayed = [pA, pB];

      orderedMatches.push({
        id: `match_${Date.now()}_${matchCounter}`,
        order: matchCounter,
        playerAId: pA,
        playerBId: pB,
        status: 'waiting',
      });

      matchCounter++;
    }

    setSession((prev) => ({
      ...prev,
      isGenerated: true,
      matches: orderedMatches,
    }));
  };

  // 3. Batalkan Generate Utama (Reset Jadwal, Pertahankan Checklist Pemain)
  const handleCancelGenerate = () => {
    if (
      !window.confirm(
        'Batalkan jadwal partai ini dan kembali ke pemilihan pemain?\n\n(Catatan: Pertandingan yang sudah telanjur tersimpan ke database tidak akan terhapus).'
      )
    ) {
      return;
    }

    setSession((prev) => ({
      ...prev,
      isGenerated: false,
      matches: [],
    }));
    setActiveScoringMatchId(null);
    setFeedbackNotice('Jadwal partai dibatalkan. Anda dapat menyesuaikan kembali daftar pemain.');
  };

  // 4. Batalkan Satu Partai Tertentu
  const handleCancelSingleMatch = (matchId: string) => {
    if (!window.confirm('Batalkan partai pertandingan ini?')) return;

    setSession((prev) => ({
      ...prev,
      matches: prev.matches.map((m) =>
        m.id === matchId ? { ...m, status: 'cancelled' } : m
      ),
    }));
  };

  // 5. Simpan Skor Partai
  const handleSaveMatchScore = async (match: GeneratorMatch) => {
    const gA = Number(gamesAInput);
    const gB = Number(gamesBInput);

    if (isNaN(gA) || isNaN(gB) || gA < 0 || gB < 0) {
      setErrorMessage('Skor game harus berupa angka valid (minimal 0).');
      return;
    }

    try {
      setSavingScore(true);
      setErrorMessage(null);

      await onSaveMatch({
        date: todayIso,
        format: 'singles',
        teamA: [match.playerAId],
        teamB: [match.playerBId],
        gamesA: gA,
        gamesB: gB,
      });

      setSession((prev) => ({
        ...prev,
        matches: prev.matches.map((m) =>
          m.id === match.id
            ? { ...m, status: 'completed', gamesA: gA, gamesB: gB }
            : m
        ),
      }));

      setActiveScoringMatchId(null);
      setGamesAInput('');
      setGamesBInput('');
      setFeedbackNotice(
        isMaster
          ? 'Skor partai berhasil disimpan & langsung masuk ke klasemen!'
          : 'Skor partai terkirim dan menunggu persetujuan Master Admin.'
      );
    } catch (err: any) {
      setErrorMessage(`Gagal menyimpan skor: ${err.message || 'Periksa koneksi database.'}`);
    } finally {
      setSavingScore(false);
    }
  };

  // 6. Simpan Extended Match Tambahan
  const handleSaveExtendedMatch = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!extPlayerA || !extPlayerB) {
      setErrorMessage('Pilih Pemain A dan Pemain B terlebih dahulu.');
      return;
    }

    if (extPlayerA === extPlayerB) {
      setErrorMessage('Pemain A dan Pemain B tidak boleh orang yang sama.');
      return;
    }

    const gA = Number(extGamesA);
    const gB = Number(extGamesB);

    if (isNaN(gA) || isNaN(gB) || gA < 0 || gB < 0) {
      setErrorMessage('Skor game harus berupa angka valid (minimal 0).');
      return;
    }

    try {
      setSavingExtended(true);
      setErrorMessage(null);

      await onSaveMatch({
        date: todayIso,
        format: 'singles',
        teamA: [extPlayerA],
        teamB: [extPlayerB],
        gamesA: gA,
        gamesB: gB,
      });

      const nextOrder = session.matches.length + 1;
      const newExtMatch: GeneratorMatch = {
        id: `ext_${Date.now()}_${nextOrder}`,
        order: nextOrder,
        playerAId: extPlayerA,
        playerBId: extPlayerB,
        status: 'completed',
        gamesA: gA,
        gamesB: gB,
        isExtended: true,
      };

      setSession((prev) => ({
        ...prev,
        matches: [...prev.matches, newExtMatch],
      }));

      setIsExtendedOpen(false);
      setExtPlayerA('');
      setExtPlayerB('');
      setExtGamesA('');
      setExtGamesB('');
      setFeedbackNotice(
        isMaster
          ? 'Extended Match berhasil dicatat dan langsung masuk ke klasemen!'
          : 'Extended Match terkirim dan menunggu persetujuan Master Admin.'
      );
    } catch (err: any) {
      setErrorMessage(`Gagal mencatat Extended Match: ${err.message || 'Periksa koneksi.'}`);
    } finally {
      setSavingExtended(false);
    }
  };

  // 7. FUNGSI SUBMIT SELESAIKAN SESI (DENGAN KONFIRMASI)
  const handleFinishSession = () => {
    const confirmed = window.confirm(
      'Konfirmasi Penyelesaian Sesi:\n\nSemua partai pertandingan telah selesai dicatat! Apakah Anda ingin menyelesaikan sesi ini dan kembali ke menu pemilihan pemain?'
    );
    if (!confirmed) return;

    setSession((prev) => ({
      ...prev,
      isGenerated: false,
      matches: [],
    }));
    setActiveScoringMatchId(null);
    setFeedbackNotice('Sesi pertandingan selesai! Seluruh hasil skor telah tersimpan di sistem.');
  };

  // Kalkulasi Progress & Status Selesai
  const completedCount = session.matches.filter((m) => m.status === 'completed').length;
  const cancelledCount = session.matches.filter((m) => m.status === 'cancelled').length;
  const totalMatchesCount = session.matches.length;
  const progressPercent = totalMatchesCount > 0 ? Math.round((completedCount / totalMatchesCount) * 100) : 0;

  // Cek apakah SEMUA match sudah selesai (completed atau cancelled)
  const isAllMatchesFinished =
    totalMatchesCount > 0 && completedCount + cancelledCount === totalMatchesCount;

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      {/* HEADER SECTION */}
      <div className="text-center space-y-2">
        <div className="inline-flex items-center gap-2 bg-black/60 backdrop-blur-md px-4 py-1.5 rounded-full border border-white/20 mb-1">
          <Shuffle className="w-3.5 h-3.5 text-[#FF7A45]" />
          <span style={{ color: '#FF7A45' }} className="text-[11px] font-mono tracking-widest uppercase font-bold">
            COURTSIDE MATCH GENERATOR
          </span>
        </div>
        <h1 style={{ color: '#FFFFFF' }} className="text-2xl sm:text-4xl font-black uppercase tracking-tight">
          SINGLES <span style={{ color: '#FF7A45' }}>ROTATION</span>
        </h1>
        <p style={{ color: 'rgba(253, 248, 245, 0.7)' }} className="text-xs sm:text-sm max-w-md mx-auto">
          Acak jadwal tanding 1 lapangan secara adil dan catat skor langsung ke database.
        </p>
      </div>

      {/* NOTIFIKASI FEEDBACK */}
      {feedbackNotice && (
        <div className="flex items-center gap-2 rounded-2xl border border-green-500/50 bg-green-500/15 px-4 py-3 text-xs font-semibold text-green-300">
          <Check className="h-4 w-4 shrink-0 text-green-400" />
          <span>{feedbackNotice}</span>
        </div>
      )}

      {errorMessage && (
        <div className="flex items-center gap-2 rounded-2xl border border-red-500/50 bg-red-500/15 px-4 py-3 text-xs font-semibold text-red-300">
          <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAHAP 1: CHECKLIST PEMILIHAN PEMAIN                      */}
      {/* ======================================================== */}
      {!session.isGenerated ? (
        <div className="rounded-3xl border border-white/15 bg-[#120402]/80 backdrop-blur-xl p-5 sm:p-7 shadow-2xl space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
            <div>
              <h2 style={{ color: '#FFFFFF' }} className="font-serif text-lg sm:text-xl font-bold tracking-wide">
                Pilih Pemain yang Hadir
              </h2>
              <p style={{ color: '#FF7A45' }} className="text-xs font-semibold mt-0.5">
                {session.selectedPlayerIds.length} Pemain Dipilih (Minimal 3 Pemain)
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSelectAll}
                style={{ color: '#FFFFFF', borderColor: 'rgba(255, 255, 255, 0.2)' }}
                className="border px-3 py-1.5 rounded-xl text-xs font-semibold hover:bg-white/10 transition"
              >
                Pilih Semua
              </button>
              <button
                type="button"
                onClick={handleResetSelect}
                style={{ color: 'rgba(253, 248, 245, 0.6)', borderColor: 'rgba(255, 255, 255, 0.15)' }}
                className="border px-3 py-1.5 rounded-xl text-xs font-semibold hover:bg-white/5 transition"
              >
                Reset
              </button>
            </div>
          </div>

          {/* GRID KARTU PEMAIN */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-[380px] overflow-y-auto pr-1">
            {players.map((p) => {
              const isSelected = session.selectedPlayerIds.includes(p.id);
              return (
                <div
                  key={p.id}
                  onClick={() => togglePlayerSelect(p.id)}
                  style={{
                    backgroundColor: isSelected ? 'rgba(255, 122, 69, 0.18)' : '#1A0804',
                    borderColor: isSelected ? '#FF7A45' : 'rgba(255, 255, 255, 0.1)',
                  }}
                  className="flex items-center gap-2.5 p-3 rounded-2xl border cursor-pointer select-none transition-all hover:border-[#FF7A45]/80 active:scale-95 shadow-md"
                >
                  <div className="text-[#FF7A45]">
                    {isSelected ? <CheckSquare className="h-5 w-5" /> : <Square className="h-5 w-5 opacity-40 text-white" />}
                  </div>
                  <span
                    style={{ color: isSelected ? '#FFFFFF' : 'rgba(253, 248, 245, 0.8)' }}
                    className="font-serif text-xs sm:text-sm font-bold truncate"
                  >
                    {p.name}
                  </span>
                </div>
              );
            })}
          </div>

          {/* TOMBOL GENERATE UTAMA */}
          <div className="pt-2">
            <button
              type="button"
              disabled={session.selectedPlayerIds.length < 3}
              onClick={handleGenerateSchedule}
              style={{
                background:
                  session.selectedPlayerIds.length >= 3
                    ? 'linear-gradient(to right, #B84013, #FF7A45)'
                    : 'rgba(255, 255, 255, 0.1)',
                color: session.selectedPlayerIds.length >= 3 ? '#FFFFFF' : 'rgba(255, 255, 255, 0.3)',
              }}
              className="w-full py-4 rounded-2xl font-bold uppercase tracking-wider text-xs sm:text-sm shadow-xl flex items-center justify-center gap-2 hover:brightness-110 active:scale-98 transition disabled:cursor-not-allowed"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>Generate Jadwal Match ({session.selectedPlayerIds.length} Pemain)</span>
            </button>
          </div>
        </div>
      ) : (
        /* ======================================================== */
        /* TAHAP 2: DAFTAR JADWAL MATCH HASIL GENERATE              */
        /* ======================================================== */
        <div className="space-y-5">
          {/* CONTROL BAR ATAS */}
          <div className="rounded-3xl border border-white/15 bg-[#120402]/90 backdrop-blur-xl p-4 sm:p-5 shadow-xl flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span style={{ color: '#FFFFFF' }} className="font-serif text-base sm:text-lg font-bold">
                  Sesi Rotasi Aktif
                </span>
                <span style={{ backgroundColor: '#FF7A45', color: '#0F0402' }} className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase">
                  Singles 1 Court
                </span>
              </div>
              <p style={{ color: '#FF7A45' }} className="text-xs font-semibold mt-0.5">
                {session.selectedPlayerIds.length} Peserta · {completedCount} dari {totalMatchesCount} Partai Selesai ({progressPercent}%)
              </p>
            </div>

            <button
              type="button"
              onClick={handleCancelGenerate}
              style={{ color: '#F87171', backgroundColor: 'rgba(248, 113, 113, 0.12)', borderColor: 'rgba(248, 113, 113, 0.35)' }}
              className="border px-4 py-2 rounded-2xl text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition hover:bg-red-500/25 active:scale-95"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Batalkan Generate</span>
            </button>
          </div>

          {/* LIST KARTU PARTAI MATCH */}
          <div className="space-y-3">
            {session.matches.map((m) => {
              const nameA = playerMap.get(m.playerAId) || 'Pemain A';
              const nameB = playerMap.get(m.playerBId) || 'Pemain B';
              const isScoringActive = activeScoringMatchId === m.id;
              const isCompleted = m.status === 'completed';
              const isCancelled = m.status === 'cancelled';
              const isWaiting = m.status === 'waiting';

              const isWonA = (m.gamesA ?? 0) > (m.gamesB ?? 0);
              const isWonB = (m.gamesB ?? 0) > (m.gamesA ?? 0);

              return (
                <div
                  key={m.id}
                  style={{
                    backgroundColor: isCancelled ? '#0F0402' : '#160603',
                    borderColor: isCompleted
                      ? 'rgba(74, 222, 128, 0.4)'
                      : isCancelled
                      ? 'rgba(255, 255, 255, 0.08)'
                      : 'rgba(255, 122, 69, 0.35)',
                    opacity: isCancelled ? 0.55 : 1,
                  }}
                  className="rounded-3xl border p-4 sm:p-5 shadow-lg transition-all"
                >
                  <div className="flex items-center justify-between pb-3 border-b border-white/10 mb-3">
                    <div className="flex items-center gap-2">
                      <span style={{ color: '#FF7A45' }} className="font-mono text-xs font-bold uppercase">
                        Partai #{m.order}
                      </span>
                      {m.isExtended && (
                        <span style={{ color: '#D4AF37', backgroundColor: 'rgba(212, 175, 55, 0.15)', borderColor: '#D4AF37' }} className="border px-2 py-0.5 rounded-full text-[9px] font-black uppercase">
                          Extended
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {isCompleted && (
                        <span style={{ color: '#4ADE80', backgroundColor: 'rgba(74, 222, 128, 0.15)', borderColor: 'rgba(74, 222, 128, 0.4)' }} className="border px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase flex items-center gap-1">
                          <Check className="h-3 w-3" /> Selesai
                        </span>
                      )}
                      {isCancelled && (
                        <span style={{ color: '#F87171', backgroundColor: 'rgba(248, 113, 113, 0.15)', borderColor: 'rgba(248, 113, 113, 0.4)' }} className="border px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase">
                          Dibatalkan
                        </span>
                      )}
                      {isWaiting && (
                        <>
                          <span style={{ color: '#FF7A45', backgroundColor: 'rgba(255, 122, 69, 0.15)', borderColor: 'rgba(255, 122, 69, 0.4)' }} className="border px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase">
                            Menunggu
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCancelSingleMatch(m.id)}
                            title="Batalkan partai ini"
                            style={{ color: '#F87171', borderColor: 'rgba(248, 113, 113, 0.25)' }}
                            className="p-1 rounded-lg border hover:bg-red-500/20 transition"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <div className="flex-1 text-left min-w-0">
                      <p
                        style={{
                          color: isCompleted ? (isWonA ? '#4ADE80' : '#FFFFFF') : '#FFFFFF',
                          textDecoration: isCancelled ? 'line-through' : 'none',
                        }}
                        className={`truncate font-serif text-sm sm:text-base ${isWonA ? 'font-black' : 'font-bold'}`}
                      >
                        {nameA}
                      </p>
                    </div>

                    <div className="shrink-0 flex items-center justify-center">
                      {isCompleted ? (
                        <div className="flex items-center gap-2 px-3 py-1.5 rounded-2xl bg-black/80 border border-white/20 font-mono text-base sm:text-lg font-black">
                          <span style={{ color: isWonA ? '#4ADE80' : '#FFFFFF' }}>{m.gamesA}</span>
                          <span className="text-white/40">-</span>
                          <span style={{ color: isWonB ? '#4ADE80' : '#FFFFFF' }}>{m.gamesB}</span>
                        </div>
                      ) : (
                        <span style={{ color: '#FF7A45' }} className="font-serif text-xs font-black px-2 tracking-widest">
                          VS
                        </span>
                      )}
                    </div>

                    <div className="flex-1 text-right min-w-0">
                      <p
                        style={{
                          color: isCompleted ? (isWonB ? '#4ADE80' : '#FFFFFF') : '#FFFFFF',
                          textDecoration: isCancelled ? 'line-through' : 'none',
                        }}
                        className={`truncate font-serif text-sm sm:text-base ${isWonB ? 'font-black' : 'font-bold'}`}
                      >
                        {nameB}
                      </p>
                    </div>
                  </div>

                  {/* FORM INPUT SKOR GAME */}
                  {isWaiting && !isScoringActive && (
                    <div className="mt-4 pt-3 border-t border-white/10 flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveScoringMatchId(m.id);
                          setGamesAInput('');
                          setGamesBInput('');
                        }}
                        style={{ background: 'linear-gradient(to right, #B84013, #FF7A45)', color: '#FFFFFF' }}
                        className="px-5 py-2 rounded-xl text-xs font-bold uppercase tracking-wider shadow-lg hover:brightness-110 active:scale-95 transition"
                      >
                        Catat Skor
                      </button>
                    </div>
                  )}

                  {isWaiting && isScoringActive && (
                    <div className="mt-4 pt-3 border-t border-white/10 space-y-3">
                      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
                        <div>
                          <label style={{ color: '#FF7A45' }} className="block text-[10px] font-bold uppercase mb-1 truncate">
                            Game {nameA}
                          </label>
                          <input
                            type="number"
                            min={0}
                            placeholder="0"
                            value={gamesAInput}
                            onChange={(e) => setGamesAInput(e.target.value)}
                            style={{ backgroundColor: '#0F0402', color: '#FF7A45', borderColor: '#FF7A45' }}
                            className="w-full rounded-xl border-2 py-2 text-center font-serif text-xl font-black outline-none"
                          />
                        </div>

                        <span style={{ color: '#FF7A45' }} className="font-serif text-xl font-black pt-4">
                          -
                        </span>

                        <div>
                          <label style={{ color: '#FF7A45' }} className="block text-[10px] font-bold uppercase mb-1 truncate">
                            Game {nameB}
                          </label>
                          <input
                            type="number"
                            min={0}
                            placeholder="0"
                            value={gamesBInput}
                            onChange={(e) => setGamesBInput(e.target.value)}
                            style={{ backgroundColor: '#0F0402', color: '#FF7A45', borderColor: '#FF7A45' }}
                            className="w-full rounded-xl border-2 py-2 text-center font-serif text-xl font-black outline-none"
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setActiveScoringMatchId(null)}
                          style={{ color: '#FFFFFF', borderColor: 'rgba(255, 255, 255, 0.2)' }}
                          className="border px-4 py-2 rounded-xl text-xs font-semibold hover:bg-white/10"
                        >
                          Batal
                        </button>
                        <button
                          type="button"
                          disabled={savingScore}
                          onClick={() => handleSaveMatchScore(m)}
                          style={{ background: 'linear-gradient(to right, #B84013, #FF7A45)', color: '#FFFFFF' }}
                          className="px-5 py-2 rounded-xl text-xs font-bold uppercase shadow-lg hover:brightness-110 active:scale-95 transition disabled:opacity-50"
                        >
                          {savingScore ? 'Menyimpan...' : 'Simpan Skor'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* ======================================================== */}
          {/* KOTAK SUBMIT SELESAIKAN SESI (MUNCUL JIKA SEMUA SELESAI)  */}
          {/* ======================================================== */}
          {isAllMatchesFinished && (
            <div className="p-6 rounded-3xl border-2 border-[#4ADE80] bg-gradient-to-b from-[#14331e]/90 to-[#0F0402] text-center shadow-[0_0_40px_rgba(74,222,128,0.25)] space-y-3 animate-in fade-in">
              <div className="inline-flex p-3 rounded-full bg-[#4ADE80]/20 text-[#4ADE80] border border-[#4ADE80]/40 mb-1">
                <Trophy className="h-7 w-7" />
              </div>
              <h3 style={{ color: '#FFFFFF' }} className="font-serif text-lg sm:text-xl font-black uppercase tracking-wide">
                Semua Partai Pertandingan Telah Selesai! 🎉
              </h3>
              <p style={{ color: 'rgba(253, 248, 245, 0.75)' }} className="text-xs max-w-md mx-auto leading-relaxed">
                Seluruh hasil skor pertandingan telah tersimpan rapi ke database klub. Klik tombol di bawah untuk menyelesaikan sesi ini dan kembali ke pemilihan pemain.
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={handleFinishSession}
                  style={{ background: 'linear-gradient(to right, #15803d, #22c55e)', color: '#FFFFFF' }}
                  className="w-full sm:w-auto px-8 py-3.5 rounded-2xl font-black uppercase tracking-wider text-xs sm:text-sm shadow-xl hover:brightness-110 active:scale-95 transition"
                >
                  ✓ Selesaikan & Kembali ke Pilih Pemain
                </button>
              </div>
            </div>
          )}

          {/* TOMBOL "+ EXTENDED MATCH" */}
          <div className="pt-1 text-center">
            <button
              type="button"
              onClick={() => {
                setIsExtendedOpen(true);
                setExtPlayerA(session.selectedPlayerIds[0] || '');
                setExtPlayerB(session.selectedPlayerIds[1] || '');
                setExtGamesA('');
                setExtGamesB('');
              }}
              style={{
                backgroundColor: 'rgba(212, 175, 55, 0.15)',
                borderColor: '#D4AF37',
                color: '#D4AF37',
              }}
              className="inline-flex items-center gap-2 border-2 px-6 py-3 rounded-2xl text-xs font-black uppercase tracking-widest shadow-xl transition-all hover:bg-[#D4AF37] hover:text-[#0F0402] active:scale-95"
            >
              <Plus className="h-4 w-4" />
              <span>+ Extended Match (Partai Tambahan)</span>
            </button>
          </div>
        </div>
      )}

      {/* MODAL EXTENDED MATCH */}
      {isExtendedOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md"
          onClick={() => setIsExtendedOpen(false)}
        >
          <div
            className="relative w-full max-w-md rounded-3xl border border-[#D4AF37]/50 bg-[#160603] p-6 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-4">
              <div>
                <h3 style={{ color: '#FFFFFF' }} className="font-serif text-lg font-bold uppercase tracking-wide flex items-center gap-2">
                  <Trophy className="h-5 w-5 text-[#D4AF37]" />
                  <span>+ Extended Match</span>
                </h3>
                <p style={{ color: '#D4AF37' }} className="text-[11px] font-semibold">
                  Partai tambahan di luar siklus rotasi utama
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsExtendedOpen(false)}
                style={{ color: '#FFFFFF' }}
                className="p-1 rounded-full hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveExtendedMatch} className="space-y-4">
              <div>
                <label style={{ color: '#FF7A45' }} className="block text-[11px] font-bold uppercase tracking-wider mb-1.5">
                  Pemain A
                </label>
                <select
                  value={extPlayerA}
                  onChange={(e) => setExtPlayerA(e.target.value)}
                  style={{ backgroundColor: '#0F0402', color: '#FFFFFF', borderColor: 'rgba(255, 122, 69, 0.4)' }}
                  className="w-full rounded-xl border px-3 py-2.5 text-xs font-semibold outline-none"
                  required
                >
                  <option value="">-- Pilih Pemain A --</option>
                  <optgroup label="Peserta Hadir Hari Ini" style={{ backgroundColor: '#1A0804', color: '#FF7A45' }}>
                    {session.selectedPlayerIds.map((id) => (
                      <option key={`today_${id}`} value={id} style={{ color: '#FFFFFF' }}>
                        {playerMap.get(id) || id}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Member Lainnya" style={{ backgroundColor: '#1A0804', color: 'rgba(255,255,255,0.6)' }}>
                    {players
                      .filter((p) => !session.selectedPlayerIds.includes(p.id))
                      .map((p) => (
                        <option key={`other_${p.id}`} value={p.id} style={{ color: '#FFFFFF' }}>
                          {p.name}
                        </option>
                      ))}
                  </optgroup>
                </select>
              </div>

              <div>
                <label style={{ color: '#FF7A45' }} className="block text-[11px] font-bold uppercase tracking-wider mb-1.5">
                  Pemain B
                </label>
                <select
                  value={extPlayerB}
                  onChange={(e) => setExtPlayerB(e.target.value)}
                  style={{ backgroundColor: '#0F0402', color: '#FFFFFF', borderColor: 'rgba(255, 122, 69, 0.4)' }}
                  className="w-full rounded-xl border px-3 py-2.5 text-xs font-semibold outline-none"
                  required
                >
                  <option value="">-- Pilih Pemain B --</option>
                  <optgroup label="Peserta Hadir Hari Ini" style={{ backgroundColor: '#1A0804', color: '#FF7A45' }}>
                    {session.selectedPlayerIds.map((id) => (
                      <option key={`ext_today_${id}`} value={id} style={{ color: '#FFFFFF' }}>
                        {playerMap.get(id) || id}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Member Lainnya" style={{ backgroundColor: '#1A0804', color: 'rgba(255,255,255,0.6)' }}>
                    {players
                      .filter((p) => !session.selectedPlayerIds.includes(p.id))
                      .map((p) => (
                        <option key={`ext_other_${p.id}`} value={p.id} style={{ color: '#FFFFFF' }}>
                          {p.name}
                        </option>
                      ))}
                  </optgroup>
                </select>
              </div>

              <div>
                <label style={{ color: '#FF7A45' }} className="block text-[11px] font-bold uppercase tracking-wider mb-1.5">
                  Skor Game
                </label>
                <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
                  <input
                    type="number"
                    min={0}
                    placeholder="Game A"
                    value={extGamesA}
                    onChange={(e) => setExtGamesA(e.target.value)}
                    style={{ backgroundColor: '#0F0402', color: '#FF7A45', borderColor: '#FF7A45' }}
                    className="w-full rounded-xl border-2 py-2 text-center font-serif text-xl font-black outline-none"
                    required
                  />
                  <span style={{ color: '#FF7A45' }} className="font-serif text-xl font-black">
                    -
                  </span>
                  <input
                    type="number"
                    min={0}
                    placeholder="Game B"
                    value={extGamesB}
                    onChange={(e) => setExtGamesB(e.target.value)}
                    style={{ backgroundColor: '#0F0402', color: '#FF7A45', borderColor: '#FF7A45' }}
                    className="w-full rounded-xl border-2 py-2 text-center font-serif text-xl font-black outline-none"
                    required
                  />
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsExtendedOpen(false)}
                  style={{ color: '#FFFFFF', borderColor: 'rgba(255, 255, 255, 0.2)' }}
                  className="border px-4 py-2.5 rounded-xl text-xs font-bold uppercase hover:bg-white/10"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingExtended}
                  style={{ background: 'linear-gradient(to right, #B84013, #FF7A45)', color: '#FFFFFF' }}
                  className="px-6 py-2.5 rounded-xl text-xs font-bold uppercase shadow-lg hover:brightness-110 active:scale-95 transition disabled:opacity-50"
                >
                  {savingExtended ? 'Menyimpan...' : 'Simpan Extended Match'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
