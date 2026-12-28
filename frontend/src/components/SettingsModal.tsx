import { languageChoices, LOCALES, resolveLocale, t } from '../i18n';
import { modelChoiceInfo, modelRows } from '../domain/models';
import { modelChoice, ModelGuideLink, ModelIcon, modelTone } from './ModelChoice';
import { platform } from '../platform';
import { useEffect, useState } from 'react';
import { Dialog } from '@base-ui/react/dialog';
import { Tabs } from '@base-ui/react/tabs';
import clsx from 'clsx';
import {
  Check,
  Download,
  ExternalLink,
  FolderOpen,
  Trash2,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  AUDIO_FORMAT_LABELS,
  AUDIO_SOURCE_LABELS,
  AUDIO_SOURCES,
  formatBytes,
  MODEL_CAUTION,
  getModelLabel,
  QUANT_TIER_LABELS,
  type AppSettings,
  type AudioFormat,
  type DownloadProgress,
  type Animations,
  type Design,
  type Layout,
  type ModelInfo,
} from '../domain/session';
import type { UpdateStatus } from '../hooks/useUpdater';
import { Dropdown } from './ui/Dropdown';
import { NumberInput } from './ui/NumberInput';
import { DeviceSetting } from './DeviceSetting';
import { ModePicker } from './ModePicker';
import { SlidingPill } from './ui/SlidingPill';
import { Toggle } from './ui/Toggle';

const LAYOUT_LABELS: Record<Layout, string> = {
  standard: 'Standard',
  paper: 'Paper',
  'large-paper': 'Large paper',
};

export type SettingsTab = 'general' | 'audio' | 'models' | 'shortcuts';

const SHORTCUTS: Array<{ label: string; keys: string[] }> = [
  { label: 'New Session', keys: [platform.modifier, 'N'] },
  { label: 'Search sessions & commands', keys: [platform.modifier, 'K'] },
  { label: 'Start / Stop recording', keys: [platform.modifier, platform.shift, 'R'] },
  { label: 'Previous session', keys: [platform.modifier, '['] },
  { label: 'Next session', keys: [platform.modifier, ']'] },
  { label: 'Toggle left sidebar', keys: [platform.modifier, 'B'] },
  { label: 'Toggle right sidebar', keys: [platform.modifier, platform.shift, '\\'] },
  { label: 'Live transcribe / Import mode', keys: [platform.modifier, '1 / 2'] },
  { label: 'Export', keys: [platform.modifier, 'E'] },
  { label: 'Play / Pause saved audio', keys: ['Space'] },
  { label: 'Seek audio ±5 seconds', keys: ['← / →'] },
  { label: 'Open Settings', keys: [platform.modifier, ','] },
  { label: 'Keyboard Shortcuts', keys: [platform.modifier, '/'] },
];

interface SettingsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialTab?: SettingsTab;
  settings: AppSettings;
  language: string;
  models: ModelInfo[];
  downloads: Record<string, DownloadProgress>;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onSetGlobalShortcut: (shortcut: string | null) => void;
  onOpenDataFolder: () => void;
  /** null while recording. */
  onShowOnboarding: (() => void) | null;
  onPickDownloadFolder: () => void;
  onDownloadModel: (modelId: string, quant?: string) => void;
  onCancelDownload: (modelId: string) => void;
  onDeleteModel: (modelId: string) => void;
  onOpenModelPage: (modelId: string, page: 'original' | 'gguf') => void;
  appVersion: string | null;
  updateStatus: UpdateStatus;
  onCheckForUpdates: () => void;
}

export function SettingsModal({
  open,
  onOpenChange,
  initialTab = 'general',
  settings,
  language,
  models,
  downloads,
  onUpdateSettings,
  onSetGlobalShortcut,
  onOpenDataFolder,
  onShowOnboarding,
  onPickDownloadFolder,
  onDownloadModel,
  onCancelDownload,
  onDeleteModel,
  onOpenModelPage,
  appVersion,
  updateStatus,
  onCheckForUpdates,
}: SettingsModalProps) {
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const [shortcutDraft, setShortcutDraft] = useState(
    settings.globalShortcut ?? '',
  );

  useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, initialTab]);

  useEffect(() => {
    setShortcutDraft(settings.globalShortcut ?? '');
  }, [settings.globalShortcut]);

  // Quant picked in a model row; falls back to the installed one, then Standard.
  const [pickedQuant, setPickedQuant] = useState<Record<string, string>>({});

  const chosenFolder =
    settings.downloadLocation === 'ask' ? undefined : settings.downloadLocation || undefined;

  const folders = [
    { value: '', text: t('Downloads') },
    ...(chosenFolder
      ? [{ value: chosenFolder, text: chosenFolder.split(/[\\/]/).filter(Boolean).pop() ?? chosenFolder }]
      : []),
    { value: 'ask', text: t('Ask every time') },
    { value: 'choose', text: t('Choose a folder…') },
  ];

  const uiLocale = resolveLocale(settings.uiLanguage);
  const listedModels = modelRows(models, uiLocale, language, settings.defaultModel);
  const vadModel = models.find((m) => m.isVad);
  const speakerModel = models.find((m) => m.isSpeakers);
  const speakerDownload = speakerModel && downloads[speakerModel.id];

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className="modal-scrim" />
        <Dialog.Popup className="modal-panel settings-dialog-popup">
          <Dialog.Title className="sr-only">{t('Settings')}</Dialog.Title>
          <Tabs.Root
            value={tab}
            onValueChange={(v) => setTab(v as SettingsTab)}
          >
            <div className="modal-header">
              <Tabs.List className="segmented-control">
                <SlidingPill />
                {(['general', 'audio', 'models', 'shortcuts'] as SettingsTab[]).map(
                  (tab) => (
                    <Tabs.Tab
                      key={tab}
                      value={tab}
                      className="segmented-option"
                    >
                      {t(tab.charAt(0).toUpperCase() + tab.slice(1))}
                    </Tabs.Tab>
                  ),
                )}
              </Tabs.List>
              <Dialog.Close className="icon-btn" aria-label={t('Close settings')}>
                <X size={16} strokeWidth={1.7} />
              </Dialog.Close>
            </div>

            <div className="modal-body settings-body">
              <Tabs.Panel value="general" className="settings-tab-panel">
                <div className="setting-row">
                  <div>
                    <div className="setting-label">{t('Language')}</div>
                    <div className="setting-hint">
                      {LOCALES.find((l) => l.id === resolveLocale(settings.uiLanguage))?.machine
                        ? t('This language was machine-translated. Corrections are welcome.')
                        : t('Language of menus and buttons. Transcription language is set per session.')}
                    </div>
                  </div>
                  <Dropdown
                    label={t('Language')}
                    width={224}
                    value={settings.uiLanguage || 'system'}
                    choices={languageChoices()}
                    onChange={(uiLanguage) => onUpdateSettings({ uiLanguage })}
                  />
                </div>

                <div className="setting-row">
                  <div>
                    <div className="setting-label">{t('Appearance')}</div>
                    <div className="setting-hint">
                      {t('Follow the system, or always use dark or light')}
                    </div>
                  </div>
                  <div className="segmented-control">
                    <SlidingPill />
                    <button
                      type="button"
                      className={clsx('segmented-option', settings.theme === 'system' && 'is-active')}
                      onClick={() => onUpdateSettings({ theme: 'system' })}
                    >
                      {t('System')}
                    </button>
                    <button
                      type="button"
                      className={clsx('segmented-option', settings.theme === 'dark' && 'is-active')}
                      onClick={() => onUpdateSettings({ theme: 'dark' })}
                    >
                      {t('Dark')}
                    </button>
                    <button
                      type="button"
                      className={clsx('segmented-option', settings.theme === 'light' && 'is-active')}
                      onClick={() => onUpdateSettings({ theme: 'light' })}
                    >
                      {t('Light')}
                    </button>
                  </div>
                </div>

                <div className="setting-row">
                  <div>
                    <div className="setting-label">{t('Design')}</div>
                    <div className="setting-hint">
                      {t('Soft 3D adds gentle shadows and a light that follows the mouse')}
                    </div>
                  </div>
                  <div className="segmented-control">
                    <SlidingPill />
                    {(['soft', 'flat'] as Design[]).map((design) => (
                      <button
                        key={design}
                        type="button"
                        className={clsx('segmented-option', settings.design === design && 'is-active')}
                        onClick={() => onUpdateSettings({ design })}
                      >
                        {design === 'soft' ? t('Soft 3D') : t('Flat')}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="setting-row">
                  <div>
                    <div className="setting-label">{t('Layout')}</div>
                    <div className="setting-hint">
                      {t('Paper puts the transcript on a sheet. Large paper includes the title.')}
                    </div>
                  </div>
                  <div className="segmented-control">
                    <SlidingPill />
                    {(Object.keys(LAYOUT_LABELS) as Layout[]).map((layout) => (
                      <button
                        key={layout}
                        type="button"
                        className={clsx('segmented-option', settings.layout === layout && 'is-active')}
                        onClick={() => onUpdateSettings({ layout })}
                      >
                        {t(LAYOUT_LABELS[layout])}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="setting-row">
                  <div>
                    <div className="setting-label">{t('Animations')}</div>
                    <div className="setting-hint">
                      {t("Reduced turns off movement and the mouse light. Your system's Reduce Motion setting always applies.")}
                    </div>
                  </div>
                  <div className="segmented-control">
                    <SlidingPill />
                    {(['vivid', 'reduced'] as Animations[]).map((animations) => (
                      <button
                        key={animations}
                        type="button"
                        className={clsx(
                          'segmented-option',
                          settings.animations === animations && 'is-active',
                        )}
                        onClick={() => onUpdateSettings({ animations })}
                      >
                        {animations === 'vivid' ? t('Vivid') : t('Reduced')}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="setting-row">
                  <div>
                    <div className="setting-label">{t('Transcript text size')}</div>
                    <div className="setting-hint">{t('Adjust reading comfort')}</div>
                  </div>
                  <NumberInput
                    value={settings.fontSize}
                    onChange={(fontSize) => onUpdateSettings({ fontSize })}
                    min={12}
                    max={28}
                    step={0.5}
                    label={t('Transcript text size')}
                  />
                </div>

                <div className="setting-row">
                  <div>
                    <div className="setting-label">{t('Show timestamps')}</div>
                    <div className="setting-hint">{t('Tabular timecodes beside each line')}</div>
                  </div>
                  <Toggle
                    checked={settings.showTimestamps}
                    onChange={(showTimestamps) => onUpdateSettings({ showTimestamps })}
                    label={t('Show timestamps')}
                  />
                </div>

                <div className="setting-row">
                  <div>
                    <div className="setting-label">{t('Auto-scroll live transcript')}</div>
                    <div className="setting-hint">{t('Follow new words while recording')}</div>
                  </div>
                  <Toggle
                    checked={settings.autoScroll}
                    onChange={(autoScroll) => onUpdateSettings({ autoScroll })}
                    label={t('Auto-scroll live transcript')}
                  />
                </div>

                <div className="setting-row">
                  <div>
                    <div className="setting-label">{t('Default mode')}</div>
                    <div className="setting-hint">
                      {t('Conversation shows who says what. You can also change it per session.')}
                    </div>
                  </div>
                  <ModePicker
                    conversation={settings.defaultConversation}
                    onChange={(defaultConversation) => onUpdateSettings({ defaultConversation })}
                  />
                </div>

                <div className="setting-row">
                  <div>
                    <div className="setting-label">{t('Global recording shortcut')}</div>
                    <div className="setting-hint">
                      {t('Opt-in system-wide toggle (e.g. CommandOrControl+Shift+R)')}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    <input
                      className="popover-input"
                      style={{ width: 170 }}
                      placeholder={t('Off')}
                      value={shortcutDraft}
                      onChange={(e) => setShortcutDraft(e.target.value)}
                      onBlur={() =>
                        onSetGlobalShortcut(shortcutDraft.trim() || null)
                      }
                    />
                    {shortcutDraft && (
                      <button
                        type="button"
                        className="dock-pill-btn"
                        onClick={() => {
                          setShortcutDraft('');
                          onSetGlobalShortcut(null);
                        }}
                      >
                        {t('Clear')}
                      </button>
                    )}
                  </div>
                </div>

                <div className="setting-row">
                  <div>
                    <div className="setting-label">{t('Check for updates automatically')}</div>
                    <div className="setting-hint">
                      {t('Checks GitHub Releases at launch and once a day')}
                    </div>
                  </div>
                  <Toggle
                    checked={settings.autoCheckUpdates}
                    onChange={(autoCheckUpdates) => onUpdateSettings({ autoCheckUpdates })}
                    label={t('Check for updates automatically')}
                  />
                </div>

                <div className="setting-row">
                  <div>
                    <div className="setting-label">{t('Software update')}</div>
                    <div className="setting-hint">
                      {appVersion ? `Sokgi ${appVersion}` : 'Sokgi'}
                      {updateStatus === 'ready' && ` · ${t('Restart Sokgi to finish the update.')}`}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="primary-btn"
                    style={{ height: 32 }}
                    disabled={updateStatus === 'checking' || updateStatus === 'downloading'}
                    onClick={onCheckForUpdates}
                  >
                    <RefreshCw size={14} strokeWidth={1.7} />
                    <span>
                      {updateStatus === 'checking'
                        ? t('Checking…')
                        : updateStatus === 'downloading'
                          ? t('Downloading…')
                          : updateStatus === 'ready'
                            ? t('Restart to Update')
                            : t('Check Now')}
                    </span>
                  </button>
                </div>

                <div className="setting-row">
                  <div>
                    <div className="setting-label">{t('Download location')}</div>
                    <div className="setting-hint">
                      {t('Where exported transcripts and audio are saved')}
                    </div>
                  </div>
                  <Dropdown
                    label={t('Download location')}
                    title={chosenFolder}
                    width={224}
                    value={settings.downloadLocation}
                    choices={folders}
                    onChange={(downloadLocation) => {
                      if (downloadLocation === 'choose') onPickDownloadFolder();
                      else onUpdateSettings({ downloadLocation });
                    }}
                  />
                </div>

                <div className="setting-row">
                  <div>
                    <div className="setting-label">{t('Local data folder')}</div>
                    <div className="setting-hint">
                      {t('Database, saved audio, and downloaded GGUF models')}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="primary-btn"
                    style={{ height: 32 }}
                    onClick={onOpenDataFolder}
                  >
                    <FolderOpen size={14} strokeWidth={1.7} />
                    <span>{t('Open in {app}', { app: platform.fileManager })}</span>
                  </button>
                </div>

                <div className="setting-row">
                  <div>
                    <div className="setting-label">{t('Onboarding')}</div>
                    <div className="setting-hint">{t('The steps from the first start, and the tips')}</div>
                  </div>
                  <button
                    type="button"
                    className="primary-btn"
                    style={{ height: 32 }}
                    disabled={!onShowOnboarding}
                    onClick={() => onShowOnboarding?.()}
                  >
                    {t('Show again')}
                  </button>
                </div>
              </Tabs.Panel>

              <Tabs.Panel value="audio" className="settings-tab-panel">
                <div className="setting-row">
                  <div>
                    <div className="setting-label">{t('Audio input')}</div>
                    <div className="setting-hint">
                      {t('What new sessions listen to. You can also change it per session.')}
                    </div>
                  </div>
                  <Dropdown
                    label={t('Audio input')}
                    width={224}
                    value={settings.defaultAudioSource}
                    choices={AUDIO_SOURCES.map((source) => ({
                      value: source,
                      text: t(AUDIO_SOURCE_LABELS[source]),
                    }))}
                    onChange={(defaultAudioSource) => onUpdateSettings({ defaultAudioSource })}
                  />
                </div>
                <div className="setting-row">
                  <div>
                    <div className="setting-label">{t('Saved recording format')}</div>
                    <div className="setting-hint">
                      {t('Format used when saving session audio to disk')}
                    </div>
                  </div>
                  <Dropdown
                    width={224}
                    value={settings.audioFormat}
                    valueText={t(AUDIO_FORMAT_LABELS[settings.audioFormat])}
                    choices={(Object.keys(AUDIO_FORMAT_LABELS) as AudioFormat[]).map((format) => ({
                      value: format,
                      text: t(AUDIO_FORMAT_LABELS[format]),
                    }))}
                    onChange={(audioFormat) => onUpdateSettings({ audioFormat })}
                  />
                </div>
                <p className="setting-note">
                  {t('M4A is small and opens in any audio player. Choose FLAC to keep every detail.')}
                </p>
              </Tabs.Panel>

              <Tabs.Panel value="models" className="settings-tab-panel models-panel">
                <div className="setting-row">
                  <div>
                    <div className="setting-label">{t('Default model')}</div>
                    <div className="setting-hint">
                      {t('Used for new live sessions and imported files')}
                    </div>
                    <div className="setting-hint">
                      <ModelGuideLink locale={uiLocale} />
                    </div>
                  </div>
                  <Dropdown
                    width={252}
                    value={settings.defaultModel}
                    valueText={getModelLabel(settings.defaultModel, listedModels)}
                    choices={listedModels.map((m) => modelChoice(m, uiLocale))}
                    onChange={(defaultModel) => onUpdateSettings({ defaultModel })}
                  />
                </div>

                <DeviceSetting device={settings.device} onChange={(device) => onUpdateSettings({ device })} />

                <div className="models-list">
                  {listedModels.map((m) => {
                    const dl = downloads[m.id];
                    const isDownloading = dl?.status === 'downloading';
                    const picked =
                      pickedQuant[m.id] ?? m.installedQuant ?? m.quants[0]?.quant;
                    const pickedInfo = m.quants.find((q) => q.quant === picked);
                    const switching =
                      m.installed && !!m.installedQuant && picked !== m.installedQuant;
                    return (
                      <div className="model-row" data-engine={modelTone(m, uiLocale)} key={m.engine ?? m.id}>
                        <div>
                          <div className="model-name">
                            <ModelIcon model={m} locale={uiLocale} />
                            {m.name}
                            {m.recommended && (
                              <span className="model-badge">{t('Recommended')}</span>
                            )}
                            {modelChoiceInfo(m.id) && <span className="model-technical-name">{getModelLabel(m.id)}</span>}
                          </div>
                          <div className="model-description">{t(m.description)}</div>
                          {(pickedInfo ? pickedInfo.caution : m.caution) && (
                            <strong className="model-description" role="status">{t(MODEL_CAUTION)}</strong>
                          )}
                        </div>

                        <div className="model-controls">
                          {m.quants.length > 1 ? (
                            <div
                              className="segmented-control model-quant-picker"
                              role="radiogroup"
                              aria-label={t('{model} quality', { model: m.name })}
                            >
                              <SlidingPill />
                              {m.quants.map((q) => (
                                <button
                                  key={q.quant}
                                  type="button"
                                  role="radio"
                                  aria-checked={picked === q.quant}
                                  disabled={isDownloading}
                                  title={`${q.quant} · ${formatBytes(q.sizeBytes)}`}
                                  className={clsx(
                                    'segmented-option',
                                    picked === q.quant && 'is-active',
                                  )}
                                  onClick={() =>
                                    setPickedQuant((prev) => ({ ...prev, [m.id]: q.quant }))
                                  }
                                >
                                  {t(QUANT_TIER_LABELS[q.tier])} · {formatBytes(q.sizeBytes)}
                                </button>
                              ))}
                            </div>
                          ) : (
                            <span className="model-status">
                              {m.system ? 'macOS' : m.installedSizeBytes
                                ? formatBytes(m.installedSizeBytes)
                                : pickedInfo
                                  ? formatBytes(pickedInfo.sizeBytes)
                                  : `~${m.approxSizeMb} MB`}
                            </span>
                          )}

                          <div className="model-row-actions">
                            {isDownloading ? (
                              <button
                                type="button"
                                className="dock-pill-btn"
                                onClick={() => onCancelDownload(m.id)}
                              >
                                {t('Cancel')}{!m.system && ` (${Math.round(dl.percent)}%)`}
                              </button>
                            ) : switching && pickedInfo ? (
                              <button
                                type="button"
                                className="primary-btn"
                                style={{ height: 30, fontSize: 12.5 }}
                                title={t('Download {tier}, then remove the installed file', { tier: t(QUANT_TIER_LABELS[pickedInfo.tier]) })}
                                onClick={() => onDownloadModel(m.id, pickedInfo.quant)}
                              >
                                <Download size={13} strokeWidth={1.7} />
                                <span>{t('Switch to {tier}', { tier: t(QUANT_TIER_LABELS[pickedInfo.tier]) })}</span>
                              </button>
                            ) : m.installed ? (
                              <span className="model-status">
                                <Check size={13} strokeWidth={1.9} />
                                {t('Installed')}
                              </span>
                            ) : (
                              <button
                                type="button"
                                className="primary-btn"
                                style={{ height: 30, fontSize: 12.5 }}
                                onClick={() => onDownloadModel(m.id, picked)}
                              >
                                <Download size={13} strokeWidth={1.7} />
                                <span>{t('Download')}</span>
                              </button>
                            )}
                            {!isDownloading && !switching && !m.system && (m.installed || m.packs?.some((p) => p.installed)) && <button
                              type="button"
                              className="icon-btn popover-item--danger"
                              title={t('Delete model')}
                              aria-label={t('Delete model')}
                              onClick={() => onDeleteModel(m.id)}
                            >
                              <Trash2 size={15} strokeWidth={1.65} />
                            </button>}
                          </div>
                        </div>

                        {isDownloading && !m.system && (
                          <div className="import-progress-bar model-progress">
                            <div
                              className="import-progress-fill"
                              style={{ width: `${Math.round(dl.percent)}%` }}
                            />
                          </div>
                        )}

                        {m.source && (
                          <div className="model-source">
                            <span className="model-source-name">
                              {m.source.originalModel} · {m.source.license}
                            </span>
                            <span className="model-source-links">
                              <button
                                type="button"
                                className="model-source-link"
                                title={m.source.originalUrl}
                                onClick={() => onOpenModelPage(m.id, 'original')}
                              >
                                {t('Model card')}
                                <ExternalLink size={11} strokeWidth={1.8} />
                              </button>
                              {m.source.ggufUrl && <button
                                type="button"
                                className="model-source-link"
                                title={m.source.ggufUrl}
                                onClick={() => onOpenModelPage(m.id, 'gguf')}
                              >
                                {t('GGUF files')}
                                <ExternalLink size={11} strokeWidth={1.8} />
                              </button>}
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {vadModel && (
                  <div className="setting-row">
                    <div>
                      <div className="setting-label">{vadModel.name}</div>
                      <div className="setting-hint">
                        {vadModel.installed
                          ? t('Installed — powers pause detection during live recording')
                          : t('Auto-downloads (~1.2 MB) with your first ASR model')}
                      </div>
                    </div>
                  </div>
                )}
                {speakerModel && (
                  <div className="setting-row">
                    <div>
                      <div className="setting-label">{speakerModel.name}</div>
                      <div className="setting-hint">
                        {speakerModel.installed
                          ? t('Installed — identifies speakers in Conversation mode')
                          : speakerDownload?.status === 'downloading'
                            ? t('Downloading the speaker model… {percent}%', { percent: Math.round(speakerDownload.percent) })
                            : t('Downloads automatically after your first speech model (104 MB)')}
                      </div>
                    </div>
                  </div>
                )}
              </Tabs.Panel>

              <Tabs.Panel value="shortcuts" className="settings-tab-panel">
                <div className="shortcuts-list">
                  {SHORTCUTS.map((item) => (
                    <div className="shortcut-row" key={item.label}>
                      <span className="setting-label">{t(item.label)}</span>
                      <span className="shortcut-keys">
                        {item.keys.map((k) => (
                          <kbd className="kbd" key={k}>
                            {k}
                          </kbd>
                        ))}
                      </span>
                    </div>
                  ))}
                </div>
              </Tabs.Panel>
            </div>
          </Tabs.Root>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
