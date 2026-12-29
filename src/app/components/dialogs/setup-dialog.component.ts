import { Component, EventEmitter, HostListener, OnInit, Output, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TournamentService } from '../../services/tournament-service';

@Component({
  selector: 'app-setup-dialog',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './setup-dialog.component.html',
  styleUrls: ['./setup-dialog.component.scss']
})
export class SetupDialogComponent implements OnInit {
  private readonly tournamentService = inject(TournamentService);

  @Output() closed = new EventEmitter<void>();
  @Output() championshipReady = new EventEmitter<void>();

  public readonly state = this.tournamentService.state;

  public participantsInput = signal<number>(2);
  public participantsFeedback = signal<string>('');
  public newVacationName = signal<string>('');

  public editingId = signal<string | null>(null);
  public editingName = signal<string>('');
  public formError = signal<string>('');

  ngOnInit(): void {
    const current = this.tournamentService.initDraftSetup();
    const rawCount = Number(current?.participantsCount ?? 2);
    const safeCount = Number.isFinite(rawCount) && rawCount >= 1 ? Math.floor(rawCount) : 2;

    this.participantsInput.set(safeCount);
    this.editingId.set(null);
    this.editingName.set('');
    this.formError.set('');

    // Se il draft ha già un numero valido ma non confermato dopo un reset, riallinea il flag
    // solo se il tuo servizio lo prevede; altrimenti lascialo esplicito con il pulsante Conferma.
    if (current?.participantsConfirmed) {
      this.participantsFeedback.set(`Partecipanti confermati: ${safeCount}`);
    } else {
      this.participantsFeedback.set('');
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.closed.emit();
  }

  onBackdropClick(event: MouseEvent): void {
    if ((event.target as HTMLElement).classList.contains('dialog-backdrop')) {
      this.closed.emit();
    }
  }

  onConfirmParticipants(): void {
    const val = Number(this.participantsInput());
    if (!Number.isFinite(val) || val < 1) {
      this.participantsFeedback.set('Inserisci almeno 1 partecipante.');
      return;
    }
    const cleanCount = Math.floor(val);
    this.participantsInput.set(cleanCount);
    this.tournamentService.setParticipantsCount(cleanCount, true);
    this.participantsFeedback.set(`Confermato: ${cleanCount} partecipanti`);
    this.formError.set('');
  }

  onParticipantsChange(value: number | string): void {
    const parsed = Number(value);
    const safeValue = Number.isFinite(parsed) ? parsed : 0;
    this.participantsInput.set(safeValue);
    this.tournamentService.setParticipantsCount(safeValue, false);
    this.participantsFeedback.set('');
  }

  onAddVacation(): void {
    const title = this.newVacationName().trim();
    if (!title) {
      this.formError.set('Scrivi il nome o la meta della vacanza prima di aggiungere.');
      return;
    }
    this.tournamentService.addVacation(title);
    this.newVacationName.set('');
    this.formError.set('');
  }

  startEdit(id: string, currentName: string): void {
    this.editingId.set(id);
    this.editingName.set(currentName);
    this.formError.set('');
  }

  saveEdit(id: string): void {
    const trimmed = this.editingName().trim();
    if (!trimmed) {
      this.formError.set('Il nome della vacanza non può essere vuoto.');
      return;
    }
    this.tournamentService.updateVacation(id, trimmed);
    this.editingId.set(null);
    this.editingName.set('');
  }

  cancelEdit(): void {
    this.editingId.set(null);
    this.editingName.set('');
  }

  removeVacation(id: string): void {
    if (this.editingId() === id) {
      this.cancelEdit();
    }
    this.tournamentService.removeVacation(id);
  }

  canSubmitChampionship(): boolean {
    const s = this.state();
    return Boolean(s && s.participantsConfirmed && (s.vacations?.length ?? 0) >= 2);
  }

  onConfirmChampionship(): void {
    const s = this.state();
    if (!s?.participantsConfirmed) {
      this.formError.set('Conferma prima il numero di partecipanti.');
      return;
    }
    if ((s.vacations?.length ?? 0) < 2) {
      this.formError.set('Aggiungi almeno 2 vacanze per far partire il campionato.');
      return;
    }

    if (this.tournamentService.confirmSetupAndStart()) {
      this.championshipReady.emit();
    }
  }
}