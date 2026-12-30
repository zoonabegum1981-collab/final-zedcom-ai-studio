import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Download,
  Loader2,
  Play,
  Plus,
  Radio,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  Zap,
} from 'lucide-react';
import {
  AUDIO_LIBRARY_ITEMS,
  CINEMATIC_SFX_COMBOS,
  renderSfxCueMixWav,
  stopAllSoundboardSfx,
  triggerLiveSoundboardSfx,
  type AudioLibraryCategory,
  type AudioLibraryItem,
} from '../utils/audioLibrary';
import type { ReelProject, ReelSfxCue } from '../types/studio';

const SFX_KEY_MAP = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', 'Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'];

const PAD_GROUPS: Array<{ id: 'all' | 'transitions' | 'risers' | 'impacts' | 'ui_foley'; label: string }> = [
  { id: 'all', label: 'All Pads' },
  { id: 'transitions', label: 'Whooshes' },
  { id: 'risers', label: 'Risers' },
  { id: 'impacts', label: 'Impacts' },
  { id: 'ui_foley', label: 'UI & Foley' },
];

const CATEGORY_META: Partial<Record<AudioLibraryCategory, { badge: string; bar: string; ring: string }>> = {
  transitions: { badge: 'text-sky-300', bar: 'bg-sky-400', ring: 'border-sky-400/70 bg-sky-500/15' },
  risers: { badge: 'text-fuchsia-300', bar: 'bg-fuchsia-400', ring: 'border-fuchsia-400/70 bg-fuchsia-500/15' },
  impacts: { badge: 'text-rose-300', bar: 'bg-[#E5484D]', ring: 'border-[#E5484D] bg-[#E5484D]/18' },
  ui_foley: { badge: 'text-emerald-300', bar: 'bg-emerald-400', ring: 'border-emerald-400/70 bg-emerald-500/15' },
};

interface SfxSoundboardPanelProps {
  activeReel: ReelProject;
  onUpdateReel: (updated: ReelProject) => void;
  onAttachSoundtrack: (url: string, label: string) => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

function formatSec(sec: number): string {
  if (sec < 1) return `${Math.round(sec * 1000)}ms`;
  return `${sec.toFixed(sec < 10 ? 1 : 0)}s`;
}

export function SfxSoundboardPanel({
  activeReel,
  onUpdateReel,
  onAttachSoundtrack,
  onNotify,
}: SfxSoundboardPanelProps) {
  const sfxItems = useMemo(
    () => AUDIO_LIBRARY_ITEMS.filter((item) => item.kind === 'sfx'),
    []
  );

  const [groupFilter, setGroupFilter] = useState<'all' | 'transitions' | 'risers' | 'impacts' | 'ui_foley'>('all');
  const [masterVolume, setMasterVolume] = useState<number>(0.85);
  const [insertTimeSec, setInsertTimeSec] = useState<number>(0);
  const [activePads, setActivePads] = useState<Record<string, number>>({});
  const [keyboardArmed, setKeyboardArmed] = useState<boolean>(true);
  const [playingMix, setPlayingMix] = useState<boolean>(false);
  const [playheadSec, setPlayheadSec] = useState<number>(0);
  const [exportingMix, setExportingMix] = useState<boolean>(false);
  const [attachingStem, setAttachingStem] = useState<boolean>(false);

  const mixRafRef = useRef<number | null>(null);
  const mixStartPerfRef = useRef<number>(0);
  const firedCueIdsRef = useRef<Set<string>>(new Set());

  const reelDuration = Math.max(4, Math.min(180, Math.round(activeReel.durationSec || 24)));
  const cues = useMemo(
    () => [...(activeReel.sfxCues || [])].sort((a, b) => a.timeSec - b.timeSec),
    [activeReel.sfxCues]
  );

  const filteredPads = useMemo(
    () => (groupFilter === 'all' ? sfxItems : sfxItems.filter((item) => item.category === groupFilter)),
    [groupFilter, sfxItems]
  );

  const updateCues = useCallback(
    (nextCues: ReelSfxCue[]) => {
      onUpdateReel({
        ...activeReel,
        sfxCues: [...nextCues].sort((a, b) => a.timeSec - b.timeSec),
      });
    },
    [activeReel, onUpdateReel]
  );

  const firePad = useCallback(
    (item: AudioLibraryItem, volumeOverride?: number) => {
      const vol = Math.max(0, Math.min(1, volumeOverride ?? masterVolume));
      const stamp = Date.now() + Math.random();
      setActivePads((prev) => ({ ...prev, [item.id]: stamp }));
      void triggerLiveSoundboardSfx(item.id, vol, () => {
        setActivePads((prev) => {
          if (prev[item.id] !== stamp) return prev;
          const next = { ...prev };
          delete next[item.id];
          return next;
        });
      });
      // Safety flash reset so ultra-short UI sounds still show crisp pad feedback
      window.setTimeout(() => {
        setActivePads((prev) => {
          if (prev[item.id] !== stamp) return prev;
          const next = { ...prev };
          delete next[item.id];
          return next;
        });
      }, Math.max(220, Math.min(1400, item.defaultDurationSec * 1000)));
    },
    [masterVolume]
  );

  const addCueToReel = useCallback(
    (item: AudioLibraryItem, atSec?: number, vol?: number) => {
      const targetTime = Number(
        Math.max(0, Math.min(reelDuration - 0.1, atSec ?? insertTimeSec)).toFixed(2)
      );
      const cue: ReelSfxCue = {
        id: `cue-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        sfxId: item.id,
        label: item.title,
        timeSec: targetTime,
        volume: Number((vol ?? masterVolume).toFixed(2)),
        color: item.accentColor,
      };
      updateCues([...(activeReel.sfxCues || []), cue]);
      onNotify(`Added "${item.title}" at ${targetTime.toFixed(1)}s in ${activeReel.title}.`, 'success');
    },
    [activeReel.sfxCues, activeReel.title, insertTimeSec, masterVolume, onNotify, reelDuration, updateCues]
  );

  const addComboToReel = (comboId: string) => {
    const combo = CINEMATIC_SFX_COMBOS.find((c) => c.id === comboId);
    if (!combo) return;
    const baseTime = Math.max(0, Math.min(reelDuration - 1, insertTimeSec));
    const added: ReelSfxCue[] = [];
    for (const part of combo.cues) {
      const item = sfxItems.find((s) => s.id === part.sfxId);
      if (!item) continue;
      added.push({
        id: `cue-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        sfxId: item.id,
        label: item.title,
        timeSec: Number(Math.max(0, Math.min(reelDuration - 0.1, baseTime + part.offsetSec)).toFixed(2)),
        volume: Number(Math.min(1, part.volume * masterVolume / 0.85).toFixed(2)),
        color: item.accentColor,
      });
    }
    if (added.length > 0) {
      updateCues([...(activeReel.sfxCues || []), ...added]);
      onNotify(`Dropped "${combo.label}" (${added.length} SFX cues) starting at ${baseTime.toFixed(1)}s.`, 'success');
    }
  };

  const stopMixPreview = useCallback(() => {
    if (mixRafRef.current !== null) {
      cancelAnimationFrame(mixRafRef.current);
      mixRafRef.current = null;
    }
    stopAllSoundboardSfx();
    firedCueIdsRef.current.clear();
    setPlayingMix(false);
    setPlayheadSec(0);
  }, []);

  const toggleMixPreview = () => {
    if (playingMix) {
      stopMixPreview();
      return;
    }
    if (cues.length === 0) {
      onNotify('Add at least one SFX cue to preview the mix.', 'info');
      return;
    }
    stopMixPreview();
    firedCueIdsRef.current.clear();
    mixStartPerfRef.current = performance.now();
    setPlayingMix(true);

    const tick = () => {
      const elapsed = (performance.now() - mixStartPerfRef.current) / 1000;
      setPlayheadSec(Math.min(reelDuration, elapsed));
      for (const cue of cues) {
        if (!firedCueIdsRef.current.has(cue.id) && elapsed >= cue.timeSec) {
          firedCueIdsRef.current.add(cue.id);
          const item = sfxItems.find((s) => s.id === cue.sfxId);
          if (item) firePad(item, cue.volume);
        }
      }
      if (elapsed >= reelDuration) {
        mixRafRef.current = null;
        setPlayingMix(false);
        setPlayheadSec(0);
        return;
      }
      mixRafRef.current = requestAnimationFrame(tick);
    };
    mixRafRef.current = requestAnimationFrame(tick);
  };

  // Stop active mix cleanly when unmounting
  useEffect(() => {
    return () => {
      if (mixRafRef.current !== null) cancelAnimationFrame(mixRafRef.current);
      stopAllSoundboardSfx();
    };
  }, []);

  // Optional keyboard pad triggering (1-9, 0, Q-P) when not typing inside inputs
  useEffect(() => {
    if (!keyboardArmed) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) {
        return;
      }
      const key = e.key.toUpperCase();
      const idx = SFX_KEY_MAP.indexOf(key);
      if (idx === -1) return;
      const item = sfxItems[idx];
      if (!item) return;
      e.preventDefault();
      firePad(item);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [firePad, keyboardArmed, sfxItems]);

  const handleExportMixWav = async () => {
    if (cues.length === 0) return;
    setExportingMix(true);
    try {
      const result = await renderSfxCueMixWav(cues, reelDuration);
      const a = document.createElement('a');
      a.href = result.url;
      a.download = `zedcom-sfx-mix-${Math.round(result.durationSec)}s.wav`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(result.url), 1500);
      onNotify(`Exported stereo SFX mix stem (${result.durationSec.toFixed(1)}s WAV).`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not render SFX mix.', 'error');
    } finally {
      setExportingMix(false);
    }
  };

  const handleAttachMixAsTrack = async () => {
    if (cues.length === 0) return;
    setAttachingStem(true);
    try {
      const result = await renderSfxCueMixWav(cues, reelDuration);
      onAttachSoundtrack(result.url, `SFX Mix Stem (${cues.length} cues · ${result.durationSec.toFixed(0)}s)`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not attach SFX mix stem.', 'error');
    } finally {
      setAttachingStem(false);
    }
  };

  const handleUpdateCue = (cueId: string, patch: Partial<Pick<ReelSfxCue, 'timeSec' | 'volume'>>) => {
    updateCues(
      (activeReel.sfxCues || []).map((c) => (c.id === cueId ? { ...c, ...patch } : c))
    );
  };

  const handleDeleteCue = (cueId: string) => {
    updateCues((activeReel.sfxCues || []).filter((c) => c.id !== cueId));
  };

  return (
    <div className="space-y-5">
      {/* Top Soundboard Header & Controls */}
      <div className="rounded-xl border border-white/8 bg-[#11161F] p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-2 font-display text-base font-semibold text-white">
              <Radio className="h-4 w-4 text-[#E5484D]" />
              Cinematic SFX Soundboard &amp; Reel Mixer
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Tap pads or press keys <span className="font-mono text-slate-300">1–0 / Q–P</span> to audition layered whooshes, risers, and impacts live. Cues you add play in real time and bake directly into exported 3D reels.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <label className="flex items-center gap-2 rounded-lg border border-white/10 bg-[#161D28] px-3 py-1.5 text-[11px] text-slate-300">
              <Volume2 className="h-3.5 w-3.5 text-slate-400" />
              <span>Gain</span>
              <input
                type="range"
                min={0.15}
                max={1}
                step={0.05}
                value={masterVolume}
                onChange={(e) => setMasterVolume(Number(e.target.value))}
                aria-label="Soundboard master volume"
                className="w-20 accent-[#E5484D]"
              />
              <span className="w-8 text-right font-mono tabular-nums text-white">
                {Math.round(masterVolume * 100)}%
              </span>
            </label>

            <label className="flex items-center gap-2 rounded-lg border border-white/10 bg-[#161D28] px-3 py-1.5 text-[11px] text-slate-300">
              <span className="whitespace-nowrap">Drop at</span>
              <input
                type="number"
                min={0}
                max={reelDuration}
                step={0.1}
                value={insertTimeSec}
                onChange={(e) =>
                  setInsertTimeSec(Math.max(0, Math.min(reelDuration, Number(e.target.value) || 0)))
                }
                aria-label="Cue insertion time in seconds"
                className="w-14 bg-transparent text-right font-mono tabular-nums text-white focus:outline-none"
              />
              <span className="font-mono text-slate-500">s</span>
            </label>

            <button
              type="button"
              onClick={() => setKeyboardArmed((v) => !v)}
              className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                keyboardArmed
                  ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-200'
                  : 'border-white/10 bg-[#161D28] text-slate-400 hover:text-white'
              }`}
            >
              Keys {keyboardArmed ? 'On' : 'Off'}
            </button>

            <button
              type="button"
              onClick={() => {
                stopMixPreview();
                setActivePads({});
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-[#161D28] px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-[#222C3B]"
            >
              <Square className="h-3 w-3 fill-current" />
              Stop All
            </button>
          </div>
        </div>

        {/* Category filter & One-Click Cinematic Combos */}
        <div className="mt-4 flex flex-col gap-3 border-t border-white/8 pt-3.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {PAD_GROUPS.map((grp) => {
              const active = groupFilter === grp.id;
              return (
                <button
                  key={grp.id}
                  type="button"
                  onClick={() => setGroupFilter(grp.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#E5484D] text-white'
                      : 'border border-white/8 bg-[#161D28] text-slate-300 hover:border-white/20 hover:text-white'
                  }`}
                >
                  {grp.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 inline-flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider text-slate-400">
              <Zap className="h-3 w-3 text-amber-300" />
              Combos
            </span>
            {CINEMATIC_SFX_COMBOS.map((combo) => (
              <button
                key={combo.id}
                type="button"
                title={combo.description}
                onClick={() => addComboToReel(combo.id)}
                className="rounded-md border border-white/10 bg-[#18202C] px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:border-[#E5484D]/50 hover:bg-[#E5484D]/10 hover:text-white transition-colors"
              >
                + {combo.label}
              </button>
            ))}
          </div>
        </div>

        {/* Tactile Polyphonic Pad Grid */}
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {filteredPads.map((item) => {
            const globalIdx = sfxItems.findIndex((s) => s.id === item.id);
            const hotkey = SFX_KEY_MAP[globalIdx] || '';
            const isActive = Boolean(activePads[item.id]);
            const meta = CATEGORY_META[item.category] || {
              badge: 'text-slate-300',
              bar: 'bg-slate-400',
              ring: 'border-[#E5484D] bg-[#E5484D]/15',
            };
            const cueCountOnReel = cues.filter((c) => c.sfxId === item.id).length;

            return (
              <div
                key={item.id}
                className={`group flex flex-col justify-between rounded-xl border p-3 transition-all ${
                  isActive
                    ? `${meta.ring} scale-[0.985] shadow-lg`
                    : 'border-white/8 bg-[#161D28] hover:border-white/22 hover:bg-[#1B2433]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => firePad(item)}
                  className="flex flex-1 flex-col text-left focus:outline-none"
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className={`h-2 w-2 rounded-full ${meta.bar} ${isActive ? 'scale-125' : ''} transition-transform`} />
                    <div className="flex items-center gap-1">
                      {cueCountOnReel > 0 && (
                        <span className="font-mono text-[10px] text-emerald-300 tabular-nums">
                          ×{cueCountOnReel}
                        </span>
                      )}
                      {hotkey && (
                        <kbd className="rounded border border-white/15 bg-[#0D121A] px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                          {hotkey}
                        </kbd>
                      )}
                    </div>
                  </div>
                  <div className="mt-2.5 text-xs font-semibold leading-snug text-white">
                    {item.title}
                  </div>
                  <div className={`mt-1 flex items-center gap-1.5 font-mono text-[10px] ${meta.badge}`}>
                    <span className="uppercase">{item.category === 'transitions' ? 'Whoosh' : item.category === 'risers' ? 'Riser' : item.category === 'impacts' ? 'Impact' : 'Foley'}</span>
                    <span className="text-slate-600">·</span>
                    <span className="text-slate-300 tabular-nums">{formatSec(item.defaultDurationSec)}</span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => addCueToReel(item)}
                  className="mt-3 inline-flex w-full items-center justify-center gap-1 rounded-md border border-white/10 bg-[#0D121A]/80 px-2 py-1 text-[11px] font-medium text-slate-200 hover:border-[#E5484D]/60 hover:bg-[#E5484D] hover:text-white transition-colors"
                >
                  <Plus className="h-3 w-3" />
                  Cue at {insertTimeSec.toFixed(1)}s
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Active 3D Reel SFX Mix Timeline */}
      <div className="rounded-xl border border-white/8 bg-[#11161F] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-white">
              Reel SFX Mix Timeline · <span className="text-slate-300">{activeReel.title}</span>
            </h3>
            <p className="mt-0.5 text-[11px] text-slate-400">
              {cues.length} {cues.length === 1 ? 'cue' : 'cues'} synced across {reelDuration}s — automatically triggers during 3D Studio playback and WebM video export.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={toggleMixPreview}
              disabled={cues.length === 0}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-45 ${
                playingMix
                  ? 'bg-[#E5484D] text-white hover:bg-[#d53f44]'
                  : 'bg-white text-[#0A0D12] hover:bg-slate-200'
              }`}
            >
              {playingMix ? <Square className="h-3 w-3 fill-current" /> : <Play className="h-3 w-3 fill-current" />}
              {playingMix ? 'Stop Preview' : 'Play Mix'}
            </button>

            <button
              type="button"
              onClick={() => void handleAttachMixAsTrack()}
              disabled={cues.length === 0 || attachingStem}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-[#161D28] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#222C3B] disabled:opacity-45"
            >
              {attachingStem ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
              Attach Stem
            </button>

            <button
              type="button"
              onClick={() => void handleExportMixWav()}
              disabled={cues.length === 0 || exportingMix}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-[#161D28] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#222C3B] disabled:opacity-45"
            >
              {exportingMix ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
              Mix WAV
            </button>

            {cues.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  stopMixPreview();
                  updateCues([]);
                  onNotify('Cleared all SFX cues from this reel.', 'info');
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1.5 text-xs font-medium text-red-200 hover:bg-red-500/20"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear
              </button>
            )}
          </div>
        </div>

        {/* Visual Timeline Track */}
        <div
          className="relative mt-4 h-12 cursor-pointer overflow-hidden rounded-lg border border-white/10 bg-[#0A0D12]"
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
            setInsertTimeSec(Number((ratio * reelDuration).toFixed(1)));
          }}
          title="Click anywhere on the timeline to move the cue insertion marker"
        >
          {/* Second ticks */}
          {[0.25, 0.5, 0.75].map((pct) => (
            <div
              key={pct}
              className="pointer-events-none absolute bottom-0 top-0 w-px bg-white/8"
              style={{ left: `${pct * 100}%` }}
            />
          ))}

          {/* Cue markers */}
          {cues.map((cue) => {
            const item = sfxItems.find((s) => s.id === cue.sfxId);
            const leftPct = Math.max(0, Math.min(99, (cue.timeSec / reelDuration) * 100));
            const widthPct = Math.max(
              1.6,
              Math.min(100 - leftPct, (((item?.defaultDurationSec || 0.8) / reelDuration) * 100))
            );
            return (
              <div
                key={cue.id}
                onClick={(e) => {
                  e.stopPropagation();
                  if (item) firePad(item, cue.volume);
                }}
                title={`${cue.label} @ ${cue.timeSec.toFixed(1)}s (${Math.round(cue.volume * 100)}%)`}
                className="absolute top-2 bottom-2 rounded-sm opacity-85 hover:opacity-100 transition-opacity"
                style={{
                  left: `${leftPct}%`,
                  width: `${widthPct}%`,
                  backgroundColor: cue.color || item?.accentColor || '#E5484D',
                }}
              />
            );
          })}

          {/* Drop target cursor */}
          <div
            className="pointer-events-none absolute bottom-0 top-0 w-0.5 bg-amber-300/80"
            style={{ left: `${Math.max(0, Math.min(100, (insertTimeSec / reelDuration) * 100))}%` }}
          />

          {/* Live playback playhead */}
          {playingMix && (
            <div
              className="pointer-events-none absolute bottom-0 top-0 w-0.5 bg-white shadow-[0_0_8px_#fff]"
              style={{ left: `${Math.max(0, Math.min(100, (playheadSec / reelDuration) * 100))}%` }}
            />
          )}

          <div className="pointer-events-none absolute bottom-1 left-2 font-mono text-[9px] text-slate-500">0s</div>
          <div className="pointer-events-none absolute bottom-1 right-2 font-mono text-[9px] text-slate-500">
            {reelDuration}s
          </div>
        </div>

        {/* Cue Rows */}
        {cues.length === 0 ? (
          <div className="mt-4 rounded-lg border border-dashed border-white/12 bg-[#0D121A] p-6 text-center">
            <Sparkles className="mx-auto h-5 w-5 text-slate-500" />
            <p className="mt-2 text-xs font-medium text-slate-300">No SFX cues mixed into this reel yet</p>
            <p className="mt-1 text-[11px] text-slate-500">
              Click <strong className="text-slate-300">+ Cue</strong> on any soundboard pad or pick a one-click <strong className="text-slate-300">Combo</strong> above to layer whooshes, risers, and impacts.
            </p>
          </div>
        ) : (
          <div className="mt-4 space-y-2 max-h-72 overflow-y-auto pr-1">
            {cues.map((cue) => {
              const item = sfxItems.find((s) => s.id === cue.sfxId);
              return (
                <div
                  key={cue.id}
                  className="flex flex-wrap items-center gap-3 rounded-lg border border-white/8 bg-[#161D28] px-3 py-2 text-xs"
                >
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: cue.color || item?.accentColor || '#E5484D' }}
                  />
                  <span className="min-w-[140px] flex-1 truncate font-medium text-white">
                    {cue.label}
                  </span>

                  <label className="flex items-center gap-1.5 text-[11px] text-slate-400">
                    <span>At</span>
                    <input
                      type="number"
                      min={0}
                      max={reelDuration}
                      step={0.1}
                      value={cue.timeSec}
                      onChange={(e) =>
                        handleUpdateCue(cue.id, {
                          timeSec: Number(
                            Math.max(0, Math.min(reelDuration - 0.1, Number(e.target.value) || 0)).toFixed(2)
                          ),
                        })
                      }
                      aria-label={`Time for ${cue.label}`}
                      className="w-16 rounded border border-white/10 bg-[#0D121A] px-1.5 py-0.5 text-right font-mono tabular-nums text-white focus:border-[#E5484D] focus:outline-none"
                    />
                    <span className="font-mono">s</span>
                  </label>

                  <label className="flex items-center gap-1.5 text-[11px] text-slate-400">
                    <Volume2 className="h-3 w-3" />
                    <input
                      type="range"
                      min={0.1}
                      max={1}
                      step={0.05}
                      value={cue.volume}
                      onChange={(e) => handleUpdateCue(cue.id, { volume: Number(e.target.value) })}
                      aria-label={`Volume for ${cue.label}`}
                      className="w-20 accent-[#E5484D]"
                    />
                    <span className="w-8 text-right font-mono tabular-nums text-slate-200">
                      {Math.round(cue.volume * 100)}%
                    </span>
                  </label>

                  <button
                    type="button"
                    onClick={() => item && firePad(item, cue.volume)}
                    aria-label={`Preview ${cue.label}`}
                    className="rounded-md bg-[#222C3B] p-1.5 text-slate-200 hover:bg-[#2F3C50]"
                  >
                    <Play className="h-3 w-3 fill-current" />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDeleteCue(cue.id)}
                    aria-label={`Remove ${cue.label}`}
                    className="rounded-md p-1.5 text-slate-500 hover:bg-red-500/15 hover:text-red-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
