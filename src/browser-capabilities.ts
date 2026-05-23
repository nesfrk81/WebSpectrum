import type { AudioInputMode } from './types';

export interface BrowserCapabilities {
  microphone: boolean;
  tabAudio: boolean;
  systemAudio: boolean;
  cast: boolean;
  pwaInstall: boolean;
}

function isChromeFamily(): boolean {
  const ua = navigator.userAgent;
  return /Chrome|Edg\//.test(ua) && !/OPR\//.test(ua);
}

function isSafari(): boolean {
  return /^((?!chrome|android).)*safari/i.test(navigator.userAgent);
}

export function detectCapabilities(): BrowserCapabilities {
  const hasMedia = Boolean(navigator.mediaDevices?.getUserMedia);
  const hasDisplay = Boolean(navigator.mediaDevices?.getDisplayMedia);
  const chromeFamily = isChromeFamily();

  return {
    microphone: hasMedia,
    tabAudio: hasDisplay && !isSafari(),
    systemAudio: hasDisplay && chromeFamily,
    cast: chromeFamily && Boolean(window.cast?.framework),
    pwaInstall: 'serviceWorker' in navigator,
  };
}

export function getCapabilityMessage(capabilities: BrowserCapabilities): string | null {
  if (isSafari()) {
    return 'Safari supports microphone mode. Use Chrome or Edge for tab audio, system audio, and Chromecast.';
  }

  if (!capabilities.systemAudio && !capabilities.tabAudio) {
    return 'This browser supports microphone input only.';
  }

  if (!capabilities.systemAudio) {
    return 'System audio capture requires Chrome or Edge 105+. Tab audio may still work.';
  }

  return null;
}

export function isInputModeSupported(mode: AudioInputMode, capabilities: BrowserCapabilities): boolean {
  switch (mode) {
    case 'mic':
      return capabilities.microphone;
    case 'tab':
      return capabilities.tabAudio;
    case 'system':
      return capabilities.systemAudio;
  }
}

export function getInputModeLabel(mode: AudioInputMode): string {
  switch (mode) {
    case 'mic':
      return 'Microphone';
    case 'tab':
      return 'Browser tab audio';
    case 'system':
      return 'Computer audio';
  }
}
