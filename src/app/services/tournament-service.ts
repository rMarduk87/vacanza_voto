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

    const statsMap = new Map<
      string,
      {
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
      }
    >();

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

    // Calcola statistiche delle gare confermate fino alla giornata corrente
    for (const m of s.matches) {
      if (m.round <= upToRound && m.confirmed && m.score1 !== null && m.score2 !== null) {
        const t1 = statsMap.get(m.team1Id);
        const t2 = statsMap.get(m.team2Id);
        if (!t1 || !t2) continue;

        t1.played += 1;
        t2.played += 1;
        t1.votesFor += m.score1;
        t1.votesAgainst += m.score2;
        t2.votesFor += m.score2;
        t2.votesAgainst += m.score1;

        if (m.score1 > m.score2) {
          t1.points += 3;
          t1.wins += 1;
          t2.losses += 1;
        } else if (m.score2 > m.score1) {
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
    }

    // Conta quante gare restano da giocare dopo la giornata corrente
    for (const m of s.matches) {
      if (m.round > upToRound || !m.confirmed) {
        const t1 = statsMap.get(m.team1Id);
        const t2 = statsMap.get(m.team2Id);
        if (t1) t1.remainingMatches += 1;
        if (t2) t2.remainingMatches += 1;
      }
    }

    const sorted = Array.from(statsMap.values()).sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      if (b.votesFor !== a.votesFor) return b.votesFor - a.votesFor;
      const diffA = a.votesFor - a.votesAgainst;
      const diffB = b.votesFor - b.votesAgainst;
      if (diffB !== diffA) return diffB - diffA;
      return a.teamName.localeCompare(b.teamName);
    });

    const leaderPoints = sorted.length > 0 ? sorted[0].points : 0;
    const hasAnyConfirmedMatch = sorted.some(row => row.played > 0);
    const isFinalRoundDone = upToRound === totalRounds && s.matches.every(m => m.confirmed);

    return sorted.map((row, index) => {
      const maxPossiblePoints = row.points + row.remainingMatches * 3;
      // Eliminata se anche vincendo tutte le gare residue non può raggiungere i punti attuali della capolista
      // (oppure a fine torneo se non è prima)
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
      return {
        startedAt: parsed.startedAt ?? new Date().toISOString(),
        status: parsed.status ?? 'setup',
        participantsCount: parsed.participantsCount ?? 2,
        participantsConfirmed: Boolean(parsed.participantsConfirmed),
        vacations: Array.isArray(parsed.vacations) ? parsed.vacations : [],
        matches: Array.isArray(parsed.matches) ? parsed.matches : [],
        currentRound: parsed.currentRound ?? 1
      };
    } catch {
      return null;
    }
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
      currentRound: 1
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

    this.persist({
      ...current,
      vacations: current.vacations.map(v => (v.id === id ? { ...v, name: trimmed } : v))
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

    const matches = this.generateSingleRoundRobinMatches(current.vacations);
    this.persist({
      ...current,
      status: 'in_progress',
      matches,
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
    const maxVotes = Math.max(1, current.participantsCount);

    if (s1 + s2 > maxVotes) {
      return false;
    }

    const updatedMatches = current.matches.map(m =>
      m.id === matchId
        ? { ...m, score1: s1, score2: s2, confirmed: true }
        : m
    );

    const allDone = updatedMatches.length > 0 && updatedMatches.every(m => m.confirmed);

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
      currentRound: 1
    };
    this.persist(freshDraft);
    return freshDraft;
  }

  // Algoritmo round-robin di sola andata (circle method)
  private generateSingleRoundRobinMatches(vacations: VacationOption[]): MatchItem[] {
    const list: (VacationOption | null)[] = [...vacations];
    if (list.length % 2 !== 0) {
      list.push(null); // Riposo se il numero di vacanze è dispari
    }

    const numTeams = list.length;
    const roundsCount = numTeams - 1;
    const matchesPerRound = numTeams / 2;
    const result: MatchItem[] = [];

    const rotating = [...list];

    for (let r = 0; r < roundsCount; r++) {
      const roundNumber = r + 1;

      for (let i = 0; i < matchesPerRound; i++) {
        const home = rotating[i];
        const away = rotating[numTeams - 1 - i];

        if (home && away) {
          result.push({
            id: `r${roundNumber}-m${i + 1}-${home.id}-${away.id}`,
            round: roundNumber,
            team1Id: home.id,
            team2Id: away.id,
            score1: null,
            score2: null,
            confirmed: false
          });
        }
      }

      // Ruota tutti gli elementi tranne il primo (indice 0 fisso)
      const fixed = rotating[0];
      const rest = rotating.slice(1);
      const last = rest.pop()!;
      rest.unshift(last);
      rotating.splice(0, rotating.length, fixed, ...rest);
    }

    return result;
  }
}