import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Download,
  Loader2,
  Play,
  Plus,
  Repeat,
  Search,
  Sparkles,
  Square,
  Star,
  Volume2,
  X,
} from 'lucide-react';
import {
  AUDIO_LIBRARY_CATEGORIES,
  AUDIO_LIBRARY_ITEMS,
  previewLibraryItem,
  renderLibraryAudioWav,
  setLibraryPreviewVolume,
  stopLibraryPreview,
  type AudioLibraryCategory,
  type AudioLibraryItem,
  type AudioLibraryKind,
} from '../utils/audioLibrary';

const FAVORITES_STORAGE_KEY = 'zedcom_audio_library_favorites_v1';
const AMBIENT_DURATIONS = [10, 20, 30, 45, 60] as const;

const CATEGORY_DOT_CLASS: Record<AudioLibraryCategory, string> = {
  nature: 'bg-sky-400',
  urban_scifi: 'bg-violet-400',
  room_cozy: 'bg-amber-400',
  transitions: 'bg-blue-400',
  risers: 'bg-fuchsia-400',
  impacts: 'bg-[#E5484D]',
  ui_foley: 'bg-emerald-400',
};

interface AudioLibraryPanelProps {
  onAttachSoundtrack: (url: string, label: string) => void;
  onAddSfxCue?: (item: AudioLibraryItem) => void;
  activeSoundtrackLabel?: string;
  defaultAmbientDurationSec?: number;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

function loadFavorites(): string[] {
  try {
    const raw = localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter((id): id is string => typeof id === 'string');
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return [];
}

function formatDurationLabel(sec: number): string {
  if (sec < 1) return `${Math.round(sec * 1000)}ms`;
  if (Number.isInteger(sec)) return `${sec}s`;
  return `${sec.toFixed(1)}s`;
}

export function AudioLibraryPanel({
  onAttachSoundtrack,
  onAddSfxCue,
  activeSoundtrackLabel,
  defaultAmbientDurationSec = 20,
  onNotify,
}: AudioLibraryPanelProps) {
  const [kindFilter, setKindFilter] = useState<'all' | AudioLibraryKind | 'favorites'>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | AudioLibraryCategory>('all');
  const [query, setQuery] = useState('');
  const [ambientDuration, setAmbientDuration] = useState<number>(() => {
    const clamped = Math.max(10, Math.min(60, Math.round(defaultAmbientDurationSec)));
    return AMBIENT_DURATIONS.reduce((best, cur) =>
      Math.abs(cur - clamped) < Math.abs(best - clamped) ? cur : best
    );
  });
  const [volume, setVolume] = useState<number>(0.8);
  const [favorites, setFavorites] = useState<string[]>(loadFavorites);

  const [playingId, setPlayingId] = useState<string | null>(null);
  const [loadingPreviewId, setLoadingPreviewId] = useState<string | null>(null);
  const [renderingActionKey, setRenderingActionKey] = useState<string | null>(null);

  const attachedUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    try {
      localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(favorites));
    } catch {
      // Ignore storage quota errors
    }
  }, [favorites]);

  useEffect(() => {
    setLibraryPreviewVolume(volume);
  }, [volume]);

  useEffect(() => {
    return () => {
      stopLibraryPreview();
    };
  }, []);

  const filteredItems = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return AUDIO_LIBRARY_ITEMS.filter((item) => {
      if (kindFilter === 'favorites' && !favorites.includes(item.id)) return false;
      if ((kindFilter === 'ambient' || kindFilter === 'sfx') && item.kind !== kindFilter) return false;
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (needle) {
        const haystack = `${item.title} ${item.description} ${item.tags.join(' ')} ${item.category}`.toLowerCase();
        if (!haystack.includes(needle)) return false;
      }
      return true;
    });
  }, [kindFilter, categoryFilter, query, favorites]);

  const ambientCount = useMemo(
    () => AUDIO_LIBRARY_ITEMS.filter((item) => item.kind === 'ambient').length,
    []
  );
  const sfxCount = useMemo(
    () => AUDIO_LIBRARY_ITEMS.filter((item) => item.kind === 'sfx').length,
    []
  );

  const toggleFavorite = (id: string) => {
    setFavorites((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleTogglePreview = async (item: AudioLibraryItem) => {
    if (playingId === item.id) {
      stopLibraryPreview();
      setPlayingId(null);
      setLoadingPreviewId(null);
      return;
    }
    setLoadingPreviewId(item.id);
    setPlayingId(null);
    try {
      await previewLibraryItem(item.id, {
        volume,
        durationSec: item.kind === 'ambient' ? ambientDuration : item.defaultDurationSec,
        onEnded: () => {
          setPlayingId((cur) => (cur === item.id ? null : cur));
        },
      });
      setPlayingId(item.id);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not preview audio track.', 'error');
      setPlayingId(null);
    } finally {
      setLoadingPreviewId((cur) => (cur === item.id ? null : cur));
    }
  };

  const handleDownloadWav = async (item: AudioLibraryItem) => {
    const key = `dl:${item.id}`;
    setRenderingActionKey(key);
    try {
      const targetDur = item.kind === 'ambient' ? ambientDuration : item.defaultDurationSec;
      const result = await renderLibraryAudioWav(item.id, targetDur);
      const a = document.createElement('a');
      a.href = result.url;
      a.download = `zedcom-${item.id}-${result.durationSec}s.wav`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(result.url), 1500);
      onNotify(`Downloaded "${item.title}" (${formatDurationLabel(result.durationSec)} stereo WAV).`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not export WAV file.', 'error');
    } finally {
      setRenderingActionKey((cur) => (cur === key ? null : cur));
    }
  };

  const handleAttachToReel = async (item: AudioLibraryItem) => {
    const key = `attach:${item.id}`;
    setRenderingActionKey(key);
    try {
      const result = await renderLibraryAudioWav(item.id, ambientDuration);
      attachedUrlsRef.current.push(result.url);
      const label = `${item.title} (${result.durationSec}s Ambient)`;
      onAttachSoundtrack(result.url, label);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not attach ambient track.', 'error');
    } finally {
      setRenderingActionKey((cur) => (cur === key ? null : cur));
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-white/8 bg-[#11161F] p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              Royalty-Free SFX &amp; Ambient Audio Library
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              {ambientCount} loop-ready ambient beds and {sfxCount} cinematic sound effects synthesized locally at 44.1 kHz stereo WAV—100% copyright-safe for YouTube Shorts, Reels &amp; monetized videos.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 rounded-lg border border-white/10 bg-[#161D28] px-3 py-1.5 text-[11px] text-slate-300">
              <Volume2 className="h-3.5 w-3.5 text-slate-400" />
              <span className="whitespace-nowrap">Preview</span>
              <input
                type="range"
                min={0.1}
                max={1}
                step={0.05}
                value={volume}
                onChange={(e) => setVolume(Number(e.target.value))}
                aria-label="Preview volume"
                className="w-20 accent-[#E5484D]"
              />
              <span className="w-7 text-right font-mono tabular-nums text-white">
                {Math.round(volume * 100)}%
              </span>
            </label>

            <label className="flex items-center gap-2 rounded-lg border border-white/10 bg-[#161D28] px-3 py-1.5 text-[11px] text-slate-300">
              <Repeat className="h-3.5 w-3.5 text-slate-400" />
              <span className="whitespace-nowrap">Ambient Length</span>
              <select
                value={ambientDuration}
                onChange={(e) => setAmbientDuration(Number(e.target.value))}
                className="bg-transparent font-mono text-white focus:outline-none"
              >
                {AMBIENT_DURATIONS.map((sec) => (
                  <option key={sec} value={sec} className="bg-[#161D28]">
                    {sec}s
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'all', label: `All (${AUDIO_LIBRARY_ITEMS.length})` },
                { id: 'ambient', label: `Ambient Tracks (${ambientCount})` },
                { id: 'sfx', label: `Sound Effects (${sfxCount})` },
                { id: 'favorites', label: `Starred (${favorites.length})` },
              ] as const
            ).map((item) => {
              const active = kindFilter === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setKindFilter(item.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#E5484D] text-white'
                      : 'border border-white/8 bg-[#161D28] text-slate-300 hover:border-white/20 hover:text-white'
                  }`}
                >
                  {item.id === 'favorites' && <Star className="h-3 w-3" />}
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search rain, whoosh, boom, cafe..."
              className="w-full rounded-lg border border-white/10 bg-[#18202C] py-1.5 pl-8 pr-8 text-xs text-white placeholder:text-slate-500 focus:border-[#E5484D] focus:outline-none"
            />
            {query && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-white/8 pt-3">
          {AUDIO_LIBRARY_CATEGORIES.map((cat) => {
            const active = categoryFilter === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryFilter(cat.id)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  active
                    ? 'bg-white text-[#0A0D12]'
                    : 'bg-[#161D28] text-slate-400 hover:text-white'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        {activeSoundtrackLabel && (
          <div className="mt-3 flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[11px] text-emerald-200">
            <Check className="h-3.5 w-3.5 shrink-0" />
            <span>
              Currently attached to Studio playback: <strong className="font-semibold">{activeSoundtrackLabel}</strong>
            </span>
          </div>
        )}
      </div>

      {filteredItems.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/12 bg-[#11161F] p-10 text-center">
          <Sparkles className="mx-auto h-6 w-6 text-slate-500" />
          <p className="mt-2 text-sm font-medium text-slate-200">No matching tracks or sound effects</p>
          <p className="mt-1 text-xs text-slate-400">
            Try clearing your search or switching back to All Categories.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setKindFilter('all');
              setCategoryFilter('all');
            }}
            className="mt-4 rounded-lg bg-[#E5484D] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#d53f44]"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid gap-3.5 md:grid-cols-2 xl:grid-cols-3">
          {filteredItems.map((item) => {
            const isPlaying = playingId === item.id;
            const isLoadingPreview = loadingPreviewId === item.id;
            const isDownloading = renderingActionKey === `dl:${item.id}`;
            const isAttaching = renderingActionKey === `attach:${item.id}`;
            const isFav = favorites.includes(item.id);
            const isAttached = Boolean(
              item.kind === 'ambient' &&
                activeSoundtrackLabel &&
                activeSoundtrackLabel.startsWith(item.title)
            );
            const displayDur =
              item.kind === 'ambient' ? `${ambientDuration}s` : formatDurationLabel(item.defaultDurationSec);
            const categoryLabel =
              AUDIO_LIBRARY_CATEGORIES.find((c) => c.id === item.category)?.label || item.category;

            return (
              <div
                key={item.id}
                className={`flex flex-col justify-between rounded-xl border p-4 transition-colors ${
                  isPlaying
                    ? 'border-[#E5484D] bg-[#E5484D]/[0.07]'
                    : 'border-white/8 bg-[#11161F] hover:border-white/16'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${CATEGORY_DOT_CLASS[item.category]}`}
                        />
                        <h3 className="truncate text-sm font-semibold text-white">{item.title}</h3>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px] font-mono text-slate-400">
                        <span className="uppercase tracking-wide text-slate-300">
                          {item.kind === 'ambient' ? 'Ambient Bed' : 'SFX Cue'}
                        </span>
                        <span>·</span>
                        <span>{categoryLabel}</span>
                        <span>·</span>
                        <span className="tabular-nums text-slate-200">{displayDur}</span>
                        {item.loopable && (
                          <>
                            <span>·</span>
                            <span className="inline-flex items-center gap-0.5 text-emerald-300">
                              <Repeat className="h-2.5 w-2.5" />
                              Loop
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleFavorite(item.id)}
                      aria-label={isFav ? `Remove ${item.title} from starred` : `Star ${item.title}`}
                      className={`rounded-md p-1.5 transition-colors ${
                        isFav
                          ? 'text-amber-300 hover:bg-amber-400/10'
                          : 'text-slate-500 hover:bg-white/[0.06] hover:text-slate-200'
                      }`}
                    >
                      <Star className={`h-3.5 w-3.5 ${isFav ? 'fill-current' : ''}`} />
                    </button>
                  </div>

                  <p className="mt-2.5 text-xs leading-relaxed text-slate-400">{item.description}</p>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleTogglePreview(item)}
                    disabled={isLoadingPreview}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                      isPlaying
                        ? 'bg-[#E5484D] text-white hover:bg-[#d53f44]'
                        : 'bg-[#1C2432] text-white hover:bg-[#263144]'
                    }`}
                  >
                    {isLoadingPreview ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : isPlaying ? (
                      <Square className="h-3 w-3 fill-current" />
                    ) : (
                      <Play className="h-3 w-3 fill-current" />
                    )}
                    {isLoadingPreview ? 'Loading...' : isPlaying ? 'Stop' : 'Preview'}
                  </button>

                  {item.kind === 'ambient' && (
                    <button
                      type="button"
                      onClick={() => void handleAttachToReel(item)}
                      disabled={isAttaching}
                      className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                        isAttached
                          ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-500/35'
                          : 'bg-white text-[#0A0D12] hover:bg-slate-200'
                      }`}
                    >
                      {isAttaching ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Check className="h-3.5 w-3.5" />
                      )}
                      {isAttaching ? 'Rendering...' : isAttached ? 'Attached' : 'Attach to Reel'}
                    </button>
                  )}

                  {item.kind === 'sfx' && onAddSfxCue && (
                    <button
                      type="button"
                      onClick={() => onAddSfxCue(item)}
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0A0D12] hover:bg-slate-200 transition-colors whitespace-nowrap"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Mix
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleDownloadWav(item)}
                    disabled={isDownloading}
                    aria-label={`Download ${item.title} as WAV`}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/12 bg-[#161D28] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#222C3B] disabled:opacity-60 transition-colors ${
                      item.kind === 'sfx' && !onAddSfxCue ? 'flex-1' : ''
                    }`}
                  >
                    {isDownloading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Download className="h-3.5 w-3.5" />
                    )}
                    WAV
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
