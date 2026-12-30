import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Flame,
  Pin,
  Play,
  Plus,
  SlidersHorizontal,
  Square,
  Trash2,
  TrendingUp,
  Volume2,
  Wind,
  Zap,
} from 'lucide-react';
import {
  AUDIO_LIBRARY_ITEMS,
  stopAllSoundboardSfx,
  triggerLiveSoundboardSfx,
  type AudioLibraryCategory,
  type AudioLibraryItem,
} from '../utils/audioLibrary';
import { formatTimecode } from '../utils/studioLogic';
import type { ReelSfxCue } from '../types/studio';

interface QuickTriggerPad {
  sfxId: string;
  shortLabel: string;
  kind: 'riser' | 'impact';
  accent: string;
}

const QUICK_TRIGGER_PADS: QuickTriggerPad[] = [
  // Row 1 — Risers & Builds
  { sfxId: 'sfx_reverse_riser', shortLabel: 'Rev Riser', kind: 'riser', accent: '#C084FC' },
  { sfxId: 'sfx_bass_riser', shortLabel: 'Sub Riser', kind: 'riser', accent: '#A855F7' },
  { sfxId: 'sfx_choral_riser', shortLabel: 'Shimmer', kind: 'riser', accent: '#EC4899' },
  // Row 2 — Impacts & Hits
  { sfxId: 'sfx_braam_impact', shortLabel: 'Braam', kind: 'impact', accent: '#E5484D' },
  { sfxId: 'sfx_sub_boom', shortLabel: 'Sub Boom', kind: 'impact', accent: '#FB7185' },
  { sfxId: 'sfx_bass_drop_hit', shortLabel: 'Drop Hit', kind: 'impact', accent: '#F43F5E' },
];

const EXPANDED_TABS: Array<{ id: Extract<AudioLibraryCategory, 'impacts' | 'risers' | 'transitions'>; label: string }> = [
  { id: 'impacts', label: 'Impacts' },
  { id: 'risers', label: 'Risers' },
  { id: 'transitions', label: 'Whooshes' },
];

export interface TimelineSfxTriggerBarProps {
  cues: ReelSfxCue[];
  durationSec: number;
  currentTimeSec: number;
  muted: boolean;
  onUpdateCues: (nextCues: ReelSfxCue[]) => void;
  onSeek: (timeSec: number) => void;
  onNotify?: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

function makeCueId(): string {
  return `sfx_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function shortCueLabel(item: AudioLibraryItem): string {
  return (
    item.title
      .replace(/\b(Cinematic|Reverse|Heavy|Deep|Epic|Trailer|Hyper|Fast|Distant|Modern)\b/gi, '')
      .replace(/\s+/g, ' ')
      .trim() || item.title
  );
}

function clampTime(val: number, maxDur: number): number {
  return Math.round(Math.max(0, Math.min(maxDur, val)) * 10) / 10;
}

export function TimelineSfxTriggerBar({
  cues,
  durationSec,
  currentTimeSec,
  muted,
  onUpdateCues,
  onSeek,
  onNotify,
}: TimelineSfxTriggerBarProps) {
  const [expanded, setExpanded] = useState(false);
  const [pinOnClick, setPinOnClick] = useState(false);
  const [activeTab, setActiveTab] = useState<'impacts' | 'risers' | 'transitions'>('impacts');
  const [triggerVolume, setTriggerVolume] = useState(0.85);
  const [selectedCueId, setSelectedCueId] = useState<string | null>(null);
  const [draggingCueId, setDraggingCueId] = useState<string | null>(null);
  const [dragPreviewSec, setDragPreviewSec] = useState<number | null>(null);
  const [flashingIds, setFlashingIds] = useState<Record<string, boolean>>({});

  const flashTimersRef = useRef<Map<string, number>>(new Map());
  const trackRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    cueId: string;
    startX: number;
    moved: boolean;
    lastSec: number;
  } | null>(null);

  const safeDuration = Math.max(1, durationSec);
  const playheadPct = Math.max(0, Math.min(100, (currentTimeSec / safeDuration) * 100));

  const sortedCues = useMemo(
    () => [...cues].sort((a, b) => a.timeSec - b.timeSec),
    [cues]
  );

  const selectedCue = useMemo(
    () => (selectedCueId ? cues.find((c) => c.id === selectedCueId) || null : null),
    [cues, selectedCueId]
  );

  const itemById = useMemo(() => {
    const map = new Map<string, AudioLibraryItem>();
    for (const item of AUDIO_LIBRARY_ITEMS) {
      map.set(item.id, item);
    }
    return map;
  }, []);

  const libraryRows = useMemo(
    () => AUDIO_LIBRARY_ITEMS.filter((item) => item.kind === 'sfx' && item.category === activeTab),
    [activeTab]
  );

  useEffect(() => {
    if (selectedCueId && !cues.some((c) => c.id === selectedCueId)) {
      setSelectedCueId(null);
    }
  }, [cues, selectedCueId]);

  useEffect(() => {
    const timers = flashTimersRef.current;
    return () => {
      timers.forEach((timerId) => window.clearTimeout(timerId));
      timers.clear();
    };
  }, []);

  const flashPad = (sfxId: string, durationMs = 420) => {
    setFlashingIds((prev) => ({ ...prev, [sfxId]: true }));
    const existing = flashTimersRef.current.get(sfxId);
    if (existing !== undefined) {
      window.clearTimeout(existing);
    }
    const nextTimer = window.setTimeout(() => {
      setFlashingIds((prev) => {
        if (!prev[sfxId]) return prev;
        const copy = { ...prev };
        delete copy[sfxId];
        return copy;
      });
      flashTimersRef.current.delete(sfxId);
    }, durationMs);
    flashTimersRef.current.set(sfxId, nextTimer);
  };

  const auditionSfx = (
    sfxId: string,
    volume = triggerVolume,
    envelope?: { fadeInSec?: number; fadeOutSec?: number }
  ) => {
    flashPad(sfxId);
    void triggerLiveSoundboardSfx(sfxId, volume, undefined, envelope);
  };

  const updateCue = (cueId: string, patch: Partial<ReelSfxCue>) => {
    const nextCues = cues
      .map((cue) => (cue.id === cueId ? { ...cue, ...patch } : cue))
      .sort((a, b) => a.timeSec - b.timeSec);
    onUpdateCues(nextCues);
  };

  const pinCueAtPlayhead = (sfxId: string, labelOverride?: string) => {
    const item = itemById.get(sfxId);
    if (!item) return;
    const pinnedTime = clampTime(currentTimeSec, safeDuration);
    const newCue: ReelSfxCue = {
      id: makeCueId(),
      sfxId: item.id,
      label: labelOverride || shortCueLabel(item),
      timeSec: pinnedTime,
      volume: Math.round(triggerVolume * 100) / 100,
      fadeInSec: 0,
      fadeOutSec: 0,
      color: item.accentColor,
    };
    const nextCues = [...cues, newCue].sort((a, b) => a.timeSec - b.timeSec);
    onUpdateCues(nextCues);
    setSelectedCueId(newCue.id);
    onNotify?.(
      muted
        ? `Pinned ${newCue.label} at ${formatTimecode(pinnedTime)} (unmute mixer to hear in reel)`
        : `Pinned ${newCue.label} at ${formatTimecode(pinnedTime)}`,
      muted ? 'info' : 'success'
    );
  };

  const handleQuickPadClick = (pad: QuickTriggerPad) => {
    auditionSfx(pad.sfxId);
    if (pinOnClick) {
      pinCueAtPlayhead(pad.sfxId, pad.shortLabel);
    }
  };

  const handleRemoveCue = (cueId: string) => {
    onUpdateCues(cues.filter((cue) => cue.id !== cueId));
    if (selectedCueId === cueId) setSelectedCueId(null);
  };

  const handleClearCues = () => {
    if (cues.length === 0) return;
    onUpdateCues([]);
    setSelectedCueId(null);
    onNotify?.('Cleared pinned SFX cues from timeline', 'info');
  };

  const clientXToTime = (clientX: number): number => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return 0;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return clampTime(ratio * safeDuration, safeDuration);
  };

  const handleTrackClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (draggingCueId) return;
    const target = e.target as HTMLElement;
    if (target.closest('[data-sfx-pin]')) return;
    onSeek(clientXToTime(e.clientX));
  };

  const handlePinPointerDown = (
    e: ReactPointerEvent<HTMLButtonElement>,
    cue: ReelSfxCue
  ) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setSelectedCueId(cue.id);
    setDraggingCueId(cue.id);
    setDragPreviewSec(cue.timeSec);
    dragStateRef.current = {
      cueId: cue.id,
      startX: e.clientX,
      moved: false,
      lastSec: cue.timeSec,
    };
  };

  const handlePinPointerMove = (
    e: ReactPointerEvent<HTMLButtonElement>,
    cue: ReelSfxCue
  ) => {
    const drag = dragStateRef.current;
    if (!drag || drag.cueId !== cue.id) return;
    if (!drag.moved && Math.abs(e.clientX - drag.startX) < 3) return;
    drag.moved = true;
    const nextSec = clientXToTime(e.clientX);
    if (nextSec !== drag.lastSec) {
      drag.lastSec = nextSec;
      setDragPreviewSec(nextSec);
    }
  };

  const handlePinPointerUp = (
    e: ReactPointerEvent<HTMLButtonElement>,
    cue: ReelSfxCue
  ) => {
    const drag = dragStateRef.current;
    if (!drag || drag.cueId !== cue.id) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if already released
    }
    const { moved, lastSec } = drag;
    dragStateRef.current = null;
    setDraggingCueId(null);
    setDragPreviewSec(null);

    if (moved) {
      updateCue(cue.id, { timeSec: lastSec });
      onSeek(lastSec);
    } else {
      onSeek(cue.timeSec);
      auditionSfx(cue.sfxId, cue.volume, {
        fadeInSec: cue.fadeInSec,
        fadeOutSec: cue.fadeOutSec,
      });
    }
  };

  return (
    <div className="mb-2.5 rounded-lg border border-white/8 bg-[#0D121A] px-2.5 py-2">
      {/* Header Row */}
      <div className="mb-2 flex items-center justify-between gap-1.5">
        <div className="flex min-w-0 items-center gap-1.5">
          <Zap className="h-3.5 w-3.5 shrink-0 text-[#E5484D]" />
          <span className="truncate text-[11px] font-semibold text-slate-200">
            Instant SFX
          </span>
          {muted && (
            <span className="shrink-0 text-[10px] text-amber-300/90">
              · muted
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => setPinOnClick((prev) => !prev)}
            title={
              pinOnClick
                ? `Click any pad to trigger and pin at ${formatTimecode(currentTimeSec)}`
                : 'Switch to stamp triggered SFX directly onto the timeline playhead'
            }
            className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold transition-colors ${
              pinOnClick
                ? 'bg-[#E5484D]/25 text-[#FCA5A5] ring-1 ring-[#E5484D]/50'
                : 'bg-[#151C28] text-slate-400 hover:text-slate-200'
            }`}
          >
            <Pin className="h-2.5 w-2.5" />
            {pinOnClick ? `Pin @ ${formatTimecode(currentTimeSec)}` : 'Pin'}
          </button>

          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            aria-expanded={expanded}
            className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
              expanded || cues.length > 0
                ? 'bg-[#151C28] text-slate-200 ring-1 ring-white/10'
                : 'bg-[#151C28] text-slate-400 hover:text-slate-200'
            }`}
          >
            <span>Cues ({cues.length})</span>
            {expanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          </button>
        </div>
      </div>

      {/* Always-visible 3x2 Instant Riser & Impact Trigger Pads */}
      <div className="grid grid-cols-3 gap-1.5">
        {QUICK_TRIGGER_PADS.map((pad) => {
          const active = Boolean(flashingIds[pad.sfxId]);
          const isRiser = pad.kind === 'riser';
          return (
            <button
              key={pad.sfxId}
              type="button"
              onClick={() => handleQuickPadClick(pad)}
              style={{
                borderColor: active
                  ? pad.accent
                  : pinOnClick
                    ? `${pad.accent}66`
                    : 'rgba(255,255,255,0.08)',
                backgroundColor: active ? `${pad.accent}2B` : '#151C28',
              }}
              title={
                pinOnClick
                  ? `Trigger & pin ${pad.shortLabel} at ${formatTimecode(currentTimeSec)}`
                  : `Trigger ${pad.shortLabel} now`
              }
              className="group relative flex items-center justify-between gap-1 overflow-hidden rounded-md border px-2 py-1.5 text-left transition-all active:scale-[0.97]"
            >
              <div className="flex min-w-0 items-center gap-1.5">
                {isRiser ? (
                  <TrendingUp
                    className="h-3 w-3 shrink-0 transition-transform group-hover:-translate-y-0.5"
                    style={{ color: pad.accent }}
                  />
                ) : (
                  <Flame
                    className="h-3 w-3 shrink-0 transition-transform group-hover:scale-110"
                    style={{ color: pad.accent }}
                  />
                )}
                <span className="truncate text-[10px] font-semibold text-slate-100">
                  {pad.shortLabel}
                </span>
              </div>
              {pinOnClick && (
                <Plus
                  className="h-2.5 w-2.5 shrink-0 opacity-85"
                  style={{ color: pad.accent }}
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Expandable Cue Track, Selected Cue Envelope Editor & Full Library Pads */}
      {expanded && (
        <div className="mt-2.5 space-y-2.5 border-t border-white/8 pt-2.5">
          {/* Draggable Cue Pin Track */}
          <div>
            <div className="mb-1 flex items-center justify-between text-[10px] text-slate-400">
              <span className="font-medium text-slate-300">
                {draggingCueId && dragPreviewSec !== null
                  ? `Repositioning → ${formatTimecode(dragPreviewSec)}`
                  : 'Drag Pins to Reposition'}
              </span>
              <span className="font-mono tabular-nums">{formatTimecode(currentTimeSec)}</span>
            </div>
            <div
              ref={trackRef}
              onClick={handleTrackClick}
              role="presentation"
              title="Click track to seek, or drag any pin left/right to reposition"
              className="relative h-7 w-full cursor-pointer select-none overflow-hidden rounded border border-white/8 bg-[#090D14]"
            >
              {/* Subtle quarter-grid ticks */}
              <div className="pointer-events-none absolute inset-0 flex justify-evenly">
                <span className="h-full w-px bg-white/5" />
                <span className="h-full w-px bg-white/5" />
                <span className="h-full w-px bg-white/5" />
              </div>

              {sortedCues.length === 0 && (
                <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-[10px] text-slate-500">
                  No pinned cues yet — use Pin or + below
                </span>
              )}

              {sortedCues.map((cue) => {
                const displaySec =
                  draggingCueId === cue.id && dragPreviewSec !== null
                    ? dragPreviewSec
                    : cue.timeSec;
                const leftPct = Math.max(1.5, Math.min(98.5, (displaySec / safeDuration) * 100));
                const color = cue.color || itemById.get(cue.sfxId)?.accentColor || '#E5484D';
                const isSelected = selectedCueId === cue.id;
                const isDragging = draggingCueId === cue.id;
                return (
                  <button
                    key={cue.id}
                    data-sfx-pin={cue.id}
                    type="button"
                    onPointerDown={(e) => handlePinPointerDown(e, cue)}
                    onPointerMove={(e) => handlePinPointerMove(e, cue)}
                    onPointerUp={(e) => handlePinPointerUp(e, cue)}
                    title={`${cue.label} · ${formatTimecode(displaySec)} (drag to move, click to edit & play)`}
                    style={{
                      left: `${leftPct}%`,
                      backgroundColor: color,
                      touchAction: 'none',
                    }}
                    className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-sm ring-1 transition-transform ${
                      isDragging
                        ? 'z-20 h-5 w-2.5 scale-110 cursor-grabbing ring-white shadow-[0_0_8px_rgba(255,255,255,0.6)]'
                        : isSelected
                          ? 'z-10 h-4.5 w-2 cursor-grab ring-white'
                          : 'h-3.5 w-1.5 cursor-grab ring-black/60 hover:scale-125'
                    }`}
                  />
                );
              })}

              {/* Playhead Cursor */}
              <div
                style={{ left: `${playheadPct}%` }}
                className="pointer-events-none absolute top-0 h-full w-0.5 -translate-x-1/2 bg-white shadow-[0_0_6px_rgba(255,255,255,0.7)]"
              />
            </div>
          </div>

          {/* Selected Cue Per-Cue Volume, Fade & Fine Timing Inspector */}
          {selectedCue && (
            <div className="space-y-2 rounded-md border border-white/12 bg-[#131924] p-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  <SlidersHorizontal className="h-3 w-3 shrink-0 text-[#E5484D]" />
                  <span className="truncate text-[10px] font-semibold text-white">
                    {selectedCue.label}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      auditionSfx(selectedCue.sfxId, selectedCue.volume, {
                        fadeInSec: selectedCue.fadeInSec,
                        fadeOutSec: selectedCue.fadeOutSec,
                      })
                    }
                    className="inline-flex items-center gap-1 rounded bg-[#1E2738] px-1.5 py-0.5 text-[9px] font-semibold text-slate-100 hover:bg-[#E5484D] hover:text-white transition-colors"
                  >
                    <Play className="h-2.5 w-2.5" />
                    Test
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoveCue(selectedCue.id)}
                    aria-label={`Remove ${selectedCue.label} cue`}
                    className="rounded p-0.5 text-slate-400 hover:bg-white/5 hover:text-[#FCA5A5]"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-x-2.5 gap-y-1.5 text-[10px]">
                <label className="flex flex-col gap-0.5 text-slate-400">
                  <span className="flex items-center justify-between">
                    <span>Volume</span>
                    <span className="font-mono tabular-nums text-slate-200">
                      {Math.round(selectedCue.volume * 100)}%
                    </span>
                  </span>
                  <input
                    type="range"
                    aria-label="Cue volume"
                    min={0.05}
                    max={1}
                    step={0.05}
                    value={selectedCue.volume}
                    onChange={(e) =>
                      updateCue(selectedCue.id, { volume: Number(e.target.value) })
                    }
                    className="h-1 w-full cursor-pointer appearance-none rounded bg-[#1F2937] accent-[#E5484D]"
                  />
                </label>

                <label className="flex flex-col gap-0.5 text-slate-400">
                  <span className="flex items-center justify-between">
                    <span>Position</span>
                    <span className="font-mono tabular-nums text-slate-200">
                      {formatTimecode(selectedCue.timeSec)}
                    </span>
                  </span>
                  <input
                    type="range"
                    aria-label="Cue time position"
                    min={0}
                    max={safeDuration}
                    step={0.1}
                    value={Math.min(selectedCue.timeSec, safeDuration)}
                    onChange={(e) => {
                      const next = clampTime(Number(e.target.value), safeDuration);
                      updateCue(selectedCue.id, { timeSec: next });
                      onSeek(next);
                    }}
                    className="h-1 w-full cursor-pointer appearance-none rounded bg-[#1F2937] accent-sky-400"
                  />
                </label>

                <label className="flex flex-col gap-0.5 text-slate-400">
                  <span className="flex items-center justify-between">
                    <span>Fade In</span>
                    <span className="font-mono tabular-nums text-slate-200">
                      {(selectedCue.fadeInSec ?? 0).toFixed(1)}s
                    </span>
                  </span>
                  <input
                    type="range"
                    aria-label="Cue fade in"
                    min={0}
                    max={1.5}
                    step={0.1}
                    value={selectedCue.fadeInSec ?? 0}
                    onChange={(e) =>
                      updateCue(selectedCue.id, { fadeInSec: Number(e.target.value) })
                    }
                    className="h-1 w-full cursor-pointer appearance-none rounded bg-[#1F2937] accent-violet-400"
                  />
                </label>

                <label className="flex flex-col gap-0.5 text-slate-400">
                  <span className="flex items-center justify-between">
                    <span>Fade Out</span>
                    <span className="font-mono tabular-nums text-slate-200">
                      {(selectedCue.fadeOutSec ?? 0).toFixed(1)}s
                    </span>
                  </span>
                  <input
                    type="range"
                    aria-label="Cue fade out"
                    min={0}
                    max={2.0}
                    step={0.1}
                    value={selectedCue.fadeOutSec ?? 0}
                    onChange={(e) =>
                      updateCue(selectedCue.id, { fadeOutSec: Number(e.target.value) })
                    }
                    className="h-1 w-full cursor-pointer appearance-none rounded bg-[#1F2937] accent-violet-400"
                  />
                </label>
              </div>
            </div>
          )}

          {/* Category Tabs for More Impacts / Risers / Whooshes */}
          <div>
            <div className="mb-1.5 flex items-center gap-1 rounded-md bg-[#090D14] p-0.5">
              {EXPANDED_TABS.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex-1 rounded py-1 text-[10px] font-semibold transition-colors ${
                      isActive
                        ? 'bg-[#1D2636] text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="max-h-32 space-y-1 overflow-y-auto pr-0.5">
              {libraryRows.map((item) => {
                const active = Boolean(flashingIds[item.id]);
                const CategoryIcon =
                  item.category === 'risers'
                    ? TrendingUp
                    : item.category === 'transitions'
                      ? Wind
                      : Flame;
                return (
                  <div
                    key={item.id}
                    className={`flex items-center justify-between gap-1.5 rounded-md border px-2 py-1 transition-colors ${
                      active
                        ? 'border-white/25 bg-[#1C2536]'
                        : 'border-white/5 bg-[#131924] hover:border-white/12'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => auditionSfx(item.id)}
                      className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                      title={`Preview ${item.title}`}
                    >
                      <CategoryIcon className="h-3 w-3 shrink-0" style={{ color: item.accentColor }} />
                      <span className="truncate text-[10px] font-medium text-slate-200">
                        {item.title}
                      </span>
                      <span className="shrink-0 font-mono text-[9px] text-slate-500">
                        {item.defaultDurationSec.toFixed(1)}s
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        auditionSfx(item.id);
                        pinCueAtPlayhead(item.id);
                      }}
                      title={`Pin ${item.title} at ${formatTimecode(currentTimeSec)}`}
                      className="inline-flex shrink-0 items-center gap-0.5 rounded bg-[#1E2738] px-1.5 py-0.5 text-[9px] font-semibold text-slate-200 hover:bg-[#E5484D] hover:text-white transition-colors"
                    >
                      <Plus className="h-2.5 w-2.5" />
                      Pin
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Pinned Cues List */}
          {sortedCues.length > 0 && (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[10px]">
                <span className="font-medium text-slate-300">
                  Pinned on Reel ({sortedCues.length})
                </span>
                <button
                  type="button"
                  onClick={handleClearCues}
                  className="text-[10px] font-medium text-slate-400 hover:text-[#FCA5A5] transition-colors"
                >
                  Clear all
                </button>
              </div>
              <div className="max-h-28 space-y-1 overflow-y-auto pr-0.5">
                {sortedCues.map((cue) => {
                  const color = cue.color || itemById.get(cue.sfxId)?.accentColor || '#E5484D';
                  const isSelected = selectedCueId === cue.id;
                  const hasFade = (cue.fadeInSec ?? 0) > 0 || (cue.fadeOutSec ?? 0) > 0;
                  return (
                    <div
                      key={cue.id}
                      className={`flex items-center justify-between gap-1.5 rounded px-2 py-1 text-[10px] transition-colors ${
                        isSelected
                          ? 'bg-[#1D2738] ring-1 ring-[#E5484D]/55'
                          : 'bg-[#131924] hover:bg-[#192231]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCueId(cue.id);
                          onSeek(cue.timeSec);
                          auditionSfx(cue.sfxId, cue.volume, {
                            fadeInSec: cue.fadeInSec,
                            fadeOutSec: cue.fadeOutSec,
                          });
                        }}
                        className="flex min-w-0 flex-1 items-center gap-1.5 text-left hover:text-white"
                      >
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: color }}
                        />
                        <span className="font-mono tabular-nums text-slate-400">
                          {formatTimecode(cue.timeSec)}
                        </span>
                        <span className="truncate font-medium text-slate-200">{cue.label}</span>
                        <span className="shrink-0 font-mono text-[9px] text-slate-500">
                          {Math.round(cue.volume * 100)}%{hasFade ? ' · F' : ''}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveCue(cue.id)}
                        aria-label={`Remove ${cue.label} cue`}
                        className="shrink-0 rounded p-0.5 text-slate-500 hover:bg-white/5 hover:text-[#FCA5A5]"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* SFX Trigger Level & Stop All */}
          <div className="flex items-center justify-between gap-2 border-t border-white/6 pt-2">
            <label className="flex flex-1 items-center gap-1.5 text-[10px] text-slate-400">
              <Volume2 className="h-3 w-3 shrink-0 text-slate-400" />
              <span className="shrink-0">Pad</span>
              <input
                type="range"
                aria-label="Instant SFX trigger volume"
                min={0.2}
                max={1}
                step={0.05}
                value={triggerVolume}
                onChange={(e) => setTriggerVolume(Number(e.target.value))}
                className="h-1 flex-1 cursor-pointer appearance-none rounded bg-[#1F2937] accent-[#E5484D]"
              />
              <span className="w-7 text-right font-mono tabular-nums text-slate-300">
                {Math.round(triggerVolume * 100)}%
              </span>
            </label>
            <button
              type="button"
              onClick={stopAllSoundboardSfx}
              title="Silence active SFX"
              className="inline-flex shrink-0 items-center gap-1 rounded border border-white/10 bg-[#151C28] px-1.5 py-0.5 text-[10px] font-medium text-slate-300 hover:text-white"
            >
              <Square className="h-2.5 w-2.5" />
              Stop
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
