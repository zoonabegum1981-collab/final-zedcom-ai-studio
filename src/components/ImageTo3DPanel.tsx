import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { ImagePlus, Loader2, RotateCcw, Sparkles, Trash2, UserCheck, Wand2 } from 'lucide-react';
import {
  createDefaultPortraitConfig,
  extractLocalCharacterDna,
  resizeImageFileToDataUrl,
  type ImageCharacterDna,
} from '../utils/imageToCharacter';
import type { AvatarConfig, AvatarPortraitConfig } from '../types/studio';

export interface ImageTo3DPanelProps {
  avatar: AvatarConfig;
  compact?: boolean;
  onApplyConvertedAvatar: (patch: Partial<AvatarConfig>, dnaLabel: string, source: 'ai_vision' | 'local_palette') => void;
  onUpdatePortrait: (portrait: AvatarPortraitConfig | undefined) => void;
  onNotify?: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

export function ImageTo3DPanel({
  avatar,
  compact = false,
  onApplyConvertedAvatar,
  onUpdatePortrait,
  onNotify,
}: ImageTo3DPanelProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [converting, setConverting] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [lastDna, setLastDna] = useState<ImageCharacterDna | null>(null);

  const portrait = avatar.portrait;

  const processImageFile = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      onNotify?.('Please choose a PNG, JPG, or WebP still image.', 'error');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      onNotify?.('Image must be under 15 MB.', 'error');
      return;
    }

    setConverting(true);
    try {
      const resized = await resizeImageFileToDataUrl(file, 640);
      let dna: ImageCharacterDna | null = null;

      try {
        const res = await fetch('/api/ai/image-to-character', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageBase64: resized.base64,
            mimeType: resized.mimeType,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.skinTone && data?.primaryColor) {
            dna = data as ImageCharacterDna;
          }
        }
      } catch {
        // Offline / API unavailable — gracefully fall through to instant local pixel DNA extraction
      }

      if (!dna) {
        dna = await extractLocalCharacterDna(resized.dataUrl, file.name);
      }

      setLastDna(dna);
      const nextPortrait: AvatarPortraitConfig = {
        ...createDefaultPortraitConfig(resized.dataUrl, dna.characterLabel),
        mode: portrait?.mode || 'photo_face',
        zoom: dna.framing?.zoom ?? 1.08,
        offsetX: dna.framing?.offsetX ?? 0,
        offsetY: dna.framing?.offsetY ?? 0.04,
      };

      onApplyConvertedAvatar(
        {
          id: dna.baseAvatarId,
          skinTone: dna.skinTone,
          hairColor: dna.hairColor,
          eyeColor: dna.eyeColor,
          primaryColor: dna.primaryColor,
          accentColor: dna.accentColor,
          facialHair: dna.facialHair,
          realismMode: dna.realismMode,
          skinFinish: dna.skinFinish,
          skinWarmth: dna.skinWarmth,
          skinDetail: dna.skinDetail,
          hairGloss: dna.hairGloss,
          eyeSparkle: dna.eyeSparkle,
          gestureIntensity: dna.gestureIntensity,
          voice: dna.recommendedVoice,
          portrait: nextPortrait,
        },
        dna.characterLabel,
        dna.source
      );

      onNotify?.(
        dna.source === 'ai_vision'
          ? `Converted "${dna.characterLabel}" into a 3D animated character with AI Vision.`
          : `Converted "${dna.characterLabel}" into a 3D animated character from photo colors.`,
        'success'
      );
    } catch (err: any) {
      onNotify?.(err?.message || 'Could not convert image into a 3D character.', 'error');
    } finally {
      setConverting(false);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) void processImageFile(file);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void processImageFile(file);
  };

  const updateFraming = (patch: Partial<AvatarPortraitConfig>) => {
    if (!portrait) return;
    onUpdatePortrait({ ...portrait, ...patch });
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
      className={`rounded-xl border transition-colors ${
        dragOver
          ? 'border-[#E5484D] bg-[#E5484D]/10'
          : 'border-[#E5484D]/25 bg-[#121722]'
      } ${compact ? 'p-3' : 'p-4'}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <Wand2 className="h-3.5 w-3.5 shrink-0 text-[#E5484D]" />
            <h4 className="text-xs font-semibold text-white">
              Still Image → 3D Animated Character
            </h4>
          </div>
          <p className="mt-1 text-[11px] leading-snug text-slate-400">
            Select or drop any portrait, selfie, or cartoon image to build a full-body 3D character with audio-locked 15-viseme lip sync, blinking, teeth/tongue articulation, and voice-reactive gestures.
          </p>
        </div>

        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={handleFileChange}
        />

        <button
          type="button"
          disabled={converting}
          onClick={() => inputRef.current?.click()}
          data-testid="image-to-3d-btn"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#E5484D] px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#d63d42] disabled:opacity-60"
        >
          {converting ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <ImagePlus className="h-3.5 w-3.5" />
          )}
          {converting ? 'Converting…' : portrait ? 'Change Image' : 'Select Image'}
        </button>
      </div>

      {portrait && (
        <div className="mt-3 space-y-2.5 border-t border-white/8 pt-3">
          <div className="flex items-center gap-3">
            <img
              src={portrait.dataUrl}
              alt={portrait.label || 'Converted character source'}
              className="h-12 w-12 shrink-0 rounded-lg border border-white/15 object-cover"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <UserCheck className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                <span className="truncate text-xs font-semibold text-white">
                  {portrait.label || 'Custom Photo Character'}
                </span>
              </div>
              <div className="mt-1 flex items-center gap-1.5">
                {(
                  [
                    { label: 'Skin', hex: avatar.skinTone },
                    { label: 'Hair', hex: avatar.hairColor },
                    { label: 'Eyes', hex: avatar.eyeColor || '#4A3423' },
                    { label: 'Outfit', hex: avatar.primaryColor },
                    { label: 'Accent', hex: avatar.accentColor },
                  ] as const
                ).map((sw) => (
                  <span
                    key={sw.label}
                    title={`${sw.label}: ${sw.hex}`}
                    style={{ backgroundColor: sw.hex }}
                    className="h-3 w-3 rounded-full ring-1 ring-white/25"
                  />
                ))}
                {lastDna && (
                  <span className="ml-1 inline-flex items-center gap-0.5 text-[10px] text-slate-400">
                    <Sparkles className="h-2.5 w-2.5 text-amber-400" />
                    {lastDna.source === 'ai_vision' ? 'AI Vision' : 'Color Match'}
                  </span>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onUpdatePortrait(undefined);
                setLastDna(null);
                onNotify?.('Cleared photo overlay — reverted to standard 3D character.', 'info');
              }}
              aria-label="Remove portrait image"
              title="Clear photo character"
              className="rounded-lg border border-white/10 bg-[#1A2230] p-1.5 text-slate-400 hover:border-[#E5484D]/50 hover:text-[#FCA5A5]"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Mode Toggle: Photo Projected 3D Face vs Pure Sculpted 3D Clone */}
          <div className="flex items-center gap-1 rounded-lg bg-[#0B1018] p-1">
            <button
              type="button"
              onClick={() => updateFraming({ mode: 'photo_face' })}
              className={`flex-1 rounded-md px-2 py-1 text-[10px] font-semibold transition-colors ${
                portrait.mode === 'photo_face'
                  ? 'bg-[#E5484D] text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              3D Photo Face + Body
            </button>
            <button
              type="button"
              onClick={() => updateFraming({ mode: 'sculpted_clone' })}
              className={`flex-1 rounded-md px-2 py-1 text-[10px] font-semibold transition-colors ${
                portrait.mode === 'sculpted_clone'
                  ? 'bg-[#2563EB] text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Sculpted 3D Clone
            </button>
          </div>

          {/* Fine Face Framing & Blend Controls (for 3D Photo Face mode) */}
          {portrait.mode === 'photo_face' && (
            <div className="space-y-1.5 rounded-lg border border-white/8 bg-[#0B1018] p-2.5">
              <div className="flex items-center justify-between text-[10px]">
                <span className="font-medium text-slate-300">Face Alignment & Blend</span>
                <button
                  type="button"
                  onClick={() =>
                    updateFraming({ zoom: 1.08, offsetX: 0, offsetY: 0.04, blend: 0.96 })
                  }
                  className="inline-flex items-center gap-1 text-slate-400 hover:text-white"
                >
                  <RotateCcw className="h-2.5 w-2.5" />
                  Reset
                </button>
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[10px]">
                <label className="flex flex-col gap-0.5 text-slate-400">
                  <span className="flex justify-between">
                    <span>Zoom</span>
                    <span className="font-mono text-slate-200">{portrait.zoom.toFixed(2)}×</span>
                  </span>
                  <input
                    type="range"
                    min={0.7}
                    max={2.2}
                    step={0.02}
                    value={portrait.zoom}
                    onChange={(e) => updateFraming({ zoom: Number(e.target.value) })}
                    className="h-1 w-full cursor-pointer appearance-none rounded bg-[#1F2937] accent-[#E5484D]"
                  />
                </label>

                <label className="flex flex-col gap-0.5 text-slate-400">
                  <span className="flex justify-between">
                    <span>Blend</span>
                    <span className="font-mono text-slate-200">{Math.round(portrait.blend * 100)}%</span>
                  </span>
                  <input
                    type="range"
                    min={0.25}
                    max={1}
                    step={0.02}
                    value={portrait.blend}
                    onChange={(e) => updateFraming({ blend: Number(e.target.value) })}
                    className="h-1 w-full cursor-pointer appearance-none rounded bg-[#1F2937] accent-[#E5484D]"
                  />
                </label>

                <label className="flex flex-col gap-0.5 text-slate-400">
                  <span className="flex justify-between">
                    <span>Shift X</span>
                    <span className="font-mono text-slate-200">{portrait.offsetX.toFixed(2)}</span>
                  </span>
                  <input
                    type="range"
                    min={-0.45}
                    max={0.45}
                    step={0.01}
                    value={portrait.offsetX}
                    onChange={(e) => updateFraming({ offsetX: Number(e.target.value) })}
                    className="h-1 w-full cursor-pointer appearance-none rounded bg-[#1F2937] accent-sky-400"
                  />
                </label>

                <label className="flex flex-col gap-0.5 text-slate-400">
                  <span className="flex justify-between">
                    <span>Shift Y</span>
                    <span className="font-mono text-slate-200">{portrait.offsetY.toFixed(2)}</span>
                  </span>
                  <input
                    type="range"
                    min={-0.45}
                    max={0.45}
                    step={0.01}
                    value={portrait.offsetY}
                    onChange={(e) => updateFraming({ offsetY: Number(e.target.value) })}
                    className="h-1 w-full cursor-pointer appearance-none rounded bg-[#1F2937] accent-sky-400"
                  />
                </label>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
