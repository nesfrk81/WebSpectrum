import { BarRenderer } from '../visualizer/bar-renderer';
import { createPreviewBars } from '../visualizer/draw-bars';
import {
  deleteCustomTheme,
  duplicateTheme,
  getThemeById,
  populateThemeSelect,
  saveCustomTheme,
} from '../visualizer/theme-store';
import { cloneTheme, type VisualTheme } from '../visualizer/theme-types';

export interface ThemeEditorOptions {
  dialog: HTMLDialogElement;
  themeSelect: HTMLSelectElement;
  onApply: (theme: VisualTheme) => void;
  onSelectionChange: (themeId: string) => void;
}

interface EditorElements {
  nameInput: HTMLInputElement;
  barStyleSelect: HTMLSelectElement;
  colorModeSelect: HTMLSelectElement;
  backgroundInput: HTMLInputElement;
  solidColorInput: HTMLInputElement;
  gradientTopInput: HTMLInputElement;
  gradientBottomInput: HTMLInputElement;
  bandLowInput: HTMLInputElement;
  bandMidInput: HTMLInputElement;
  bandHighInput: HTMLInputElement;
  bandBlendSelect: HTMLSelectElement;
  peakHoldEnabledInput: HTMLInputElement;
  peakHoldFalloffInput: HTMLInputElement;
  peakHoldFalloffValue: HTMLOutputElement;
  peakHoldFalloffField: HTMLElement;
  peakHoldColorInput: HTMLInputElement;
  solidFields: HTMLElement;
  gradientFields: HTMLElement;
  bandFields: HTMLElement;
  previewCanvas: HTMLCanvasElement;
  saveBtn: HTMLButtonElement;
  cancelBtn: HTMLButtonElement;
  deleteBtn: HTMLButtonElement;
}

function getEditorElements(dialog: HTMLDialogElement): EditorElements {
  const nameInput = dialog.querySelector<HTMLInputElement>('#theme-name');
  const barStyleSelect = dialog.querySelector<HTMLSelectElement>('#theme-bar-style');
  const colorModeSelect = dialog.querySelector<HTMLSelectElement>('#theme-color-mode');
  const backgroundInput = dialog.querySelector<HTMLInputElement>('#theme-background');
  const solidColorInput = dialog.querySelector<HTMLInputElement>('#theme-solid-color');
  const gradientTopInput = dialog.querySelector<HTMLInputElement>('#theme-gradient-top');
  const gradientBottomInput = dialog.querySelector<HTMLInputElement>('#theme-gradient-bottom');
  const bandLowInput = dialog.querySelector<HTMLInputElement>('#theme-band-low');
  const bandMidInput = dialog.querySelector<HTMLInputElement>('#theme-band-mid');
  const bandHighInput = dialog.querySelector<HTMLInputElement>('#theme-band-high');
  const bandBlendSelect = dialog.querySelector<HTMLSelectElement>('#theme-band-blend');
  const peakHoldEnabledInput = dialog.querySelector<HTMLInputElement>('#theme-peak-hold-enabled');
  const peakHoldFalloffInput = dialog.querySelector<HTMLInputElement>('#theme-peak-hold-falloff');
  const peakHoldFalloffValue = dialog.querySelector<HTMLOutputElement>('#theme-peak-hold-falloff-value');
  const peakHoldFalloffField = dialog.querySelector<HTMLElement>('#theme-peak-hold-falloff-field');
  const peakHoldColorInput = dialog.querySelector<HTMLInputElement>('#theme-peak-hold-color');
  const solidFields = dialog.querySelector<HTMLElement>('#theme-solid-fields');
  const gradientFields = dialog.querySelector<HTMLElement>('#theme-gradient-fields');
  const bandFields = dialog.querySelector<HTMLElement>('#theme-band-fields');
  const previewCanvas = dialog.querySelector<HTMLCanvasElement>('#theme-preview');
  const saveBtn = dialog.querySelector<HTMLButtonElement>('#theme-save-btn');
  const cancelBtn = dialog.querySelector<HTMLButtonElement>('#theme-cancel-btn');
  const deleteBtn = dialog.querySelector<HTMLButtonElement>('#theme-delete-btn');

  if (
    !nameInput ||
    !barStyleSelect ||
    !colorModeSelect ||
    !backgroundInput ||
    !solidColorInput ||
    !gradientTopInput ||
    !gradientBottomInput ||
    !bandLowInput ||
    !bandMidInput ||
    !bandHighInput ||
    !bandBlendSelect ||
    !peakHoldEnabledInput ||
    !peakHoldFalloffInput ||
    !peakHoldFalloffValue ||
    !peakHoldFalloffField ||
    !peakHoldColorInput ||
    !solidFields ||
    !gradientFields ||
    !bandFields ||
    !previewCanvas ||
    !saveBtn ||
    !cancelBtn ||
    !deleteBtn
  ) {
    throw new Error('Missing theme editor elements.');
  }

  return {
    nameInput,
    barStyleSelect,
    colorModeSelect,
    backgroundInput,
    solidColorInput,
    gradientTopInput,
    gradientBottomInput,
    bandLowInput,
    bandMidInput,
    bandHighInput,
    bandBlendSelect,
    peakHoldEnabledInput,
    peakHoldFalloffInput,
    peakHoldFalloffValue,
    peakHoldFalloffField,
    peakHoldColorInput,
    solidFields,
    gradientFields,
    bandFields,
    previewCanvas,
    saveBtn,
    cancelBtn,
    deleteBtn,
  };
}

export class ThemeEditor {
  private readonly elements: EditorElements;
  private readonly previewRenderer: BarRenderer;
  private draft: VisualTheme;
  private editingSourceId: string;

  constructor(private readonly options: ThemeEditorOptions) {
    this.elements = getEditorElements(options.dialog);
    this.previewRenderer = new BarRenderer(this.elements.previewCanvas);
    this.draft = getThemeById('neon');
    this.editingSourceId = this.draft.id;
    this.bindEvents();
  }

  open(currentThemeId: string): void {
    const source = getThemeById(currentThemeId);
    this.editingSourceId = source.id;
    this.draft = source.builtin ? duplicateTheme(source) : cloneTheme(source);
    this.syncControlsFromDraft();
    this.updatePreview();
    this.options.dialog.showModal();
  }

  private bindEvents(): void {
    const inputs = [
      this.elements.nameInput,
      this.elements.barStyleSelect,
      this.elements.colorModeSelect,
      this.elements.backgroundInput,
      this.elements.solidColorInput,
      this.elements.gradientTopInput,
      this.elements.gradientBottomInput,
      this.elements.bandLowInput,
      this.elements.bandMidInput,
      this.elements.bandHighInput,
      this.elements.bandBlendSelect,
      this.elements.peakHoldEnabledInput,
      this.elements.peakHoldFalloffInput,
      this.elements.peakHoldColorInput,
    ];

    for (const input of inputs) {
      input.addEventListener('input', () => {
        this.syncDraftFromControls();
        this.updatePreview();
      });
    }

    this.elements.saveBtn.addEventListener('click', () => {
      this.syncDraftFromControls();
      const name = this.draft.name.trim();
      if (!name) {
        this.elements.nameInput.focus();
        return;
      }

      this.draft.name = name;
      const saved = saveCustomTheme(this.draft);
      populateThemeSelect(this.options.themeSelect, saved.id);
      this.options.onSelectionChange(saved.id);
      this.options.onApply(getThemeById(saved.id));
      this.options.dialog.close();
    });

    this.elements.cancelBtn.addEventListener('click', () => {
      this.options.dialog.close();
    });

    this.elements.deleteBtn.addEventListener('click', () => {
      if (BUILTIN_ID(this.editingSourceId)) {
        return;
      }

      if (!window.confirm(`Delete theme "${getThemeById(this.editingSourceId).name}"?`)) {
        return;
      }

      deleteCustomTheme(this.editingSourceId);
      populateThemeSelect(this.options.themeSelect, 'neon');
      this.options.onSelectionChange('neon');
      this.options.onApply(getThemeById('neon'));
      this.options.dialog.close();
    });
  }

  private syncDraftFromControls(): void {
    this.draft.name = this.elements.nameInput.value;
    this.draft.barStyle = this.elements.barStyleSelect.value as VisualTheme['barStyle'];
    this.draft.colorMode = this.elements.colorModeSelect.value as VisualTheme['colorMode'];
    this.draft.background = this.elements.backgroundInput.value;
    this.draft.solidColor = this.elements.solidColorInput.value;
    this.draft.gradientTop = this.elements.gradientTopInput.value;
    this.draft.gradientBottom = this.elements.gradientBottomInput.value;
    this.draft.bandLow = this.elements.bandLowInput.value;
    this.draft.bandMid = this.elements.bandMidInput.value;
    this.draft.bandHigh = this.elements.bandHighInput.value;
    this.draft.bandBlend = this.elements.bandBlendSelect.value as VisualTheme['bandBlend'];
    this.draft.peakHoldEnabled = this.elements.peakHoldEnabledInput.checked;
    this.draft.peakHoldFalloff = Number(this.elements.peakHoldFalloffInput.value);
    this.draft.peakHoldColor = this.elements.peakHoldColorInput.value;
    this.elements.peakHoldFalloffValue.textContent = this.elements.peakHoldFalloffInput.value;
    this.updateFieldVisibility();
    this.updateDeleteState();
  }

  private syncControlsFromDraft(): void {
    this.elements.nameInput.value = this.draft.name;
    this.elements.barStyleSelect.value = this.draft.barStyle;
    this.elements.colorModeSelect.value = this.draft.colorMode;
    this.elements.backgroundInput.value = this.draft.background;
    this.elements.solidColorInput.value = this.draft.solidColor;
    this.elements.gradientTopInput.value = this.draft.gradientTop;
    this.elements.gradientBottomInput.value = this.draft.gradientBottom;
    this.elements.bandLowInput.value = this.draft.bandLow;
    this.elements.bandMidInput.value = this.draft.bandMid;
    this.elements.bandHighInput.value = this.draft.bandHigh;
    this.elements.bandBlendSelect.value = this.draft.bandBlend;
    this.elements.peakHoldEnabledInput.checked = this.draft.peakHoldEnabled;
    this.elements.peakHoldFalloffInput.value = String(this.draft.peakHoldFalloff);
    this.elements.peakHoldFalloffValue.textContent = String(this.draft.peakHoldFalloff);
    this.elements.peakHoldColorInput.value = this.draft.peakHoldColor;
    this.updateFieldVisibility();
    this.updateDeleteState();
  }

  private updateFieldVisibility(): void {
    this.elements.solidFields.hidden = this.draft.colorMode !== 'solid';
    this.elements.gradientFields.hidden = this.draft.colorMode !== 'gradient';
    this.elements.bandFields.hidden = this.draft.colorMode !== 'frequencyBands';
    this.elements.peakHoldFalloffField.hidden = !this.draft.peakHoldEnabled;
  }

  private updateDeleteState(): void {
    this.elements.deleteBtn.disabled = BUILTIN_ID(this.editingSourceId);
  }

  private updatePreview(): void {
    this.previewRenderer.resize();
    this.previewRenderer.setTheme(cloneTheme(this.draft));
    this.previewRenderer.drawPreview(createPreviewBars(48));
  }
}

function BUILTIN_ID(id: string): boolean {
  return id === 'neon' || id === 'minimal' || id === 'contrast';
}
