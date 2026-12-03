import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { getErrorMessage } from '@/lib/errors';
import {
  fetchMatches,
  fetchPlayers,
  insertMatch,
  removeMatch,
  reviewMatch,
  updateMatch,
} from '@/lib/clubData';
import type { Match, MatchInput, Player } from '@/types';

const LOAD_ERROR = 'Data klub tidak bisa dimuat. Coba lagi.';

interface SaveOptions {
  matchId?: string;
  status: 'pending' | 'approved';
}

export function useClubData() {
  const [players, setPlayers] = useState<Player[]>([]);
  const [allMatches, setAllMatches] = useState<Match[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Klasemen hanya menghitung match yang statusnya approved
  const matches = useMemo(() => allMatches.filter((match) => match.status === 'approved'), [allMatches]);
  const reviewMatches = useMemo(() => allMatches.filter((match) => match.status !== 'approved'), [allMatches]);

  const load = useCallback(async () => {
    try {
      const [nextPlayers, nextMatches] = await Promise.all([fetchPlayers(), fetchMatches()]);
      setPlayers(nextPlayers);
      setAllMatches(nextMatches);
      setLoadError(null);
    } catch (error) {
      setLoadError(getErrorMessage(error, LOAD_ERROR));
    } finally {
      setLoaded(true);
    }
  }, []);

  // 1. Tarik data awal & pasang radar Realtime Supabase
  useEffect(() => {
    void load();

    // Radar Realtime: jika ada skor baru di club_matches, langsung refresh otomatis
    const channel = supabase
      .channel('realtime_club_matches_live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'club_matches' },
        () => {
          void load();
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [load]);

  const saveMatch = useCallback(
    async (input: MatchInput, options: SaveOptions) => {
      if (options.matchId) {
        await updateMatch(options.matchId, input);
      } else {
        await insertMatch(input, options.status);
      }
      await load();
    },
    [load],
  );

  const approveOrRejectMatch = useCallback(
    async (matchId: string, status: 'approved' | 'rejected') => {
      await reviewMatch(matchId, status);
      await load();
    },
    [load],
  );

  const deleteMatch = useCallback(
    async (matchId: string) => {
      await removeMatch(matchId);
      await load();
    },
    [load],
  );

  return {
    players,
    matches,
    reviewMatches,
    loaded,
    loadError,
    reload: load,
    saveMatch,
    approveOrRejectMatch,
    deleteMatch,
  };
}
