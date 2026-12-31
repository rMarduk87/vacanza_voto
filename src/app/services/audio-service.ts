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
  private takeoffAudio: HTMLAudioElement | null = null;
  private unlockListenerAttached = false;
  private shouldResumeBgAfterTakeoff = false;
  private bgRequested = false;

  public readonly isMuted = signal<boolean>(false);

  private readonly handleFirstInteraction = (): void => {
    if (this.isMuted()) return;
    void this.tryPlayBackground(true);
  };

  private readonly handleBgCanPlay = (): void => {
    if (!this.bgRequested || this.isMuted()) return;
    if (this.bgAudio && this.bgAudio.paused && !this.shouldResumeBgAfterTakeoff) {
      void this.tryPlayBackground(false);
    }
  };

  private readonly handleTakeoffEnded = (): void => {
    this.resumeBackgroundAfterTakeoff();
  };

  constructor() {
    if (!this.isBrowser) return;

    this.bgAudio = new Audio('assets/sounds/journey.mp3');
    this.bgAudio.loop = true;
    this.bgAudio.volume = 0.35;
    this.bgAudio.preload = 'auto';
    this.bgAudio.addEventListener('canplay', this.handleBgCanPlay);

    this.victoryAudio = new Audio('assets/sounds/victory.mp3');
    this.victoryAudio.loop = false;
    this.victoryAudio.volume = 0.85;
    this.victoryAudio.preload = 'auto';

    this.takeoffAudio = new Audio('assets/sounds/airplane.mp3');
    this.takeoffAudio.loop = false;
    this.takeoffAudio.volume = 0.85;
    this.takeoffAudio.preload = 'auto';
    this.takeoffAudio.addEventListener('ended', this.handleTakeoffEnded);
  }

  public startBackgroundMusic(): void {
    if (!this.isBrowser || !this.bgAudio || this.isMuted()) return;
    this.bgRequested = true;
    void this.tryPlayBackground(false);
  }

  private async tryPlayBackground(fromUserGesture: boolean): Promise<void> {
    if (!this.bgAudio || this.isMuted()) return;

    try {
      await this.bgAudio.play();
      this.detachUnlockListener();
    } catch {
      if (!fromUserGesture) {
        this.attachUnlockListener();
      }
    }
  }

  public playTakeoffSound(): void {
    if (!this.isBrowser || !this.takeoffAudio || this.isMuted()) return;

    if (this.bgAudio && !this.bgAudio.paused) {
      this.shouldResumeBgAfterTakeoff = true;
      this.bgAudio.pause();
    }

    this.takeoffAudio.pause();
    this.takeoffAudio.currentTime = 0;

    void this.takeoffAudio.play().catch((err) => {
      console.warn('[AudioService] Impossibile riprodurre airplane.mp3:', err);
      this.resumeBackgroundAfterTakeoff();
    });
  }

  public stopTakeoffSound(): void {
    if (!this.isBrowser) return;

    if (this.takeoffAudio) {
      this.takeoffAudio.pause();
      this.takeoffAudio.currentTime = 0;
    }

    this.resumeBackgroundAfterTakeoff();
  }

  private resumeBackgroundAfterTakeoff(): void {
    if (!this.shouldResumeBgAfterTakeoff) return;
    this.shouldResumeBgAfterTakeoff = false;
    if (!this.isMuted() && this.bgRequested) {
      void this.tryPlayBackground(false);
    }
  }

  public playVictoryFanfare(): void {
    if (!this.isBrowser || !this.victoryAudio) return;

    this.shouldResumeBgAfterTakeoff = false;
    if (this.bgAudio && !this.bgAudio.paused) {
      this.bgAudio.pause();
    }

    this.victoryAudio.currentTime = 0;
    if (!this.isMuted()) {
      void this.victoryAudio.play().catch(() => {});
    }
  }

  public stopVictoryAndResumeBackground(): void {
    if (!this.isBrowser) return;

    if (this.victoryAudio) {
      this.victoryAudio.pause();
      this.victoryAudio.currentTime = 0;
    }

    if (!this.isMuted() && this.bgRequested) {
      void this.tryPlayBackground(false);
    }
  }

  public toggleMute(): void {
    const nextMuted = !this.isMuted();
    this.isMuted.set(nextMuted);

    if (this.bgAudio) {
      this.bgAudio.muted = nextMuted;
      if (!nextMuted && this.bgRequested && this.bgAudio.paused && !this.shouldResumeBgAfterTakeoff) {
        void this.tryPlayBackground(true);
      }
    }

    if (this.victoryAudio) {
      this.victoryAudio.muted = nextMuted;
    }

    if (this.takeoffAudio) {
      this.takeoffAudio.muted = nextMuted;
      if (nextMuted) {
        this.takeoffAudio.pause();
        this.takeoffAudio.currentTime = 0;
      }
    }
  }

  private attachUnlockListener(): void {
    if (!this.isBrowser || this.unlockListenerAttached) return;
    this.unlockListenerAttached = true;
    window.addEventListener('pointerdown', this.handleFirstInteraction, { capture: true, passive: true });
    window.addEventListener('keydown', this.handleFirstInteraction, { capture: true, passive: true });
  }

  private detachUnlockListener(): void {
    if (!this.isBrowser || !this.unlockListenerAttached) return;
    this.unlockListenerAttached = false;
    window.removeEventListener('pointerdown', this.handleFirstInteraction, { capture: true });
    window.removeEventListener('keydown', this.handleFirstInteraction, { capture: true });
  }

  ngOnDestroy(): void {
    this.detachUnlockListener();
    this.bgAudio?.removeEventListener('canplay', this.handleBgCanPlay);
    this.takeoffAudio?.removeEventListener('ended', this.handleTakeoffEnded);
    this.bgAudio?.pause();
    this.victoryAudio?.pause();
    this.takeoffAudio?.pause();
  }
}