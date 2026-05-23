import { AudioContextManager } from './audio/audio-context';
import { InputManager } from './audio/input-manager';
import { getBarCountForWidth, mapFrequencyBars, SpectrumAnalyser } from './audio/analyser';
import { detectCapabilities, getCapabilityMessage, isInputModeSupported } from './browser-capabilities';
import { CastSender } from './cast/sender';
import { CAST_CONFIGURED } from './cast/config';
import { loadPreferences, savePreferences } from './settings';
import { ThemeEditor } from './ui/theme-editor';
import type { CaptureSourceMetadata } from './capture/source-metadata';
import type { AudioInputMode, VisualizerFrame } from './types';
import { BarRenderer } from './visualizer/bar-renderer';
import { getThemeById, populateThemeSelect } from './visualizer/theme-store';
import type { VisualTheme } from './visualizer/theme-types';
import { VisualizerLoop } from './visualizer/loop';
import './style.css';

interface UiElements {
  canvas: HTMLCanvasElement;
  stage: HTMLElement;
  idleOverlay: HTMLElement;
  statusText: HTMLElement;
  sourceTitle: HTMLElement;
  sourceSelect: HTMLSelectElement;
  sensitivity: HTMLInputElement;
  sensitivityValue: HTMLElement;
  smoothing: HTMLInputElement;
  themeSelect: HTMLSelectElement;
  themeEditBtn: HTMLButtonElement;
  themeEditorDialog: HTMLDialogElement;
  startBtn: HTMLButtonElement;
  stopBtn: HTMLButtonElement;
  fullscreenBtn: HTMLButtonElement;
  castBtn: HTMLElement;
  installBtn: HTMLButtonElement;
  capabilityBanner: HTMLElement;
  onboarding: HTMLDialogElement;
}

function getUiElements(): UiElements {
  const canvas = document.querySelector<HTMLCanvasElement>('#visualizer');
  const stage = document.querySelector<HTMLElement>('#stage');
  const idleOverlay = document.querySelector<HTMLElement>('#idle-overlay');
  const statusText = document.querySelector<HTMLElement>('#status-text');
  const sourceTitle = document.querySelector<HTMLElement>('#source-title');
  const sourceSelect = document.querySelector<HTMLSelectElement>('#source-select');
  const sensitivity = document.querySelector<HTMLInputElement>('#sensitivity');
  const sensitivityValue = document.querySelector<HTMLElement>('#sensitivity-value');
  const smoothing = document.querySelector<HTMLInputElement>('#smoothing');
  const themeSelect = document.querySelector<HTMLSelectElement>('#theme-select');
  const themeEditBtn = document.querySelector<HTMLButtonElement>('#theme-edit-btn');
  const themeEditorDialog = document.querySelector<HTMLDialogElement>('#theme-editor');
  const startBtn = document.querySelector<HTMLButtonElement>('#start-btn');
  const stopBtn = document.querySelector<HTMLButtonElement>('#stop-btn');
  const fullscreenBtn = document.querySelector<HTMLButtonElement>('#fullscreen-btn');
  const castBtn = document.querySelector<HTMLElement>('#cast-btn');
  const installBtn = document.querySelector<HTMLButtonElement>('#install-btn');
  const capabilityBanner = document.querySelector<HTMLElement>('#capability-banner');
  const onboarding = document.querySelector<HTMLDialogElement>('#onboarding');

  if (
    !canvas ||
    !stage ||
    !idleOverlay ||
    !statusText ||
    !sourceTitle ||
    !sourceSelect ||
    !sensitivity ||
    !sensitivityValue ||
    !smoothing ||
    !themeSelect ||
    !themeEditBtn ||
    !themeEditorDialog ||
    !startBtn ||
    !stopBtn ||
    !fullscreenBtn ||
    !castBtn ||
    !installBtn ||
    !capabilityBanner ||
    !onboarding
  ) {
    throw new Error('Missing required UI elements.');
  }

  return {
    canvas,
    stage,
    idleOverlay,
    statusText,
    sourceTitle,
    sourceSelect,
    sensitivity,
    sensitivityValue,
    smoothing,
    themeSelect,
    themeEditBtn,
    themeEditorDialog,
    startBtn,
    stopBtn,
    fullscreenBtn,
    castBtn,
    installBtn,
    capabilityBanner,
    onboarding,
  };
}

async function bootstrap(): Promise<void> {
  const ui = getUiElements();
  const preferences = loadPreferences();
  const capabilities = detectCapabilities();
  const audioContextManager = new AudioContextManager();
  const renderer = new BarRenderer(ui.canvas);
  const castSender = new CastSender({
    onStatusChange: (_status, message) => {
      if (castSender.isConnected()) {
        ui.statusText.textContent = message;
      }
    },
  });

  let analyser: SpectrumAnalyser | null = null;
  let inputManager: InputManager | null = null;
  let active = false;
  let sampleRate = 48_000;
  let deferredInstallPrompt: BeforeInstallPromptEvent | null = null;
  let currentTheme = getThemeById(preferences.theme);

  populateThemeSelect(ui.themeSelect, preferences.theme);
  ui.sensitivity.value = String(preferences.sensitivity);
  ui.smoothing.value = String(preferences.smoothing ?? 30);

  const renderSensitivityValue = (): void => {
    ui.sensitivityValue.textContent = ui.sensitivity.value;
  };
  renderSensitivityValue();
  ui.sourceSelect.value = preferences.lastInputMode;
  currentTheme = getThemeById(ui.themeSelect.value);
  renderer.setTheme(currentTheme);

  const applyTheme = (theme: VisualTheme): void => {
    currentTheme = theme;
    renderer.setTheme(theme);
    if (!active) {
      renderer.clear();
    }
  };

  const themeEditor = new ThemeEditor({
    dialog: ui.themeEditorDialog,
    themeSelect: ui.themeSelect,
    onApply: applyTheme,
    onSelectionChange: (themeId) => {
      preferences.theme = themeId;
      savePreferences(preferences);
    },
  });

  const capabilityMessage = getCapabilityMessage(capabilities);
  if (capabilityMessage) {
    ui.capabilityBanner.hidden = false;
    ui.capabilityBanner.textContent = capabilityMessage;
  }

  for (const option of ui.sourceSelect.options) {
    const mode = option.value as AudioInputMode;
    option.disabled = !isInputModeSupported(mode, capabilities);
  }

  if (!isInputModeSupported(preferences.lastInputMode, capabilities)) {
    ui.sourceSelect.value = 'mic';
  }

  if (capabilities.cast && CAST_CONFIGURED) {
    ui.castBtn.hidden = false;
    void castSender.initialize();
  }

  if (!preferences.onboardingDismissed) {
    ui.onboarding.showModal();
  }

  ui.onboarding.addEventListener('close', () => {
    preferences.onboardingDismissed = true;
    savePreferences(preferences);
  });

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredInstallPrompt = event as BeforeInstallPromptEvent;
    ui.installBtn.hidden = false;
  });

  const persistPreferences = (): void => {
    preferences.theme = ui.themeSelect.value;
    preferences.sensitivity = Number(ui.sensitivity.value);
    preferences.smoothing = Number(ui.smoothing.value);
    preferences.lastInputMode = ui.sourceSelect.value as AudioInputMode;
    savePreferences(preferences);
  };

  const setIdleVisible = (visible: boolean): void => {
    ui.idleOverlay.hidden = !visible;
  };

  const setStatus = (message: string): void => {
    if (!castSender.isConnected()) {
      ui.statusText.textContent = message;
    }
  };

  const renderCaptureMetadata = (metadata: CaptureSourceMetadata | null): void => {
    if (!metadata) {
      ui.sourceTitle.hidden = true;
      ui.sourceTitle.textContent = '';
      ui.sourceTitle.classList.remove('source-title--hint');
      return;
    }

    if (metadata.title) {
      ui.sourceTitle.classList.remove('source-title--hint');
      const suffix = metadata.subtitle ? ` · ${metadata.subtitle}` : '';
      ui.sourceTitle.textContent = `${metadata.title}${suffix}`;
      ui.sourceTitle.hidden = false;
      return;
    }

    if (metadata.hint) {
      ui.sourceTitle.textContent = metadata.hint;
      ui.sourceTitle.classList.add('source-title--hint');
      ui.sourceTitle.hidden = false;
      return;
    }

    ui.sourceTitle.classList.remove('source-title--hint');

    ui.sourceTitle.hidden = true;
    ui.sourceTitle.textContent = '';
  };

  const resize = (): void => {
    renderer.resize();
    if (!active) {
      renderer.clear();
    }
  };

  window.addEventListener('resize', resize);
  resize();

  const getFrame = (): VisualizerFrame | null => {
    if (!analyser || !active) {
      return null;
    }

    const bars = mapFrequencyBars(
      analyser.getFloatFrequencyData(),
      getBarCountForWidth(ui.canvas.clientWidth),
      sampleRate,
      analyser.fftSize,
      analyser.minDecibels,
      analyser.maxDecibels,
    );

    return {
      v: 2,
      bars,
      theme: currentTheme,
      barCount: bars.length,
      ts: Date.now(),
    };
  };

  const loop = new VisualizerLoop(
    getFrame,
    (frame) => {
      renderer.drawBars(frame.bars);
    },
    (frame) => {
      castSender.sendFrame(frame);
    },
  );

  const stop = async (): Promise<void> => {
    loop.stop();
    active = false;
    ui.startBtn.disabled = false;
    ui.stopBtn.disabled = true;
    setIdleVisible(true);
    renderer.clear();
    renderCaptureMetadata(null);

    if (inputManager) {
      await inputManager.stop();
    }

    setStatus('Choose an audio source to begin');
  };

  ui.startBtn.addEventListener('click', async () => {
    const mode = ui.sourceSelect.value as AudioInputMode;
    if (!isInputModeSupported(mode, capabilities)) {
      setStatus('Selected source is not supported in this browser.');
      return;
    }

    persistPreferences();
    ui.startBtn.disabled = true;

    try {
      const context = await audioContextManager.getContext();
      sampleRate = context.sampleRate;
      analyser = new SpectrumAnalyser(context);
      analyser.setSensitivity(Number(ui.sensitivity.value));
      analyser.setSmoothing(Number(ui.smoothing.value));

      inputManager = new InputManager(context, analyser, {
        onStatusChange: (_status, message) => setStatus(message),
        onStreamEnded: () => {
          void stop();
        },
        onCaptureMetadata: renderCaptureMetadata,
      });

      await inputManager.start(mode);
      active = true;
      ui.stopBtn.disabled = false;
      setIdleVisible(false);
      loop.start();
    } catch (error) {
      ui.startBtn.disabled = false;
      const message = error instanceof Error ? error.message : 'Failed to start audio input.';
      setStatus(message);
    }
  });

  ui.stopBtn.addEventListener('click', () => {
    void stop();
  });

  ui.sensitivity.addEventListener('input', () => {
    renderSensitivityValue();
    analyser?.setSensitivity(Number(ui.sensitivity.value));
    persistPreferences();
  });

  ui.smoothing.addEventListener('input', () => {
    analyser?.setSmoothing(Number(ui.smoothing.value));
    persistPreferences();
  });

  ui.themeSelect.addEventListener('change', () => {
    applyTheme(getThemeById(ui.themeSelect.value));
    persistPreferences();
  });

  ui.themeEditBtn.addEventListener('click', () => {
    themeEditor.open(ui.themeSelect.value);
  });

  ui.sourceSelect.addEventListener('change', persistPreferences);

  ui.fullscreenBtn.addEventListener('click', async () => {
    if (!document.fullscreenElement) {
      await ui.stage.requestFullscreen();
    } else {
      await document.exitFullscreen();
    }
  });

  ui.installBtn.addEventListener('click', async () => {
    if (!deferredInstallPrompt) {
      return;
    }

    await deferredInstallPrompt.prompt();
    deferredInstallPrompt = null;
    ui.installBtn.hidden = true;
  });
}

void bootstrap();

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}
