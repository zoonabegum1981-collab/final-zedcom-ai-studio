import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUDIO_LIBRARY_CATEGORIES,
  AUDIO_LIBRARY_ITEMS,
  CINEMATIC_SFX_COMBOS,
} from './audioLibrary';

test('audio library includes cinematic whooshes, risers, impacts, and unique IDs', () => {
  const ids = new Set<string>();
  for (const item of AUDIO_LIBRARY_ITEMS) {
    assert.ok(!ids.has(item.id), `duplicate library id: ${item.id}`);
    ids.add(item.id);
    assert.ok(item.defaultDurationSec > 0, `invalid duration for ${item.id}`);
    assert.ok(
      AUDIO_LIBRARY_CATEGORIES.some((c) => c.id === item.category),
      `unknown category ${item.category} on ${item.id}`
    );
  }
  const risers = AUDIO_LIBRARY_ITEMS.filter((i) => i.kind === 'sfx' && i.category === 'risers');
  const whooshes = AUDIO_LIBRARY_ITEMS.filter((i) => i.kind === 'sfx' && i.category === 'transitions');
  const impacts = AUDIO_LIBRARY_ITEMS.filter((i) => i.kind === 'sfx' && i.category === 'impacts');
  assert.ok(risers.length >= 3, 'expected at least 3 riser SFX');
  assert.ok(whooshes.length >= 4, 'expected at least 4 whoosh/transition SFX');
  assert.ok(impacts.length >= 5, 'expected at least 5 impact SFX');
});

test('every cinematic SFX combo references valid SFX IDs and sensible offsets', () => {
  assert.ok(CINEMATIC_SFX_COMBOS.length >= 3);
  const sfxIds = new Set(AUDIO_LIBRARY_ITEMS.filter((i) => i.kind === 'sfx').map((i) => i.id));
  for (const combo of CINEMATIC_SFX_COMBOS) {
    assert.ok(combo.cues.length >= 2, `combo ${combo.id} should layer at least 2 SFX`);
    for (const cue of combo.cues) {
      assert.ok(sfxIds.has(cue.sfxId), `combo ${combo.id} references unknown SFX ${cue.sfxId}`);
      assert.ok(cue.offsetSec >= 0);
      assert.ok(cue.volume > 0 && cue.volume <= 1);
    }
  }
});
