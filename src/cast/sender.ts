/// <reference types="chromecast-caf-sender" />

import { CAST_APP_ID, CAST_CONFIGURED } from './config';
import { CAST_NAMESPACE, type VisualizerFrame } from '../types';

export type CastStatus = 'unavailable' | 'ready' | 'connecting' | 'connected' | 'error';

export interface CastSenderEvents {
  onStatusChange?: (status: CastStatus, message: string) => void;
}

export class CastSender {
  private initialized = false;
  private status: CastStatus = 'unavailable';
  private statusMessage = 'Cast unavailable';
  private readonly events: CastSenderEvents;

  constructor(events: CastSenderEvents = {}) {
    this.events = events;
  }

  async initialize(): Promise<boolean> {
    if (!CAST_CONFIGURED) {
      this.setStatus('unavailable', 'Set VITE_CAST_APP_ID to enable Cast');
      return false;
    }

    if (window.cast?.framework) {
      return this.setupCast(true);
    }

    return new Promise((resolve) => {
      const previous = window.__onGCastApiAvailable;
      window.__onGCastApiAvailable = (isAvailable, reason) => {
        previous?.(isAvailable, reason);
        resolve(this.setupCast(isAvailable));
      };
    });
  }

  sendFrame(frame: VisualizerFrame): void {
    const session = window.cast?.framework.CastContext.getInstance().getCurrentSession();
    if (!session) {
      return;
    }

    void session.sendMessage(CAST_NAMESPACE, {
      v: frame.v,
      bars: frame.bars,
      theme: frame.theme,
      barCount: frame.barCount,
      ts: frame.ts,
    });
  }

  isConnected(): boolean {
    return Boolean(window.cast?.framework.CastContext.getInstance().getCurrentSession());
  }

  getStatus(): { status: CastStatus; message: string } {
    return { status: this.status, message: this.statusMessage };
  }

  private setupCast(isAvailable: boolean): boolean {
    if (!isAvailable || !window.cast?.framework) {
      this.setStatus('unavailable', 'Cast unavailable in this browser');
      return false;
    }

    if (this.initialized) {
      return true;
    }

    window.cast.framework.CastContext.getInstance().setOptions({
      receiverApplicationId: CAST_APP_ID,
      autoJoinPolicy: chrome.cast.AutoJoinPolicy.ORIGIN_SCOPED,
    });

    window.cast.framework.CastContext.getInstance().addEventListener(
      window.cast.framework.CastContextEventType.SESSION_STATE_CHANGED,
      (event) => {
        const sessionState = event.sessionState;
        if (sessionState === window.cast!.framework.SessionState.SESSION_STARTED) {
          this.setStatus('connected', 'Casting to Chromecast');
        } else if (sessionState === window.cast!.framework.SessionState.SESSION_STARTING) {
          this.setStatus('connecting', 'Connecting to Chromecast…');
        } else if (
          sessionState === window.cast!.framework.SessionState.SESSION_ENDED ||
          sessionState === window.cast!.framework.SessionState.SESSION_ENDING
        ) {
          this.setStatus('ready', 'Cast ready');
        }
      },
    );

    this.initialized = true;
    this.setStatus('ready', 'Cast ready');
    return true;
  }

  private setStatus(status: CastStatus, message: string): void {
    this.status = status;
    this.statusMessage = message;
    this.events.onStatusChange?.(status, message);
  }
}
