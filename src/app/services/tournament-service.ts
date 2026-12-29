import { Injectable, signal, computed, inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import {
  MatchItem,
  StandingRow,
  TournamentState,
  VacationOption
} from '../models/tournament.model';

@Injectable({
  providedIn: 'root'
})
export class TournamentService {
  private readonly STORAGE_KEY = 'campiondaggio_2027_state';
  private readonly platformId = inject(PLATFORM_ID);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  private tournamentState = signal<TournamentState | null>(this.loadFromStorage());

  public readonly state = this.tournamentState.asReadonly();
  public readonly hasActiveTournament = computed(() => {
    const current = this.tournamentState();
    return Boolean(
      current &&
      (current.status === 'in_progress' || current.status === 'completed') &&
      current.matches.length > 0
    );
  });

  public readonly totalRounds = computed(() => {
    const s = this.tournamentState();
    if (!s || s.vacations.length < 2) return 0;
    const n = s.vacations.length;
    return n % 2 === 0 ? n - 1 : n;
  });

  public readonly currentRoundMatches = computed(() => {
    const s = this.tournamentState();
    if (!s) return [];
    return s.matches.filter(m => m.round === s.currentRound);
  });

  public readonly currentRoundBye = computed<VacationOption | null>(() => {
    const s = this.tournamentState();
    if (!s || s.vacations.length < 2 || s.vacations.length % 2 === 0) {
      return null;
    }

    const fromState = s.byesByRound?.[s.currentRound];
    if (fromState) {
      return s.vacations.find(v => v.id === fromState.id) ?? fromState;
    }

    const activeIds = new Set<string>();
    for (const m of s.matches) {
      if (m.round === s.currentRound) {
        activeIds.add(m.team1Id);
        activeIds.add(m.team2Id);
      }
    }

    const resting = s.vacations.filter(v => !activeIds.has(v.id));
    return resting.length === 1 ? resting[0] : null;
  });

  public readonly isAllMatchesConfirmed = computed(() => {
    const s = this.tournamentState();
    if (!s || s.matches.length === 0) return false;
    return s.matches.every(m => m.confirmed);
  });

  public readonly standingsForCurrentRound = computed<StandingRow[]>(() => {
    const s = this.tournamentState();
    if (!s || s.vacations.length === 0) return [];

    const upToRound = s.currentRound;
    const totalRounds = this.totalRounds();

    type TeamStats = {
      teamId: string;
      teamName: string;
      points: number;
      played: number;
      wins: number;
      draws: number;
      losses: number;
      votesFor: number;
      votesAgainst: number;
      remainingMatches: number;
    };

    const statsMap = new Map<string, TeamStats>();

    for (const v of s.vacations) {
      statsMap.set(v.id, {
        teamId: v.id,
        teamName: v.name,
        points: 0,
        played: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        votesFor: 0,
        votesAgainst: 0,
        remainingMatches: 0
      });
    }

    const confirmedMatches = s.matches.filter(
      m => m.round <= upToRound && m.confirmed && m.score1 !== null && m.score2 !== null
    );

    // Statistiche generali fino a upToRound
    for (const m of confirmedMatches) {
      const t1 = statsMap.get(m.team1Id);
      const t2 = statsMap.get(m.team2Id);
      if (!t1 || !t2) continue;

      const score1 = m.score1!;
      const score2 = m.score2!;

      t1.played += 1;
      t2.played += 1;
      t1.votesFor += score1;
      t1.votesAgainst += score2;
      t2.votesFor += score2;
      t2.votesAgainst += score1;

      if (score1 > score2) {
        t1.points += 3;
        t1.wins += 1;
        t2.losses += 1;
      } else if (score2 > score1) {
        t2.points += 3;
        t2.wins += 1;
        t1.losses += 1;
      } else {
        t1.points += 1;
        t2.points += 1;
        t1.draws += 1;
        t2.draws += 1;
      }
    }

    // Gare residue dopo la giornata corrente
    for (const m of s.matches) {
      if (m.round > upToRound || !m.confirmed) {
        const t1 = statsMap.get(m.team1Id);
        const t2 = statsMap.get(m.team2Id);
        if (t1) t1.remainingMatches += 1;
        if (t2) t2.remainingMatches += 1;
      }
    }

    // Raggruppa per punti totali (dal più alto al più basso)
    const pointsGroups = new Map<number, TeamStats[]>();
    for (const row of statsMap.values()) {
      const group = pointsGroups.get(row.points) ?? [];
      group.push(row);
      pointsGroups.set(row.points, group);
    }

    const sortedPoints = Array.from(pointsGroups.keys()).sort((a, b) => b - a);

    // Ordina ogni gruppo con classifica avulsa calcolata sulle sole gare interne al gruppo
    const sortGroupByMiniTable = (group: TeamStats[]): TeamStats[] => {
      if (group.length <= 1) return [...group];

      const groupIds = new Set(group.map(item => item.teamId));
      const miniStats = new Map<
        string,
        { points: number; votesFor: number; votesAgainst: number }
      >();

      for (const item of group) {
        miniStats.set(item.teamId, { points: 0, votesFor: 0, votesAgainst: 0 });
      }

      for (const m of confirmedMatches) {
        if (!groupIds.has(m.team1Id) || !groupIds.has(m.team2Id)) continue;

        const score1 = m.score1!;
        const score2 = m.score2!;
        const s1 = miniStats.get(m.team1Id)!;
        const s2 = miniStats.get(m.team2Id)!;

        s1.votesFor += score1;
        s1.votesAgainst += score2;
        s2.votesFor += score2;
        s2.votesAgainst += score1;

        if (score1 > score2) {
          s1.points += 3;
        } else if (score2 > score1) {
          s2.points += 3;
        } else {
          s1.points += 1;
          s2.points += 1;
        }
      }

      return [...group].sort((a, b) => {
        const ma = miniStats.get(a.teamId)!;
        const mb = miniStats.get(b.teamId)!;

        // 1. Punti nella classifica avulsa
        if (mb.points !== ma.points) return mb.points - ma.points;

        // 2. Differenza voti nella classifica avulsa
        const miniDiffA = ma.votesFor - ma.votesAgainst;
        const miniDiffB = mb.votesFor - mb.votesAgainst;
        if (miniDiffB !== miniDiffA) return miniDiffB - miniDiffA;

        // 3. Voti a favore nella classifica avulsa
        if (mb.votesFor !== ma.votesFor) return mb.votesFor - ma.votesFor;

        // 4. Differenza voti generale
        const diffA = a.votesFor - a.votesAgainst;
        const diffB = b.votesFor - b.votesAgainst;
        if (diffB !== diffA) return diffB - diffA;

        // 5. Voti a favore generali e ordine alfabetico
        if (b.votesFor !== a.votesFor) return b.votesFor - a.votesFor;
        return a.teamName.localeCompare(b.teamName);
      });
    };

    const sorted: TeamStats[] = [];
    for (const pts of sortedPoints) {
      const group = pointsGroups.get(pts) ?? [];
      sorted.push(...sortGroupByMiniTable(group));
    }

    const leaderPoints = sorted.length > 0 ? sorted[0].points : 0;
    const hasAnyConfirmedMatch = sorted.some(row => row.played > 0);
    const isFinalRoundDone = upToRound === totalRounds && s.matches.every(m => m.confirmed);

    return sorted.map((row, index) => {
      const maxPossiblePoints = row.points + row.remainingMatches * 3;
      const mathematicallyEliminated =
        index > 0 && (maxPossiblePoints < leaderPoints || isFinalRoundDone);

      return {
        position: index + 1,
        teamId: row.teamId,
        teamName: row.teamName,
        points: row.points,
        played: row.played,
        wins: row.wins,
        draws: row.draws,
        losses: row.losses,
        votesFor: row.votesFor,
        votesAgainst: row.votesAgainst,
        isLeader: index === 0 && hasAnyConfirmedMatch,
        isEliminated: mathematicallyEliminated
      };
    });
  });

  public readonly winner = computed<StandingRow | null>(() => {
    const rows = this.standingsForCurrentRound();
    if (rows.length === 0) return null;
    const hasAnyPlayed = rows.some(r => r.played > 0);
    return hasAnyPlayed ? rows[0] : null;
  });

  private loadFromStorage(): TournamentState | null {
    if (!this.isBrowser) return null;
    try {
      const saved = localStorage.getItem(this.STORAGE_KEY);
      if (!saved) return null;
      const parsed = JSON.parse(saved) as Partial<TournamentState>;
      const vacations = Array.isArray(parsed.vacations) ? parsed.vacations : [];
      const matches = Array.isArray(parsed.matches) ? parsed.matches : [];
      const byesByRound =
        parsed.byesByRound ?? this.deriveByesFromMatches(vacations, matches);

      return {
        startedAt: parsed.startedAt ?? new Date().toISOString(),
        status: parsed.status ?? 'setup',
        participantsCount: parsed.participantsCount ?? 2,
        participantsConfirmed: Boolean(parsed.participantsConfirmed),
        vacations,
        matches,
        currentRound: parsed.currentRound ?? 1,
        byesByRound
      };
    } catch {
      return null;
    }
  }

  private deriveByesFromMatches(
    vacations: VacationOption[],
    matches: MatchItem[]
  ): Record<number, VacationOption> {
    const byes: Record<number, VacationOption> = {};
    if (vacations.length < 2 || vacations.length % 2 === 0 || matches.length === 0) {
      return byes;
    }

    const rounds = Array.from(new Set(matches.map(m => m.round))).sort((a, b) => a - b);
    for (const round of rounds) {
      const activeIds = new Set<string>();
      for (const m of matches) {
        if (m.round === round) {
          activeIds.add(m.team1Id);
          activeIds.add(m.team2Id);
        }
      }
      const resting = vacations.filter(v => !activeIds.has(v.id));
      if (resting.length === 1) {
        byes[round] = resting[0];
      }
    }
    return byes;
  }

  private persist(next: TournamentState): void {
    this.tournamentState.set(next);
    if (this.isBrowser) {
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(next));
    }
  }

  public initDraftSetup(): TournamentState {
    const current = this.tournamentState();
    if (current) return current;

    const draft: TournamentState = {
      startedAt: new Date().toISOString(),
      status: 'setup',
      participantsCount: 2,
      participantsConfirmed: false,
      vacations: [],
      matches: [],
      currentRound: 1,
      byesByRound: {}
    };
    this.persist(draft);
    return draft;
  }

  public setParticipantsCount(count: number, confirm = false): void {
    const safeCount = Math.max(1, Math.floor(count || 1));
    const current = this.tournamentState() ?? this.initDraftSetup();
    this.persist({
      ...current,
      participantsCount: safeCount,
      participantsConfirmed: confirm ? true : current.participantsConfirmed
    });
  }

  public addVacation(name: string): void {
    const trimmed = name.trim();
    if (!trimmed) return;
    const current = this.tournamentState() ?? this.initDraftSetup();
    const id =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    this.persist({
      ...current,
      vacations: [...current.vacations, { id, name: trimmed }]
    });
  }

  public updateVacation(id: string, newName: string): void {
    const trimmed = newName.trim();
    if (!trimmed) return;
    const current = this.tournamentState();
    if (!current) return;

    const updatedVacations = current.vacations.map(v =>
      v.id === id ? { ...v, name: trimmed } : v
    );
    const updatedByes = current.byesByRound
      ? Object.fromEntries(
          Object.entries(current.byesByRound).map(([round, bye]) => [
            Number(round),
            bye.id === id ? { ...bye, name: trimmed } : bye
          ])
        )
      : undefined;

    this.persist({
      ...current,
      vacations: updatedVacations,
      byesByRound: updatedByes
    });
  }

  public removeVacation(id: string): void {
    const current = this.tournamentState();
    if (!current) return;

    this.persist({
      ...current,
      vacations: current.vacations.filter(v => v.id !== id)
    });
  }

  public confirmSetupAndStart(): boolean {
    const current = this.tournamentState();
    if (!current || !current.participantsConfirmed || current.vacations.length < 2) {
      return false;
    }

    const { matches, byesByRound } = this.generateSingleRoundRobinSchedule(current.vacations);
    this.persist({
      ...current,
      status: 'in_progress',
      matches,
      byesByRound,
      currentRound: 1
    });
    return true;
  }

  public setCurrentRound(round: number): void {
    const current = this.tournamentState();
    const maxR = this.totalRounds();
    if (!current || maxR === 0) return;

    const clamped = Math.min(Math.max(1, round), maxR);
    this.persist({
      ...current,
      currentRound: clamped
    });
  }

  public confirmMatchScore(matchId: string, score1: number, score2: number): boolean {
    const current = this.tournamentState();
    if (!current) return false;

    const s1 = Math.max(0, Math.floor(Number(score1) || 0));
    const s2 = Math.max(0, Math.floor(Number(score2) || 0));
    const expectedVotes = Math.max(1, current.participantsCount);

    if (s1 + s2 !== expectedVotes) {
      return false;
    }

    const updatedMatches = current.matches.map(m =>
      m.id === matchId
        ? { ...m, score1: s1, score2: s2, confirmed: true }
        : m
    );

    const allDone =
      updatedMatches.length > 0 &&
      updatedMatches.every(
        m => m.confirmed && m.score1 !== null && m.score2 !== null && m.score1 + m.score2 === expectedVotes
      );

    this.persist({
      ...current,
      matches: updatedMatches,
      status: allDone ? 'completed' : 'in_progress'
    });
    return true;
  }

  public resetTournamentDraft(): TournamentState {
    const freshDraft: TournamentState = {
      startedAt: new Date().toISOString(),
      status: 'setup',
      participantsCount: 2,
      participantsConfirmed: false,
      vacations: [],
      matches: [],
      currentRound: 1,
      byesByRound: {}
    };
    this.persist(freshDraft);
    return freshDraft;
  }

  // Algoritmo round-robin di sola andata (circle method) con tracciamento riposo
  private generateSingleRoundRobinSchedule(vacations: VacationOption[]): {
    matches: MatchItem[];
    byesByRound: Record<number, VacationOption>;
  } {
    const list: (VacationOption | null)[] = [...vacations];
    if (list.length % 2 !== 0) {
      list.push(null); // Riposo se il numero di vacanze è dispari
    }

    const numTeams = list.length;
    const roundsCount = numTeams - 1;
    const matchesPerRound = numTeams / 2;
    const matches: MatchItem[] = [];
    const byesByRound: Record<number, VacationOption> = {};

    const rotating = [...list];

    for (let r = 0; r < roundsCount; r++) {
      const roundNumber = r + 1;

      for (let i = 0; i < matchesPerRound; i++) {
        const home = rotating[i];
        const away = rotating[numTeams - 1 - i];

        if (home && away) {
          matches.push({
            id: `r${roundNumber}-m${i + 1}-${home.id}-${away.id}`,
            round: roundNumber,
            team1Id: home.id,
            team2Id: away.id,
            score1: null,
            score2: null,
            confirmed: false
          });
        } else if (home && !away) {
          byesByRound[roundNumber] = home;
        } else if (away && !home) {
          byesByRound[roundNumber] = away;
        }
      }

      // Ruota tutti gli elementi tranne il primo (indice 0 fisso)
      const fixed = rotating[0];
      const rest = rotating.slice(1);
      const last = rest.pop()!;
      rest.unshift(last);
      rotating.splice(0, rotating.length, fixed, ...rest);
    }

    return { matches, byesByRound };
  }
}