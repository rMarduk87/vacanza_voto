import { Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { TournamentService } from '../../services/tournament-service';
import { SetupDialogComponent } from '../../components/dialogs/setup-dialog.component';


@Component({
  selector: 'app-home',
  standalone: true,
  imports: [CommonModule, SetupDialogComponent],
  templateUrl: './home.component.html',
  styleUrls: ['./home.component.scss']
})
export class HomeComponent {
  private readonly tournamentService = inject(TournamentService);
  private readonly router = inject(Router);

  public readonly state = this.tournamentService.state;
  public readonly canContinue = this.tournamentService.hasActiveTournament;
  public readonly winner = this.tournamentService.winner;
  public readonly currentYear = new Date().getFullYear();
  public readonly isSetupOpen = signal<boolean>(false);
  public readonly isResumePromptOpen = signal<boolean>(false);

  public readonly isCompletedWithWinner = computed(() => {
    return this.state()?.status === 'completed' && Boolean(this.winner());
  });

  public readonly destinationTag = computed(() => {
    const w = this.winner();
    if (this.isCompletedWithWinner() && w) {
      return `✈️ Destinazione: ${w.teamName}`;
    }
    return '✈️ Destinazione: Ignota';
  });

  onStart(): void {
    const current = this.state();
    if (current && (current.status === 'in_progress' || current.status === 'completed')) {
      this.isResumePromptOpen.set(true);
      return;
    }
    this.isSetupOpen.set(true);
  }

  onResetAndStartNew(): void {
    this.isResumePromptOpen.set(false);
    this.tournamentService.resetTournamentDraft();
    this.isSetupOpen.set(true);
  }

  onGoToExistingChampionship(): void {
    this.isResumePromptOpen.set(false);
    this.router.navigate(['/campionato']);
  }

  onCloseResumePrompt(): void {
    this.isResumePromptOpen.set(false);
  }

  onCloseSetup(): void {
    this.isSetupOpen.set(false);
  }

  onChampionshipReady(): void {
    this.isSetupOpen.set(false);
    this.router.navigate(['/campionato']);
  }

  onContinue(): void {
    if (!this.canContinue()) return;
    this.router.navigate(['/campionato']);
  }
}