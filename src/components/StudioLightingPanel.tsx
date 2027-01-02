import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  ChevronDown,
  ChevronUp,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Thermometer,
} from 'lucide-react';
import {
  COLOR_TEMP_MAX,
  COLOR_TEMP_MIN,
  COLOR_TEMP_NEUTRAL,
  COLOR_TEMP_PRESETS,
  LIGHT_COLOR_SWATCHES,
  NEON_RIM_PRESETS,
  STUDIO_LIGHTING_PRESETS,
  applyNeonRimPreset,
  createStudioLightingFromPreset,
  getStudioLightingPresetSpec,
  kelvinToHex,
} from '../data/studioLighting';
import type {
  NeonRimPresetId,
  StudioLightChannel,
  StudioLightingConfig,
  StudioLightingPresetId,
} from '../types/studio';

type LightChannelKey = 'key' | 'fill' | 'rim';

interface StudioLightingPanelProps {
  value: StudioLightingConfig;
  onChange: (next: StudioLightingConfig) => void;
  className?: string;
}

const CHANNEL_META: Record<
  LightChannelKey,
  { label: string; shortLabel: string; hint: string }
> = {
  key: {
    label: 'Key Light',
    shortLabel: 'Key',
    hint: 'Primary sculpting light & eye catchlight',
  },
  fill: {
    label: 'Fill Light',
    shortLabel: 'Fill',
    hint: 'Soft shadow control & face wrap',
  },
  rim: {
    label: 'Rim Light',
    shortLabel: 'Rim',
    hint: 'Edge halo & hair/shoulder separation',
  },
};

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function compassPoint(azimuthDeg: number, radius: number): { x: number; y: number } {
  // Overhead diagram: camera is at bottom (+Z = 0° azimuth), right = +X (+90°), back = top (±180°)
  const rad = (azimuthDeg * Math.PI) / 180;
  return {
    x: 64 + Math.sin(rad) * radius,
    y: 64 + Math.cos(rad) * radius,
  };
}

function pointerToAzimuth(
  svg: SVGSVGElement,
  clientX: number,
  clientY: number
): number {
  const rect = svg.getBoundingClientRect();
  const nx = ((clientX - rect.left) / rect.width) * 128 - 64;
  const ny = ((clientY - rect.top) / rect.height) * 128 - 64;
  return Math.round((Math.atan2(nx, ny) * 180) / Math.PI);
}

export function StudioLightingPanel({
  value,
  onChange,
  className = '',
}: StudioLightingPanelProps) {
  const [expanded, setExpanded] = useState(false);
  const [activeChannel, setActiveChannel] = useState<LightChannelKey>('key');
  const [dragging, setDragging] = useState<LightChannelKey | null>(null);
  const compassRef = useRef<SVGSVGElement | null>(null);

  const activePreset = value.enabled
    ? getStudioLightingPresetSpec(value.presetId)
    : undefined;

  const kelvin = value.colorTempKelvin ?? COLOR_TEMP_NEUTRAL;
  const kelvinHex = kelvinToHex(kelvin);
  const shadowsEnabled = value.shadowsEnabled ?? true;
  const shadowSoftness = value.shadowSoftness ?? 2.4;
  const shadowStrength = value.shadowStrength ?? 0.65;
  const activeNeonRim: NeonRimPresetId = value.neonRimPresetId ?? 'none';

  const badgeLabel = !value.enabled
    ? 'AUTO'
    : activePreset
      ? activePreset.shortLabel.toUpperCase()
      : 'CUSTOM';

  const selectPreset = (presetId: Exclude<StudioLightingPresetId, 'custom'>) => {
    onChange(createStudioLightingFromPreset(presetId, true));
  };

  const resetToAuto = () => {
    onChange({ ...createStudioLightingFromPreset('three_point', false) });
  };

  const updateChannel = (channel: LightChannelKey, patch: Partial<StudioLightChannel>) => {
    onChange({
      ...value,
      enabled: true,
      presetId: 'custom',
      ...(channel === 'rim' ? { neonRimPresetId: 'none' } : {}),
      [channel]: {
        ...value[channel],
        ...patch,
      },
    });
  };

  const updateGlobal = (
    patch: Partial<
      Pick<
        StudioLightingConfig,
        | 'exposure'
        | 'ambientIntensity'
        | 'colorTempKelvin'
        | 'shadowsEnabled'
        | 'shadowSoftness'
        | 'shadowStrength'
      >
    >
  ) => {
    onChange({
      ...value,
      enabled: true,
      presetId: 'custom',
      ...patch,
    });
  };

  const selectNeonRim = (presetId: NeonRimPresetId) => {
    onChange(applyNeonRimPreset(value, presetId));
  };

  const handleCompassPointerDown = (
    channel: LightChannelKey,
    e: ReactPointerEvent<SVGGElement>
  ) => {
    e.preventDefault();
    e.stopPropagation();
    setActiveChannel(channel);
    setDragging(channel);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleCompassPointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!dragging || !compassRef.current) return;
    const az = clamp(pointerToAzimuth(compassRef.current, e.clientX, e.clientY), -180, 180);
    updateChannel(dragging, { azimuthDeg: az });
  };

  const handleCompassPointerUp = () => {
    setDragging(null);
  };

  const currentLight = value[activeChannel];
  const keyPt = compassPoint(value.key.azimuthDeg, 44);
  const fillPt = compassPoint(value.fill.azimuthDeg, 44);
  const rimPt = compassPoint(value.rim.azimuthDeg, 44);
  const secRimPt = value.secondaryRim
    ? compassPoint(value.secondaryRim.azimuthDeg, 44)
    : null;

  return (
    <div
      className={`rounded-xl border border-white/10 bg-[#11161F] px-3 py-2.5 ${className}`}
      data-testid="studio-lighting-panel"
    >
      {/* Header Row */}
      <div className="mb-2 flex items-center justify-between gap-2 text-[11px]">
        <span className="inline-flex items-center gap-1.5 font-medium text-slate-200">
          <Sun className="h-3.5 w-3.5 text-[#E5484D]" />
          Studio Lighting
        </span>
        <div className="flex items-center gap-1.5">
          <span
            className={`font-mono text-[10px] uppercase tracking-wider ${
              value.enabled ? 'text-[#F59E0B]' : 'text-slate-400'
            }`}
          >
            {badgeLabel}
          </span>
          {value.enabled && (
            <button
              type="button"
              onClick={resetToAuto}
              title="Reset to automatic stage lighting"
              aria-label="Reset studio lighting to auto"
              className="inline-flex h-5 w-5 items-center justify-center rounded border border-white/10 bg-[#18202C] text-slate-400 transition-colors hover:border-white/25 hover:text-white"
            >
              <RotateCcw className="h-2.5 w-2.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            aria-expanded={expanded}
            className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
              expanded
                ? 'border-[#E5484D] bg-[#E5484D]/15 text-white'
                : 'border-white/10 bg-[#18202C] text-slate-300 hover:border-white/25 hover:text-white'
            }`}
          >
            <SlidersHorizontal className="h-2.5 w-2.5" />
            <span>Rig</span>
            {expanded ? <ChevronUp className="h-2.5 w-2.5" /> : <ChevronDown className="h-2.5 w-2.5" />}
          </button>
        </div>
      </div>

      {/* 8 Cinematic Preset Swatches */}
      <div
        className="grid grid-cols-4 gap-1.5"
        role="group"
        aria-label="Cinematic studio lighting presets"
      >
        {STUDIO_LIGHTING_PRESETS.map((preset) => {
          const active = value.enabled && value.presetId === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              aria-pressed={active}
              title={preset.description}
              onClick={() => selectPreset(preset.id)}
              className={`group flex flex-col items-start rounded-md border px-2 py-1.5 text-left transition-colors ${
                active
                  ? 'border-[#E5484D] bg-[#E5484D]/16 text-white'
                  : 'border-white/10 bg-[#18202C] text-slate-300 hover:border-white/25 hover:text-white'
              }`}
            >
              <div className="mb-1 flex items-center gap-1" aria-hidden="true">
                <span
                  className="h-2 w-2 rounded-full border border-white/20"
                  style={{ backgroundColor: preset.key.color }}
                />
                <span
                  className="h-2 w-2 rounded-full border border-white/20"
                  style={{ backgroundColor: preset.fill.color }}
                />
                <span
                  className="h-2 w-2 rounded-full border border-white/20"
                  style={{ backgroundColor: preset.rim.color }}
                />
              </div>
              <span className="truncate w-full text-[10px] font-medium leading-tight">
                {preset.shortLabel}
              </span>
            </button>
          );
        })}
      </div>

      {/* 1-Click Neon Rim Lighting Presets */}
      <div className="mt-2.5 border-t border-white/8 pt-2">
        <div className="mb-1.5 flex items-center justify-between text-[10px]">
          <span className="inline-flex items-center gap-1 font-medium text-slate-300">
            <Sparkles className="h-3 w-3 text-[#22D3EE]" />
            Neon Rim
          </span>
          <span className="font-mono text-slate-500">
            {value.enabled && activeNeonRim !== 'none'
              ? NEON_RIM_PRESETS.find((p) => p.id === activeNeonRim)?.label || 'Custom'
              : 'Off'}
          </span>
        </div>
        <div
          className="flex flex-wrap gap-1"
          role="group"
          aria-label="Neon rim lighting presets"
        >
          {NEON_RIM_PRESETS.map((preset) => {
            const isSelected = value.enabled && activeNeonRim === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={isSelected}
                title={preset.description}
                onClick={() => selectNeonRim(preset.id)}
                className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                  isSelected
                    ? 'border-[#22D3EE]/80 bg-[#1B2A38] text-white'
                    : 'border-white/10 bg-[#18202C] text-slate-400 hover:border-white/25 hover:text-slate-200'
                }`}
              >
                {preset.id !== 'none' && (
                  <span
                    className="h-2 w-2 rounded-full border border-white/25"
                    style={{
                      background: `linear-gradient(135deg, ${preset.primaryColor} 45%, ${preset.secondaryColor} 55%)`,
                    }}
                    aria-hidden="true"
                  />
                )}
                <span>{preset.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Expandable Key / Fill / Rim Mixer, Kelvin Temp, Shadows & Overhead Light Compass */}
      {expanded && (
        <div className="mt-3 space-y-3 border-t border-white/10 pt-3">
          {/* Color Temperature (Kelvin) */}
          <div className="space-y-1.5 rounded-lg border border-white/8 bg-[#0E131B] p-2.5">
            <div className="flex items-center justify-between text-[10px]">
              <span className="inline-flex items-center gap-1 font-medium text-slate-200">
                <Thermometer className="h-3 w-3 text-[#F59E0B]" />
                Color Temperature
              </span>
              <span className="inline-flex items-center gap-1.5 font-mono text-slate-200">
                <span
                  className="h-2.5 w-2.5 rounded-full border border-white/25"
                  style={{ backgroundColor: kelvinHex }}
                  aria-hidden="true"
                />
                {Math.round(kelvin)}K
              </span>
            </div>
            <input
              type="range"
              aria-label="Studio color temperature in Kelvin"
              min={COLOR_TEMP_MIN}
              max={COLOR_TEMP_MAX}
              step={100}
              value={kelvin}
              onChange={(e) =>
                updateGlobal({ colorTempKelvin: parseFloat(e.target.value) })
              }
              className="h-1.5 w-full cursor-pointer accent-[#E5484D]"
              style={{
                background:
                  'linear-gradient(90deg, #FF934F 0%, #FFE1B0 35%, #FFFFFF 55%, #C8E1FF 80%, #9BC4FF 100%)',
                borderRadius: '9999px',
              }}
            />
            <div className="flex flex-wrap items-center justify-between gap-1">
              {COLOR_TEMP_PRESETS.map((tp) => {
                const matched = Math.abs(kelvin - tp.kelvin) < 150;
                return (
                  <button
                    key={tp.kelvin}
                    type="button"
                    onClick={() => updateGlobal({ colorTempKelvin: tp.kelvin })}
                    className={`rounded border px-1.5 py-0.5 font-mono text-[9px] transition-colors ${
                      matched
                        ? 'border-[#E5484D]/80 bg-[#E5484D]/15 text-white'
                        : 'border-white/8 bg-[#141A24] text-slate-400 hover:border-white/20 hover:text-slate-200'
                    }`}
                  >
                    {tp.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Directional Shadows Controls */}
          <div className="space-y-2 rounded-lg border border-white/8 bg-[#0E131B] p-2.5">
            <div className="flex items-center justify-between text-[10px]">
              <span className="font-medium text-slate-200">Directional Shadows</span>
              <button
                type="button"
                aria-pressed={shadowsEnabled}
                onClick={() => updateGlobal({ shadowsEnabled: !shadowsEnabled })}
                className={`rounded border px-2 py-0.5 font-mono text-[9px] uppercase transition-colors ${
                  shadowsEnabled
                    ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                    : 'border-white/10 bg-[#141A24] text-slate-400 hover:text-slate-200'
                }`}
              >
                {shadowsEnabled ? 'On' : 'Off'}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <div className="mb-0.5 flex items-center justify-between text-[10px] text-slate-400">
                  <span>Softness</span>
                  <span className="font-mono text-slate-200">{shadowSoftness.toFixed(1)}</span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={10}
                  step={0.1}
                  disabled={!shadowsEnabled}
                  value={shadowSoftness}
                  onChange={(e) =>
                    updateGlobal({ shadowSoftness: parseFloat(e.target.value) })
                  }
                  className="h-1.5 w-full cursor-pointer accent-[#E5484D] disabled:opacity-40"
                />
              </label>
              <label className="block">
                <div className="mb-0.5 flex items-center justify-between text-[10px] text-slate-400">
                  <span>Strength</span>
                  <span className="font-mono text-slate-200">
                    {Math.round(shadowStrength * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={1.0}
                  step={0.05}
                  disabled={!shadowsEnabled}
                  value={shadowStrength}
                  onChange={(e) =>
                    updateGlobal({ shadowStrength: parseFloat(e.target.value) })
                  }
                  className="h-1.5 w-full cursor-pointer accent-[#E5484D] disabled:opacity-40"
                />
              </label>
            </div>
          </div>

          {/* Channel Tabs */}
          <div className="grid grid-cols-3 gap-1.5" role="tablist" aria-label="Light channels">
            {(['key', 'fill', 'rim'] as LightChannelKey[]).map((ch) => {
              const selected = activeChannel === ch;
              const chCfg = value[ch];
              return (
                <button
                  key={ch}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveChannel(ch)}
                  className={`flex items-center justify-between gap-1.5 rounded-md border px-2 py-1.5 text-[11px] font-medium transition-colors ${
                    selected
                      ? 'border-[#E5484D] bg-[#1D2636] text-white'
                      : 'border-white/10 bg-[#151B25] text-slate-400 hover:border-white/20 hover:text-slate-200'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 rounded-full border border-white/25"
                      style={{ backgroundColor: chCfg.color }}
                    />
                    {CHANNEL_META[ch].shortLabel}
                  </span>
                  <span className="font-mono text-[10px] text-slate-400">
                    {chCfg.intensity.toFixed(1)}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Interactive Compass + Active Channel Sliders */}
          <div className="grid grid-cols-[118px_1fr] items-center gap-3">
            {/* Overhead Interactive Lighting Rig Compass */}
            <div className="flex flex-col items-center">
              <svg
                ref={compassRef}
                viewBox="0 0 128 128"
                className="h-[116px] w-[116px] select-none touch-none rounded-lg border border-white/10 bg-[#0B0F16]"
                aria-label="Overhead light direction compass. Drag Key, Fill, or Rim dots to orbit lights around the avatar."
                onPointerMove={handleCompassPointerMove}
                onPointerUp={handleCompassPointerUp}
                onPointerCancel={handleCompassPointerUp}
              >
                {/* Guide rings & axes */}
                <circle cx="64" cy="64" r="44" fill="none" stroke="rgba(255,255,255,0.12)" strokeDasharray="3 3" />
                <circle cx="64" cy="64" r="24" fill="none" stroke="rgba(255,255,255,0.06)" />
                <line x1="64" y1="12" x2="64" y2="116" stroke="rgba(255,255,255,0.06)" />
                <line x1="12" y1="64" x2="116" y2="64" stroke="rgba(255,255,255,0.06)" />

                {/* Light rays to center avatar */}
                <line
                  x1="64"
                  y1="64"
                  x2={keyPt.x}
                  y2={keyPt.y}
                  stroke={value.key.color}
                  strokeOpacity={activeChannel === 'key' ? 0.7 : 0.25}
                  strokeWidth={activeChannel === 'key' ? 1.8 : 1}
                />
                <line
                  x1="64"
                  y1="64"
                  x2={fillPt.x}
                  y2={fillPt.y}
                  stroke={value.fill.color}
                  strokeOpacity={activeChannel === 'fill' ? 0.7 : 0.25}
                  strokeWidth={activeChannel === 'fill' ? 1.8 : 1}
                />
                <line
                  x1="64"
                  y1="64"
                  x2={rimPt.x}
                  y2={rimPt.y}
                  stroke={value.rim.color}
                  strokeOpacity={activeChannel === 'rim' ? 0.7 : 0.25}
                  strokeWidth={activeChannel === 'rim' ? 1.8 : 1}
                />
                {secRimPt && value.secondaryRim && (
                  <line
                    x1="64"
                    y1="64"
                    x2={secRimPt.x}
                    y2={secRimPt.y}
                    stroke={value.secondaryRim.color}
                    strokeOpacity={0.55}
                    strokeDasharray="2 2"
                    strokeWidth={1.3}
                  />
                )}

                {/* Top-down avatar head & shoulders glyph */}
                <ellipse cx="64" cy="65" rx="14" ry="7" fill="#1E293B" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
                <circle cx="64" cy="63" r="6.5" fill="#334155" stroke="rgba(255,255,255,0.35)" strokeWidth="1" />
                {/* Nose facing camera (bottom) */}
                <circle cx="64" cy="70" r="1.4" fill="#94A3B8" />
                <text x="64" y="122" textAnchor="middle" fill="rgba(148,163,184,0.8)" fontSize="8" fontFamily="monospace">
                  CAM
                </text>
                <text x="64" y="10" textAnchor="middle" fill="rgba(148,163,184,0.5)" fontSize="7.5" fontFamily="monospace">
                  BACK
                </text>

                {/* Optional Dual Neon Secondary Rim indicator */}
                {secRimPt && value.secondaryRim && (
                  <g pointerEvents="none">
                    <circle
                      cx={secRimPt.x}
                      cy={secRimPt.y}
                      r={6.5}
                      fill={value.secondaryRim.color}
                      stroke="#0B0F16"
                      strokeWidth={1.4}
                    />
                    <text
                      x={secRimPt.x}
                      y={secRimPt.y + 2.5}
                      textAnchor="middle"
                      fill="#0B0F16"
                      fontSize="6.5"
                      fontWeight="700"
                      fontFamily="sans-serif"
                    >
                      R2
                    </text>
                  </g>
                )}

                {/* Draggable Light Pucks */}
                {(
                  [
                    { id: 'fill' as const, pt: fillPt, label: 'F' },
                    { id: 'rim' as const, pt: rimPt, label: 'R' },
                    { id: 'key' as const, pt: keyPt, label: 'K' },
                  ]
                ).map(({ id, pt, label }) => {
                  const isSel = activeChannel === id;
                  return (
                    <g
                      key={id}
                      className="cursor-grab active:cursor-grabbing"
                      onPointerDown={(e) => handleCompassPointerDown(id, e)}
                    >
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={isSel ? 10 : 8}
                        fill={value[id].color}
                        stroke={isSel ? '#E5484D' : '#0B0F16'}
                        strokeWidth={isSel ? 2.2 : 1.5}
                      />
                      <text
                        x={pt.x}
                        y={pt.y + 3}
                        textAnchor="middle"
                        fill="#0B0F16"
                        fontSize="8.5"
                        fontWeight="700"
                        fontFamily="sans-serif"
                        pointerEvents="none"
                      >
                        {label}
                      </text>
                    </g>
                  );
                })}
              </svg>
              <span className="mt-1 text-[9px] text-slate-500">
                {value.secondaryRim ? 'Drag K · F · R (+ R2 Neon)' : 'Drag K · F · R'}
              </span>
            </div>

            {/* Active Channel Fine Controls */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] font-semibold text-white">
                    {CHANNEL_META[activeChannel].label}
                  </div>
                  <div className="text-[10px] leading-tight text-slate-400">
                    {CHANNEL_META[activeChannel].hint}
                  </div>
                </div>
                <input
                  type="color"
                  aria-label={`${CHANNEL_META[activeChannel].label} color`}
                  value={currentLight.color}
                  onChange={(e) => updateChannel(activeChannel, { color: e.target.value })}
                  className="h-6 w-8 cursor-pointer rounded border border-white/15 bg-transparent p-0"
                />
              </div>

              {/* Intensity */}
              <label className="block">
                <div className="mb-0.5 flex items-center justify-between text-[10px] text-slate-400">
                  <span>Intensity</span>
                  <span className="font-mono text-slate-200">{currentLight.intensity.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={3.2}
                  step={0.05}
                  value={currentLight.intensity}
                  onChange={(e) =>
                    updateChannel(activeChannel, { intensity: parseFloat(e.target.value) })
                  }
                  className="h-1.5 w-full cursor-pointer accent-[#E5484D]"
                />
              </label>

              {/* Azimuth */}
              <label className="block">
                <div className="mb-0.5 flex items-center justify-between text-[10px] text-slate-400">
                  <span>Angle</span>
                  <span className="font-mono text-slate-200">{Math.round(currentLight.azimuthDeg)}°</span>
                </div>
                <input
                  type="range"
                  min={-180}
                  max={180}
                  step={1}
                  value={currentLight.azimuthDeg}
                  onChange={(e) =>
                    updateChannel(activeChannel, { azimuthDeg: parseFloat(e.target.value) })
                  }
                  className="h-1.5 w-full cursor-pointer accent-[#E5484D]"
                />
              </label>

              {/* Elevation */}
              <label className="block">
                <div className="mb-0.5 flex items-center justify-between text-[10px] text-slate-400">
                  <span>Height</span>
                  <span className="font-mono text-slate-200">{Math.round(currentLight.elevationDeg)}°</span>
                </div>
                <input
                  type="range"
                  min={-15}
                  max={85}
                  step={1}
                  value={currentLight.elevationDeg}
                  onChange={(e) =>
                    updateChannel(activeChannel, { elevationDeg: parseFloat(e.target.value) })
                  }
                  className="h-1.5 w-full cursor-pointer accent-[#E5484D]"
                />
              </label>
            </div>
          </div>

          {/* Quick Kelvin / Gel Color Swatches */}
          <div className="flex flex-wrap items-center gap-1.5">
            {LIGHT_COLOR_SWATCHES.map((sw) => {
              const matched = currentLight.color.toLowerCase() === sw.hex.toLowerCase();
              return (
                <button
                  key={sw.hex}
                  type="button"
                  title={sw.label}
                  aria-label={`Set ${CHANNEL_META[activeChannel].label} to ${sw.label}`}
                  onClick={() => updateChannel(activeChannel, { color: sw.hex })}
                  className={`h-4 w-4 rounded-sm border transition-transform hover:scale-110 ${
                    matched ? 'border-[#E5484D] ring-1 ring-[#E5484D]' : 'border-white/20'
                  }`}
                  style={{ backgroundColor: sw.hex }}
                />
              );
            })}
          </div>

          {/* Global Ambient Fill & Camera Exposure */}
          <div className="grid grid-cols-2 gap-3 border-t border-white/10 pt-2.5">
            <label className="block">
              <div className="mb-0.5 flex items-center justify-between text-[10px] text-slate-400">
                <span>Ambient</span>
                <span className="font-mono text-slate-200">{value.ambientIntensity.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0.1}
                max={1.6}
                step={0.02}
                value={value.ambientIntensity}
                onChange={(e) => updateGlobal({ ambientIntensity: parseFloat(e.target.value) })}
                className="h-1.5 w-full cursor-pointer accent-[#E5484D]"
              />
            </label>
            <label className="block">
              <div className="mb-0.5 flex items-center justify-between text-[10px] text-slate-400">
                <span>Exposure</span>
                <span className="font-mono text-slate-200">{value.exposure.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0.65}
                max={1.45}
                step={0.01}
                value={value.exposure}
                onChange={(e) => updateGlobal({ exposure: parseFloat(e.target.value) })}
                className="h-1.5 w-full cursor-pointer accent-[#E5484D]"
              />
            </label>
          </div>
        </div>
      )}
    </div>
  );
}
