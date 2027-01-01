import { Component, OnDestroy, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { TournamentService } from '../../services/tournament-service';
import { AudioService } from '../../services/audio-service';
import { getCategoryIcon, VacationCategory } from '../../models/tournament.model';
import { CategoryArtwork, generateCategoryArtwork } from '../../models/vacantion.model';
import { SetupDialogComponent } from '../../components/dialogs/setup/setup-dialog.component';


@Component({
  selector: 'app-home',
  standalone: true,
  imports: [CommonModule, SetupDialogComponent],
  templateUrl: './home.component.html',
  styleUrls: ['./home.component.scss']
})
export class HomeComponent implements OnDestroy {
  private readonly tournamentService = inject(TournamentService);
  private readonly router = inject(Router);
  protected readonly getCategoryIcon = getCategoryIcon;

  public readonly state = this.tournamentService.state;
  public readonly winner = this.tournamentService.winner;
  public readonly currentYear = new Date().getFullYear() + 1;

  public readonly isSetupOpen = signal<boolean>(false);
  public readonly isResumePromptOpen = signal<boolean>(false);
  public readonly isPlaneTakingOff = signal<boolean>(false);

  private takeoffTimeout: ReturnType<typeof setTimeout> | null = null;

  public readonly isCompletedWithWinner = computed(() => {
    const s = this.state();
    return Boolean(s && s.status === 'completed' && this.winner());
  });

  public readonly canContinue = computed(() => {
    const s = this.state();
    return Boolean(s && s.vacations.length >= 2 && s.matches.length > 0);
  });

  public readonly destinationTag = computed(() => {
    const s = this.state();
    if (!s || s.vacations.length === 0) return '📍 Destinazione da definire';
    if (s.status === 'completed' && this.winner()) {
      return `✈️ Destinazione: ${this.winner()!.teamName}`;
    }
    return `🗺️ ${s.vacations.length} mete in gara`;
  });
  audioService: AudioService = inject(AudioService);

  public readonly winnerCategory = computed<VacationCategory | null>(() => {
    const s = this.tournamentService.state();
    const win = this.tournamentService.winner();
    if (!s || !win) return null;
    return s.vacations.find(v => v.id === win.teamId)?.category ?? null;
  });

  public readonly winnerCategoryArtwork = computed<CategoryArtwork | null>(() => {
    const category = this.winnerCategory();
    return category ? generateCategoryArtwork(category) : null;
  });

  onStart(): void {
    if (this.canContinue()) {
      this.isResumePromptOpen.set(true);
      return;
    }
    this.isSetupOpen.set(true);
  }

  onContinue(): void {
    if (!this.canContinue()) return;
    this.router.navigate(['/campionato']);
  }

  onCloseSetup(): void {
    this.isSetupOpen.set(false);
  }

  onChampionshipReady(): void {
    this.isSetupOpen.set(false);
    this.router.navigate(['/campionato']);
  }

  onCloseResumePrompt(): void {
    this.isResumePromptOpen.set(false);
  }

  onResetAndStartNew(): void {
    this.tournamentService.resetTournamentDraft();
    this.isResumePromptOpen.set(false);
    this.isSetupOpen.set(true);
  }

  onGoToExistingChampionship(): void {
    this.isResumePromptOpen.set(false);
    this.router.navigate(['/campionato']);
  }

  onBoardingPassTakeoff(): void {
  if (this.isPlaneTakingOff()) return;
  this.isPlaneTakingOff.set(true);
  this.audioService.playTakeoffSound();

  if (this.takeoffTimeout) {
    clearTimeout(this.takeoffTimeout);
  }

  this.takeoffTimeout = setTimeout(() => {
    this.isPlaneTakingOff.set(false);
    this.takeoffTimeout = null;
  }, 1800);
}

  ngOnDestroy(): void {
    if (this.takeoffTimeout) {
      clearTimeout(this.takeoffTimeout);
      this.takeoffTimeout = null;
    }
  }
}