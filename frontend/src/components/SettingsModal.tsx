import { LOCALES, resolveLocale, t } from '../i18n';
import { platform } from '../platform';
import { useEffect, useState } from 'react';
import { Dialog } from '@base-ui/react/dialog';
import { Select } from '@base-ui/react/select';
import { Tabs } from '@base-ui/react/tabs';
import clsx from 'clsx';
import {
  Check,
  ChevronDown,
  Download,
  ExternalLink,
  FolderOpen,
  Trash2,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  AUDIO_FORMAT_LABELS,
  formatBytes,
  getModelLabel,
  transcribes,
  QUANT_TIER_LABELS,
  type AppSettings,
  type AudioFormat,
  type DownloadProgress,
  type Animations,
  type Design,
  type Layout,
  type ModelInfo,
} from '@sokgi/shared/session';
import type { UpdateStatus } from '../lib/useUpdater';
import { NumberInput } from './ui/NumberInput';
import { ModePicker } from './ModePicker';
import { SlidingPill } from './ui/SlidingPill';
import { Toggle } from './ui/Toggle';
import { usePopup } from '../lib/popups';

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
  models: ModelInfo[];
  downloads: Record<string, DownloadProgress>;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onSetGlobalShortcut: (shortcut: string | null) => void;
  onOpenDataFolder: () => void;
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
  models,
  downloads,
  onUpdateSettings,
  onSetGlobalShortcut,
  onOpenDataFolder,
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
  const [formatListOpen, setFormatListOpen] = usePopup({ layer: 'list' });
  const [modelListOpen, setModelListOpen] = usePopup({ layer: 'list' });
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

  const asrModels = models.filter(transcribes);
  const listedModels = models.filter((m) => !m.isVad);
  const vadModel = models.find((m) => m.isVad);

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
                  <select
                    className="setting-select"
                    value={settings.uiLanguage || 'system'}
                    onChange={(e) => onUpdateSettings({ uiLanguage: e.target.value })}
                    aria-label={t('Language')}
                  >
                    <option value="system">{t('Same as system')}</option>
                    {LOCALES.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.machine ? `${l.label} (${t('machine-translated')})` : l.label}
                      </option>
                    ))}
                  </select>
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
                  <select
                    className="setting-select"
                    value={settings.downloadLocation}
                    onChange={(e) => {
                      if (e.target.value === 'choose') onPickDownloadFolder();
                      else onUpdateSettings({ downloadLocation: e.target.value });
                    }}
                    title={chosenFolder}
                    aria-label={t('Download location')}
                  >
                    <option value="">{t('Downloads')}</option>
                    {chosenFolder && (
                      <option value={chosenFolder}>
                        {chosenFolder.split(/[\\/]/).filter(Boolean).pop() ?? chosenFolder}
                      </option>
                    )}
                    <option value="ask">{t('Ask every time')}</option>
                    <option value="choose">{t('Choose a folder…')}</option>
                  </select>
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
              </Tabs.Panel>

              <Tabs.Panel value="audio" className="settings-tab-panel">
                <div className="setting-row">
                  <div>
                    <div className="setting-label">{t('Saved recording format')}</div>
                    <div className="setting-hint">
                      {t('Format used when saving session audio to disk')}
                    </div>
                  </div>
                  <Select.Root
                    open={formatListOpen}
                    onOpenChange={(next) => setFormatListOpen(next)}
                    modal={false}
                    value={settings.audioFormat}
                    onValueChange={(val) => {
                      if (val) onUpdateSettings({ audioFormat: val as AudioFormat });
                    }}
                  >
                    <Select.Trigger className="ui-select-trigger" style={{ width: 224, flexShrink: 0 }}>
                      <Select.Value>
                        {t(AUDIO_FORMAT_LABELS[settings.audioFormat])}
                      </Select.Value>
                      <Select.Icon>
                        <ChevronDown size={14} strokeWidth={1.7} />
                      </Select.Icon>
                    </Select.Trigger>
                    <Select.Portal>
                      <Select.Positioner
                        alignItemWithTrigger={false}
                        sideOffset={4}
                        className="ui-positioner"
                      >
                        <Select.Popup className="ui-popup ui-select-popup">
                          {(Object.keys(AUDIO_FORMAT_LABELS) as AudioFormat[]).map(
                            (fmt) => (
                              <Select.Item
                                key={fmt}
                                value={fmt}
                                className="ui-menu-item"
                              >
                                <Select.ItemText>
                                  {t(AUDIO_FORMAT_LABELS[fmt])}
                                </Select.ItemText>
                                <Select.ItemIndicator className="ui-check">
                                  <Check size={13} strokeWidth={1.9} />
                                </Select.ItemIndicator>
                              </Select.Item>
                            ),
                          )}
                        </Select.Popup>
                      </Select.Positioner>
                    </Select.Portal>
                  </Select.Root>
                </div>
                <p className="setting-note">
                  <strong>M4A</strong> is small and opens in any audio player.
                  Choose <strong>FLAC</strong> to keep every detail.
                </p>
              </Tabs.Panel>

              <Tabs.Panel value="models" className="settings-tab-panel models-panel">
                <div className="setting-row">
                  <div>
                    <div className="setting-label">{t('Default model')}</div>
                    <div className="setting-hint">
                      {t('Used for new live sessions and imported files')}
                    </div>
                  </div>
                  <Select.Root
                    open={modelListOpen}
                    onOpenChange={(next) => setModelListOpen(next)}
                    modal={false}
                    value={settings.defaultModel}
                    onValueChange={(val) => {
                      if (val) onUpdateSettings({ defaultModel: val });
                    }}
                  >
                    <Select.Trigger className="ui-select-trigger" style={{ width: 252, flexShrink: 0 }}>
                      <Select.Value>
                        {getModelLabel(settings.defaultModel, models)}
                      </Select.Value>
                      <Select.Icon>
                        <ChevronDown size={14} strokeWidth={1.7} />
                      </Select.Icon>
                    </Select.Trigger>
                    <Select.Portal>
                      <Select.Positioner
                        alignItemWithTrigger={false}
                        sideOffset={4}
                        className="ui-positioner"
                      >
                        <Select.Popup className="ui-popup ui-select-popup">
                          {asrModels.map((m) => (
                            <Select.Item
                              key={m.id}
                              value={m.id}
                              className="ui-menu-item"
                            >
                              <Select.ItemText>
                                {m.installed
                                  ? m.name
                                  : t('{name} (not downloaded)', { name: m.name })}
                              </Select.ItemText>
                              <Select.ItemIndicator className="ui-check">
                                <Check size={13} strokeWidth={1.9} />
                              </Select.ItemIndicator>
                            </Select.Item>
                          ))}
                        </Select.Popup>
                      </Select.Positioner>
                    </Select.Portal>
                  </Select.Root>
                </div>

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
                      <div className="model-row" key={m.id}>
                        <div>
                          <div className="model-name">
                            {m.name}
                            {m.recommended && (
                              <span className="model-badge">{t('Recommended')}</span>
                            )}
                          </div>
                          <div className="model-description">{m.description}</div>
                        </div>

                        <div className="model-controls">
                          {m.quants.length > 1 ? (
                            <div
                              className="segmented-control model-quant-picker"
                              role="radiogroup"
                              aria-label={`${m.name} quality`}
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
                              {m.installedSizeBytes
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
                                {t('Cancel')} ({Math.round(dl.percent)}%)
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
                              <>
                                <span className="model-status">
                                  <Check size={13} strokeWidth={1.9} />
                                  {t('Installed')}
                                </span>
                                <button
                                  type="button"
                                  className="icon-btn popover-item--danger"
                                  title={t('Delete model')}
                                  aria-label={t('Delete model')}
                                  onClick={() => onDeleteModel(m.id)}
                                >
                                  <Trash2 size={15} strokeWidth={1.65} />
                                </button>
                              </>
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
                          </div>
                        </div>

                        {isDownloading && (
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
                              <button
                                type="button"
                                className="model-source-link"
                                title={m.source.ggufUrl}
                                onClick={() => onOpenModelPage(m.id, 'gguf')}
                              >
                                {t('GGUF files')}
                                <ExternalLink size={11} strokeWidth={1.8} />
                              </button>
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
