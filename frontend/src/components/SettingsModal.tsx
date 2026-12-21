import { LegacyImportSettingsRow } from './LegacyImportSettingsRow';
import { platform } from '../platform';
import { useEffect, useState } from 'react';
import { Dialog } from '@base-ui/react/dialog';
import { Select } from '@base-ui/react/select';
import { Switch } from '@base-ui/react/switch';
import { Tabs } from '@base-ui/react/tabs';
import clsx from 'clsx';
import {
  Check,
  ChevronDown,
  Download,
  ExternalLink,
  FolderOpen,
  Trash2,
  Import,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  AUDIO_FORMAT_LABELS,
  formatBytes,
  getModelLabel,
  QUANT_TIER_LABELS,
  type AppSettings,
  type AudioFormat,
  type DownloadProgress,
  type FontSize,
  type ModelInfo,
} from '@sokgi/shared/session';
import type { UpdateStatus } from '../lib/useUpdater';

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
  { label: 'Export transcript', keys: [platform.modifier, 'E'] },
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
  onDownloadModel: (modelId: string, quant?: string) => void;
  onCancelDownload: (modelId: string) => void;
  onDeleteModel: (modelId: string) => void;
  onOpenModelPage: (modelId: string, page: 'original' | 'gguf') => void;
  onImportLocalModel: () => void;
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
  onDownloadModel,
  onCancelDownload,
  onDeleteModel,
  onOpenModelPage,
  onImportLocalModel,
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

  const asrModels = models.filter((m) => !m.isVad);
  const vadModel = models.find((m) => m.isVad);

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className="modal-scrim" />
        <Dialog.Popup className="modal-panel settings-dialog-popup">
          <Dialog.Title className="sr-only">Settings</Dialog.Title>
          <Tabs.Root
            value={tab}
            onValueChange={(v) => setTab(v as SettingsTab)}
          >
            <div className="modal-header">
              <Tabs.List className="segmented-control">
                {(['general', 'audio', 'models', 'shortcuts'] as SettingsTab[]).map(
                  (t) => (
                    <Tabs.Tab
                      key={t}
                      value={t}
                      className="segmented-option"
                    >
                      {t.charAt(0).toUpperCase() + t.slice(1)}
                    </Tabs.Tab>
                  ),
                )}
              </Tabs.List>
              <Dialog.Close className="icon-btn" aria-label="Close settings">
                <X size={16} strokeWidth={1.7} />
              </Dialog.Close>
            </div>

            <div className="modal-body" style={{ maxHeight: '68vh', overflowY: 'auto' }}>
              <Tabs.Panel value="general" className="settings-tab-panel">
                <div className="setting-row">
                  <div>
                    <div className="setting-label">Appearance</div>
                    <div className="setting-hint">
                      Follow system or choose Nord Dark / Light
                    </div>
                  </div>
                  <div className="segmented-control">
                    <button
                      type="button"
                      className={clsx('segmented-option', settings.theme === 'system' && 'is-active')}
                      onClick={() => onUpdateSettings({ theme: 'system' })}
                    >
                      System
                    </button>
                    <button
                      type="button"
                      className={clsx('segmented-option', settings.theme === 'dark' && 'is-active')}
                      onClick={() => onUpdateSettings({ theme: 'dark' })}
                    >
                      Dark
                    </button>
                    <button
                      type="button"
                      className={clsx('segmented-option', settings.theme === 'light' && 'is-active')}
                      onClick={() => onUpdateSettings({ theme: 'light' })}
                    >
                      Light
                    </button>
                  </div>
                </div>

                <div className="setting-row">
                  <div>
                    <div className="setting-label">Transcript text size</div>
                    <div className="setting-hint">Adjust reading comfort</div>
                  </div>
                  <div className="segmented-control">
                    {(['compact', 'default', 'large'] as FontSize[]).map((size) => (
                      <button
                        key={size}
                        type="button"
                        className={clsx('segmented-option', settings.fontSize === size && 'is-active')}
                        onClick={() => onUpdateSettings({ fontSize: size })}
                      >
                        {size.charAt(0).toUpperCase() + size.slice(1)}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="setting-row">
                  <div>
                    <div className="setting-label">Show timestamps</div>
                    <div className="setting-hint">Tabular timecodes beside each line</div>
                  </div>
                  <Switch.Root
                    checked={settings.showTimestamps}
                    onCheckedChange={(checked) =>
                      onUpdateSettings({ showTimestamps: checked })
                    }
                    className="toggle-switch"
                    aria-label="Show timestamps"
                  >
                    <Switch.Thumb className="toggle-knob" />
                  </Switch.Root>
                </div>

                <div className="setting-row">
                  <div>
                    <div className="setting-label">Auto-scroll live transcript</div>
                    <div className="setting-hint">Follow new words while recording</div>
                  </div>
                  <Switch.Root
                    checked={settings.autoScroll}
                    onCheckedChange={(checked) =>
                      onUpdateSettings({ autoScroll: checked })
                    }
                    className="toggle-switch"
                    aria-label="Auto-scroll live transcript"
                  >
                    <Switch.Thumb className="toggle-knob" />
                  </Switch.Root>
                </div>

                <div className="setting-row">
                  <div>
                    <div className="setting-label">Global recording shortcut</div>
                    <div className="setting-hint">
                      Opt-in system-wide toggle (e.g. CommandOrControl+Shift+R)
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    <input
                      className="popover-input"
                      style={{ width: 170 }}
                      placeholder="Off"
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
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                <div className="setting-row">
                  <div>
                    <div className="setting-label">Check for updates automatically</div>
                    <div className="setting-hint">
                      Checks GitHub Releases at launch and once a day
                    </div>
                  </div>
                  <Switch.Root
                    checked={settings.autoCheckUpdates}
                    onCheckedChange={(checked) =>
                      onUpdateSettings({ autoCheckUpdates: checked })
                    }
                    className="toggle-switch"
                    aria-label="Check for updates automatically"
                  >
                    <Switch.Thumb className="toggle-knob" />
                  </Switch.Root>
                </div>

                <div className="setting-row">
                  <div>
                    <div className="setting-label">Software update</div>
                    <div className="setting-hint">
                      {appVersion ? `Sokgi ${appVersion}` : 'Sokgi'}
                      {updateStatus === 'ready' && ' · update ready, restart to finish'}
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
                        ? 'Checking…'
                        : updateStatus === 'downloading'
                          ? 'Downloading…'
                          : updateStatus === 'ready'
                            ? 'Restart to Update'
                            : 'Check Now'}
                    </span>
                  </button>
                </div>

                <div className="setting-row">
                  <div>
                    <div className="setting-label">Local data folder</div>
                    <div className="setting-hint">
                      Database, saved audio, and downloaded GGUF models
                    </div>
                  </div>
                  <button
                    type="button"
                    className="primary-btn"
                    style={{ height: 32 }}
                    onClick={onOpenDataFolder}
                  >
                    <FolderOpen size={14} strokeWidth={1.7} />
                    <span>Open in {platform.fileManager}</span>
                  </button>
                </div>

                <LegacyImportSettingsRow />
              </Tabs.Panel>

              <Tabs.Panel value="audio" className="settings-tab-panel">
                <div className="setting-row">
                  <div>
                    <div className="setting-label">Saved recording format</div>
                    <div className="setting-hint">
                      Format used when saving session audio to disk
                    </div>
                  </div>
                  <Select.Root
                    value={settings.audioFormat}
                    onValueChange={(val) => {
                      if (val) onUpdateSettings({ audioFormat: val as AudioFormat });
                    }}
                  >
                    <Select.Trigger className="ui-select-trigger" style={{ width: 224, flexShrink: 0 }}>
                      <Select.Value>
                        {AUDIO_FORMAT_LABELS[settings.audioFormat]}
                      </Select.Value>
                      <Select.Icon>
                        <ChevronDown size={14} strokeWidth={1.7} />
                      </Select.Icon>
                    </Select.Trigger>
                    <Select.Portal>
                      <Select.Positioner sideOffset={6} className="ui-positioner">
                        <Select.Popup className="ui-popup" style={{ minWidth: 224 }}>
                          {(Object.keys(AUDIO_FORMAT_LABELS) as AudioFormat[]).map(
                            (fmt) => (
                              <Select.Item
                                key={fmt}
                                value={fmt}
                                className="ui-menu-item"
                              >
                                <Select.ItemText>
                                  {AUDIO_FORMAT_LABELS[fmt]}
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

              <Tabs.Panel value="models" className="settings-tab-panel">
                <div className="setting-row">
                  <div>
                    <div className="setting-label">Default model</div>
                    <div className="setting-hint">
                      Used for new live sessions and imported files
                    </div>
                  </div>
                  <Select.Root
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
                      <Select.Positioner sideOffset={6} className="ui-positioner">
                        <Select.Popup className="ui-popup" style={{ minWidth: 248 }}>
                          {asrModels.map((m) => (
                            <Select.Item
                              key={m.id}
                              value={m.id}
                              className="ui-menu-item"
                            >
                              <Select.ItemText>
                                {m.name}
                                {m.installed ? '' : ' (not downloaded)'}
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
                  {asrModels.map((m) => {
                    const dl = downloads[m.id];
                    const isDownloading = dl?.status === 'downloading';
                    const picked =
                      pickedQuant[m.id] ?? m.installedQuant ?? m.quants[0]?.quant;
                    const pickedInfo = m.quants.find((q) => q.quant === picked);
                    const installedInfo = m.quants.find(
                      (q) => q.quant === m.installedQuant,
                    );
                    const switching =
                      m.installed && !!m.installedQuant && picked !== m.installedQuant;
                    return (
                      <div className="model-row" key={m.id}>
                        <div className="model-row-main">
                          <div className="setting-label">
                            {m.name}
                            {m.recommended && (
                              <span className="model-badge">Recommended</span>
                            )}
                          </div>
                          <div className="setting-hint">{m.description}</div>
                          {m.source && (
                            <div className="setting-hint model-source">
                              <span>
                                Based on {m.source.originalModel} · {m.source.license}
                              </span>
                              <button
                                type="button"
                                className="model-source-link"
                                title={m.source.originalUrl}
                                onClick={() => onOpenModelPage(m.id, 'original')}
                              >
                                Model card
                                <ExternalLink size={11} strokeWidth={1.8} />
                              </button>
                              <button
                                type="button"
                                className="model-source-link"
                                title={m.source.ggufUrl}
                                onClick={() => onOpenModelPage(m.id, 'gguf')}
                              >
                                GGUF files
                                <ExternalLink size={11} strokeWidth={1.8} />
                              </button>
                            </div>
                          )}
                          {m.quants.length > 1 && (
                            <div
                              className="segmented-control model-quant-picker"
                              role="radiogroup"
                              aria-label={`${m.name} quality`}
                            >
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
                                  {QUANT_TIER_LABELS[q.tier]} · {formatBytes(q.sizeBytes)}
                                </button>
                              ))}
                            </div>
                          )}
                          <div className="setting-hint">
                            {m.installed && m.installedSizeBytes
                              ? `Installed${
                                  installedInfo && m.quants.length > 1
                                    ? ` · ${QUANT_TIER_LABELS[installedInfo.tier]}`
                                    : ''
                                } (${installedInfo ? `${installedInfo.quant}, ` : ''}${formatBytes(m.installedSizeBytes)})`
                              : pickedInfo
                                ? `${pickedInfo.quant} · ${formatBytes(pickedInfo.sizeBytes)}`
                                : `~${m.approxSizeMb} MB`}
                          </div>
                          {isDownloading && (
                            <div className="import-progress-bar" style={{ marginTop: 6 }}>
                              <div
                                className="import-progress-fill"
                                style={{ width: `${Math.round(dl.percent)}%` }}
                              />
                            </div>
                          )}
                        </div>

                        <div className="model-row-actions">
                          {isDownloading ? (
                            <button
                              type="button"
                              className="dock-pill-btn"
                              onClick={() => onCancelDownload(m.id)}
                            >
                              Cancel ({Math.round(dl.percent)}%)
                            </button>
                          ) : switching && pickedInfo ? (
                            <button
                              type="button"
                              className="primary-btn"
                              style={{ height: 30, fontSize: 12.5 }}
                              title={`Download ${QUANT_TIER_LABELS[pickedInfo.tier]}, then remove the installed file`}
                              onClick={() => onDownloadModel(m.id, pickedInfo.quant)}
                            >
                              <Download size={13} strokeWidth={1.7} />
                              <span>Switch to {QUANT_TIER_LABELS[pickedInfo.tier]}</span>
                            </button>
                          ) : m.installed ? (
                            <button
                              type="button"
                              className="icon-btn popover-item--danger"
                              title="Delete model"
                              onClick={() => onDeleteModel(m.id)}
                            >
                              <Trash2 size={15} strokeWidth={1.65} />
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="primary-btn"
                              style={{ height: 30, fontSize: 12.5 }}
                              onClick={() => onDownloadModel(m.id, picked)}
                            >
                              <Download size={13} strokeWidth={1.7} />
                              <span>Download</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {vadModel && (
                  <div className="setting-row" style={{ paddingTop: 4 }}>
                    <div>
                      <div className="setting-label">{vadModel.name}</div>
                      <div className="setting-hint">
                        {vadModel.installed
                          ? 'Installed — powers pause detection during live recording'
                          : 'Auto-downloads (~1.2 MB) with your first ASR model'}
                      </div>
                    </div>
                  </div>
                )}

                <div className="setting-row" style={{ paddingTop: 6 }}>
                  <span className="setting-hint">
                    Have your own GGUF weights?
                  </span>
                  <button
                    type="button"
                    className="dock-pill-btn"
                    onClick={onImportLocalModel}
                  >
                    <Import size={13} strokeWidth={1.7} />
                    <span>Import local .gguf</span>
                  </button>
                </div>
              </Tabs.Panel>

              <Tabs.Panel value="shortcuts" className="settings-tab-panel">
                <div className="shortcuts-list">
                  {SHORTCUTS.map((item) => (
                    <div className="shortcut-row" key={item.label}>
                      <span className="setting-label">{item.label}</span>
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
