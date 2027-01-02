import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COLOR_TEMP_NEUTRAL,
  NEON_RIM_PRESETS,
  applyColorTemperature,
  applyNeonRimPreset,
  buildStudioLightingCacheKey,
  createStudioLightingFromPreset,
  kelvinToHex,
} from '../data/studioLighting';

test('kelvinToHex produces warm tones below 4000K and cool blue tones above 7500K', () => {
  const warm = kelvinToHex(2700);
  const cool = kelvinToHex(9000);
  const wR = parseInt(warm.slice(1, 3), 16);
  const wB = parseInt(warm.slice(5, 7), 16);
  const cR = parseInt(cool.slice(1, 3), 16);
  const cB = parseInt(cool.slice(5, 7), 16);
  assert.ok(wR > wB, `Expected warm red (${wR}) > blue (${wB})`);
  assert.ok(cB > cR, `Expected cool blue (${cB}) > red (${cR})`);
});

test('applyColorTemperature leaves base color unchanged at neutral 5600K', () => {
  assert.equal(applyColorTemperature('#E5E7EB', COLOR_TEMP_NEUTRAL), '#E5E7EB');
  assert.notEqual(applyColorTemperature('#FFFFFF', 2700), '#FFFFFF');
  assert.notEqual(applyColorTemperature('#FFFFFF', 8800), '#FFFFFF');
});

test('applyNeonRimPreset configures dual rim lights and resets cleanly', () => {
  const base = createStudioLightingFromPreset('three_point', true);
  const dual = applyNeonRimPreset(base, 'dual_synthwave');
  assert.equal(dual.neonRimPresetId, 'dual_synthwave');
  assert.equal(dual.rim.color, '#22D3EE');
  assert.equal(dual.secondaryRim?.color, '#F472B6');

  const cleared = applyNeonRimPreset(dual, 'none');
  assert.equal(cleared.neonRimPresetId, 'none');
  assert.equal(cleared.secondaryRim, undefined);
});

test('buildStudioLightingCacheKey tracks temperature, shadows, and neon rim changes', () => {
  const base = createStudioLightingFromPreset('three_point', true);
  const kBase = buildStudioLightingCacheKey(base);
  const kWarm = buildStudioLightingCacheKey({ ...base, colorTempKelvin: 3000 });
  const kNoShadow = buildStudioLightingCacheKey({ ...base, shadowsEnabled: false });
  const kSoftShadow = buildStudioLightingCacheKey({ ...base, shadowSoftness: 7.5 });
  const kNeon = buildStudioLightingCacheKey(applyNeonRimPreset(base, 'cyber_cyan'));

  assert.notEqual(kBase, kWarm);
  assert.notEqual(kBase, kNoShadow);
  assert.notEqual(kBase, kSoftShadow);
  assert.notEqual(kBase, kNeon);
  assert.ok(NEON_RIM_PRESETS.length >= 6);
});
