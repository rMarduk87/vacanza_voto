import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TournamentService } from '../../services/tournament-service';
import { MatchItem } from '../../models/tournament.model';
import { AudioService } from '../../services/audio-service';

@Component({
  selector: 'app-campionato',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './campionato.component.html',
  styleUrls: ['./campionato.component.scss']
})
export class CampionatoComponent implements OnInit {
  private readonly tournamentService = inject(TournamentService);
  private readonly audioService = inject(AudioService);
  private readonly router = inject(Router);

  public readonly state = this.tournamentService.state;
  public readonly totalRounds = this.tournamentService.totalRounds;
  public readonly matches = this.tournamentService.currentRoundMatches;
  public readonly standings = this.tournamentService.standingsForCurrentRound;
  public readonly winner = this.tournamentService.winner;
  public readonly isAllMatchesConfirmed = this.tournamentService.isAllMatchesConfirmed;
  public readonly isReadOnly = computed(() => this.state()?.status === 'completed');
  public readonly maxVotesPerMatch = computed(() =>
    Math.max(1, this.state()?.participantsCount ?? 1)
  );

  public readonly currentYear = new Date().getFullYear();
  public readonly coronationOpen = signal<boolean>(false);
  private hasShownAutoCoronation = false;

  public draftScores = signal<Record<string, { s1: number | null; s2: number | null }>>({});

  public readonly roundsArray = computed(() => {
    const total = this.totalRounds();
    return Array.from({ length: total }, (_, i) => i + 1);
  });

  private readonly vacationNameMap = computed(() => {
    const map = new Map<string, string>();
    for (const v of this.state()?.vacations ?? []) {
      map.set(v.id, v.name);
    }
    return map;
  });

  ngOnInit(): void {
    const s = this.state();
    if (!s || s.vacations.length < 2 || s.matches.length === 0) {
      this.router.navigate(['/']);
      return;
    }

    this.syncDraftScoresForCurrentRound();

    if (this.isAllMatchesConfirmed() && this.winner()) {
      this.hasShownAutoCoronation = true;
    }
  }

  private syncDraftScoresForCurrentRound(): void {
    const roundMatches = this.matches();
    const nextDraft: Record<string, { s1: number | null; s2: number | null }> = {};
    for (const m of roundMatches) {
      nextDraft[m.id] = {
        s1: m.score1,
        s2: m.score2
      };
    }
    this.draftScores.set(nextDraft);
  }

  getTeamName(id: string): string {
    return this.vacationNameMap().get(id) ?? 'Vacanza';
  }

  getDraftScore(matchId: string, side: 's1' | 's2'): number | null {
    return this.draftScores()[matchId]?.[side] ?? null;
  }

  setDraftScore(matchId: string, side: 's1' | 's2', value: number | null): void {
    this.draftScores.update(prev => ({
      ...prev,
      [matchId]: {
        s1: side === 's1' ? value : (prev[matchId]?.s1 ?? null),
        s2: side === 's2' ? value : (prev[matchId]?.s2 ?? null)
      }
    }));
  }

  getMatchVotesTotal(matchId: string): number {
    const draft = this.draftScores()[matchId];
    const v1 = draft?.s1 && draft.s1 > 0 ? Math.floor(draft.s1) : 0;
    const v2 = draft?.s2 && draft.s2 > 0 ? Math.floor(draft.s2) : 0;
    return v1 + v2;
  }

  isMatchVotesExceeded(matchId: string): boolean {
    return this.getMatchVotesTotal(matchId) > this.maxVotesPerMatch();
  }

  canConfirmMatch(match: MatchItem): boolean {
    if (this.isReadOnly()) return false;
    const draft = this.draftScores()[match.id];
    if (!draft || draft.s1 === null || draft.s2 === null) return false;
    if (draft.s1 < 0 || draft.s2 < 0) return false;
    return !this.isMatchVotesExceeded(match.id);
  }

  onConfirmMatch(match: MatchItem): void {
    if (this.isReadOnly()) return;
    const draft = this.draftScores()[match.id];
    if (!draft || draft.s1 === null || draft.s2 === null) return;
    if (this.isMatchVotesExceeded(match.id)) return;

    const saved = this.tournamentService.confirmMatchScore(match.id, draft.s1, draft.s2);
    if (saved && this.isAllMatchesConfirmed() && !this.hasShownAutoCoronation && this.winner()) {
      this.hasShownAutoCoronation = true;
      this.openCoronation();
    }
  }

  goToRound(round: number): void {
    this.tournamentService.setCurrentRound(round);
    this.syncDraftScoresForCurrentRound();
  }

  openCoronation(): void {
    this.coronationOpen.set(true);
    this.audioService.playVictoryFanfare();
  }

  closeCoronation(): void {
    this.coronationOpen.set(false);
    this.audioService.stopVictoryAndResumeBackground();
  }
}