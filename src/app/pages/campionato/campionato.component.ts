import { Component, ElementRef, OnInit, computed, effect, inject, signal, untracked, viewChild, viewChildren } from '@angular/core';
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

  private readonly roundsPillsRef = viewChild<ElementRef<HTMLElement>>('roundsPills');
  private readonly roundPillRefs = viewChildren<ElementRef<HTMLButtonElement>>('roundPill');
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
  public readonly copiedVerdict = signal<boolean>(false);
  private hasShownAutoCoronation = false;
  private copyFeedbackTimeout: ReturnType<typeof setTimeout> | null = null;

  public draftScores = signal<Record<string, { s1: number | null; s2: number | null }>>({});
  public readonly restingVacation = this.tournamentService.currentRoundBye;

  public readonly wideLayout = signal<boolean>(this.loadWideLayoutPreference());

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

  private loadWideLayoutPreference(): boolean {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem('campiondaggio_2027_wide_layout') === '1';
    } catch {
      return false;
    }
  }

  public readonly mobileView = signal<'matches' | 'standings' | 'both'>('matches');

  public setMobileView(view: 'matches' | 'standings' | 'both'): void {
    this.mobileView.set(view);
  }

  constructor() {
    effect(() => {
      const roundMatches = this.matches();
      const prevDraft = untracked(() => this.draftScores());
      const nextDraft: Record<string, { s1: number | null; s2: number | null }> = {};

      for (const m of roundMatches) {
        const existing = prevDraft[m.id];
        const savedS1 = typeof m.score1 === 'number' && !Number.isNaN(m.score1) ? m.score1 : null;
        const savedS2 = typeof m.score2 === 'number' && !Number.isNaN(m.score2) ? m.score2 : null;

        if (m.confirmed) {
          nextDraft[m.id] = { s1: savedS1, s2: savedS2 };
        } else {
          nextDraft[m.id] = {
            s1: existing?.s1 !== undefined ? existing.s1 : savedS1,
            s2: existing?.s2 !== undefined ? existing.s2 : savedS2
          };
        }
      }

      this.draftScores.set(nextDraft);
    }, { allowSignalWrites: true });

    effect(() => {
      const currentRound = this.state()?.currentRound ?? 1;
      const pills = this.roundPillRefs();
      const container = this.roundsPillsRef()?.nativeElement;

      if (!container || pills.length === 0) return;
      if (container.scrollWidth <= container.clientWidth + 1) return;

      const activePill = pills[currentRound - 1]?.nativeElement;
      if (!activePill) return;

      requestAnimationFrame(() => {
        const targetLeft =
          activePill.offsetLeft - (container.clientWidth - activePill.clientWidth) / 2;
        container.scrollTo({
          left: Math.max(0, targetLeft),
          behavior: 'smooth'
        });
      });
    });
  }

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
    const prevDraft = untracked(() => this.draftScores());
    const nextDraft: Record<string, { s1: number | null; s2: number | null }> = {};

    for (const m of roundMatches) {
      const existing = prevDraft[m.id];
      const savedS1 = typeof m.score1 === 'number' && !Number.isNaN(m.score1) ? m.score1 : null;
      const savedS2 = typeof m.score2 === 'number' && !Number.isNaN(m.score2) ? m.score2 : null;

      if (m.confirmed) {
        nextDraft[m.id] = { s1: savedS1, s2: savedS2 };
      } else {
        nextDraft[m.id] = {
          s1: existing?.s1 !== undefined ? existing.s1 : savedS1,
          s2: existing?.s2 !== undefined ? existing.s2 : savedS2
        };
      }
    }

    this.draftScores.set(nextDraft);
  }

  getTeamName(id: string): string {
    return this.vacationNameMap().get(id) ?? 'Vacanza';
  }

  getRoundCompletion(round: number): 'none' | 'partial' | 'complete' {
    const roundMatches = (this.state()?.matches ?? []).filter(m => m.round === round);
    if (roundMatches.length === 0) return 'none';
    const confirmedCount = roundMatches.filter(m => m.confirmed).length;
    if (confirmedCount === 0) return 'none';
    if (confirmedCount === roundMatches.length) return 'complete';
    return 'partial';
  }

  getDraftScore(matchId: string, side: 's1' | 's2'): number | null {
    return this.draftScores()[matchId]?.[side] ?? null;
  }

  setDraftScore(matchId: string, side: 's1' | 's2', value: number | string | null): void {
    const parsed =
      value === null || value === ''
        ? null
        : Number.isNaN(Number(value))
          ? null
          : Number(value);

    this.draftScores.update(prev => ({
      ...prev,
      [matchId]: {
        s1: side === 's1' ? parsed : (prev[matchId]?.s1 ?? null),
        s2: side === 's2' ? parsed : (prev[matchId]?.s2 ?? null)
      }
    }));
  }

  public getMatchVotesTotal(matchId: string): number {
    const s1 = Math.max(0, Math.floor(Number(this.getDraftScore(matchId, 's1')) || 0));
    const s2 = Math.max(0, Math.floor(Number(this.getDraftScore(matchId, 's2')) || 0));
    return s1 + s2;
  }

  public isMatchVotesExact(matchId: string): boolean {
    return this.getMatchVotesTotal(matchId) === this.maxVotesPerMatch();
  }

  public isMatchVotesExceeded(matchId: string): boolean {
    return this.getMatchVotesTotal(matchId) > this.maxVotesPerMatch();
  }

  public canConfirmMatch(match: MatchItem): boolean {
    if (this.isReadOnly()) return false;
    return this.isMatchVotesExact(match.id);
  }

  onConfirmMatch(match: MatchItem): void {
    if (this.isReadOnly()) return;
    const draft = this.draftScores()[match.id];
    if (!draft || draft.s1 === null || draft.s2 === null) return;
    if (!this.isMatchVotesExact(match.id)) return;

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
    this.copiedVerdict.set(false);
    if (this.copyFeedbackTimeout) {
      clearTimeout(this.copyFeedbackTimeout);
      this.copyFeedbackTimeout = null;
    }
    this.audioService.stopVictoryAndResumeBackground();
  }

  private triggerCopiedFeedback(): void {
    this.copiedVerdict.set(true);
    if (this.copyFeedbackTimeout) {
      clearTimeout(this.copyFeedbackTimeout);
    }
    this.copyFeedbackTimeout = setTimeout(() => {
      this.copiedVerdict.set(false);
      this.copyFeedbackTimeout = null;
    }, 2500);
  }

  private fallbackCopyText(text: string): boolean {
    if (typeof document === 'undefined') return false;
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    document.body.removeChild(textarea);
    return ok;
  }

  copyCoronationVerdict(): void {
    const champ = this.winner();
    if (!champ) return;

    const text =
      `🏆 Campiondaggio ${this.currentYear} — Tratta FRL → ${champ.teamName} ` +
      `(${champ.points} pt, ${champ.wins} V, ${champ.votesFor} voti a favore).`;

    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(text)
        .then(() => this.triggerCopiedFeedback())
        .catch(() => {
          if (this.fallbackCopyText(text)) {
            this.triggerCopiedFeedback();
          }
        });
      return;
    }

    if (this.fallbackCopyText(text)) {
      this.triggerCopiedFeedback();
    }
  }

  public toggleWideLayout(): void {
    const next = !this.wideLayout();
    this.wideLayout.set(next);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem('campiondaggio_2027_wide_layout', next ? '1' : '0');
      } catch {
        // Ignora errori di storage in modalità privata
      }
    }
  }
}