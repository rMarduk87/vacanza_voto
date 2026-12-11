import { Injectable, OnDestroy, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

@Injectable({
  providedIn: 'root'
})
export class AudioService implements OnDestroy {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  private bgAudio: HTMLAudioElement | null = null;
  private victoryAudio: HTMLAudioElement | null = null;
  private unlockListenerAttached = false;

  public readonly isMuted = signal<boolean>(false);

  private readonly handleFirstInteraction = (): void => {
    this.detachUnlockListener();
    if (!this.isMuted()) {
      void this.tryPlayBackground();
    }
  };

  constructor() {
    if (!this.isBrowser) return;

    this.bgAudio = new Audio('assets/sounds/journey.mp3');
    this.bgAudio.loop = true;
    this.bgAudio.volume = 0.35;
    this.bgAudio.preload = 'auto';

    this.victoryAudio = new Audio('assets/sounds/victory.mp3');
    this.victoryAudio.loop = false;
    this.victoryAudio.volume = 0.85;
    this.victoryAudio.preload = 'auto';
  }

  public startBackgroundMusic(): void {
    if (!this.isBrowser || !this.bgAudio || this.isMuted()) return;
    void this.tryPlayBackground();
  }

  private async tryPlayBackground(): Promise<void> {
    if (!this.bgAudio || this.isMuted()) return;

    try {
      await this.bgAudio.play();
    } catch {
      // Autoplay bloccato dal browser in attesa della prima interazione utente
      this.attachUnlockListener();
    }
  }

  public playVictoryFanfare(): void {
    if (!this.isBrowser || !this.victoryAudio) return;

    // Mette in pausa il sottofondo durante la fanfara di vittoria
    if (this.bgAudio && !this.bgAudio.paused) {
      this.bgAudio.pause();
    }

    this.victoryAudio.currentTime = 0;
    if (!this.isMuted()) {
      void this.victoryAudio.play().catch(() => {
        // Ignora eventuali blocchi se non c'è stata interazione
      });
    }
  }

  public stopVictoryAndResumeBackground(): void {
    if (!this.isBrowser) return;

    if (this.victoryAudio) {
      this.victoryAudio.pause();
      this.victoryAudio.currentTime = 0;
    }

    if (!this.isMuted()) {
      void this.tryPlayBackground();
    }
  }

  public toggleMute(): void {
    const nextMuted = !this.isMuted();
    this.isMuted.set(nextMuted);

    if (this.bgAudio) {
      this.bgAudio.muted = nextMuted;
      if (!nextMuted && this.bgAudio.paused) {
        void this.tryPlayBackground();
      }
    }

    if (this.victoryAudio) {
      this.victoryAudio.muted = nextMuted;
    }
  }

  private attachUnlockListener(): void {
    if (!this.isBrowser || this.unlockListenerAttached) return;
    this.unlockListenerAttached = true;
    window.addEventListener('pointerdown', this.handleFirstInteraction, { once: true });
    window.addEventListener('keydown', this.handleFirstInteraction, { once: true });
  }

  private detachUnlockListener(): void {
    if (!this.isBrowser || !this.unlockListenerAttached) return;
    this.unlockListenerAttached = false;
    window.removeEventListener('pointerdown', this.handleFirstInteraction);
    window.removeEventListener('keydown', this.handleFirstInteraction);
  }

  ngOnDestroy(): void {
    this.detachUnlockListener();
    this.bgAudio?.pause();
    this.victoryAudio?.pause();
  }
}