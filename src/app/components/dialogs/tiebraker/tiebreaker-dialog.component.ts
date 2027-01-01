import { CommonModule } from '@angular/common';
import { Component, computed, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { simulatePenaltyShootout, TiebreakerPenaltyShootout } from '../../../models/tournament.model';


export interface TiebreakerTeamOption {
  id: string;
  name: string;
}

export interface TiebreakerResolutionEvent {
  winnerTeamId: string;
  method: 'votes' | 'penalties';
  votes: Record<string, number>;
  shootout?: TiebreakerPenaltyShootout;
  eliminatedIds: string[];
}

@Component({
  selector: 'app-tiebreaker-dialog',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './tiebreaker-dialog.component.html',
  styleUrl: './tiebreaker-dialog.component.scss'
})
export class TiebreakerDialogComponent {
  public readonly contenders = input.required<[TiebreakerTeamOption, TiebreakerTeamOption]>();
  public readonly eliminated = input<TiebreakerTeamOption[]>([]);

  public readonly resolved = output<TiebreakerResolutionEvent>();
  public readonly cancelled = output<void>();

  protected readonly votes = signal<Record<string, number>>({});
  protected readonly voteConfirmed = signal<boolean>(false);
  protected readonly shootout = signal<TiebreakerPenaltyShootout | null>(null);

  protected readonly eliminatedNames = computed(() =>
    this.eliminated().map(team => team.name)
  );

  protected readonly isVoteTie = computed(() => {
    if (!this.voteConfirmed()) return false;
    const [teamA, teamB] = this.contenders();
    const current = this.votes();
    return (current[teamA.id] ?? 0) === (current[teamB.id] ?? 0);
  });

  protected setVote(teamId: string, rawValue: number | string): void {
    const parsed = Math.max(0, Math.floor(Number(rawValue) || 0));
    this.votes.update(prev => ({ ...prev, [teamId]: parsed }));
    this.voteConfirmed.set(false);
    this.shootout.set(null);
  }

  protected confirmVotes(): void {
    this.voteConfirmed.set(true);
    const [teamA, teamB] = this.contenders();
    const current = this.votes();
    const votesA = current[teamA.id] ?? 0;
    const votesB = current[teamB.id] ?? 0;

    if (votesA !== votesB) {
      const winnerTeamId = votesA > votesB ? teamA.id : teamB.id;
      this.finishWithVotes(winnerTeamId);
    }
  }

  protected runPenalties(): void {
    const [teamA, teamB] = this.contenders();
    const result = simulatePenaltyShootout(teamA.id, teamB.id);
    this.shootout.set(result);
  }

  protected finishWithVotes(winnerTeamId: string): void {
    this.resolved.emit({
      winnerTeamId,
      method: 'votes',
      votes: this.votes(),
      eliminatedIds: this.eliminated().map(team => team.id)
    });
  }

  protected finishWithWinner(winnerTeamId: string): void {
    const currentShootout = this.shootout();
    if (!currentShootout) return;

    this.resolved.emit({
      winnerTeamId,
      method: 'penalties',
      votes: this.votes(),
      shootout: currentShootout,
      eliminatedIds: this.eliminated().map(team => team.id)
    });
  }

  protected teamName(teamId: string): string {
    return (
      this.contenders().find(team => team.id === teamId)?.name ??
      this.eliminated().find(team => team.id === teamId)?.name ??
      teamId
    );
  }
}