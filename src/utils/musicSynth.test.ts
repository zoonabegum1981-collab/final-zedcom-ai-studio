import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildAutoSfxPlanForScenes,
  pickSoundtrackMoodForMovie,
  SOUNDTRACK_MOODS,
} from './musicSynth.ts';

test('SOUNDTRACK_MOODS includes comedy_playful preset', () => {
  const comedy = SOUNDTRACK_MOODS.find((m) => m.id === 'comedy_playful');
  assert.ok(comedy, 'comedy_playful mood preset must exist');
  assert.ok(comedy.chords.length >= 4);
  assert.ok(comedy.defaultBpm >= 110);
});

test('pickSoundtrackMoodForMovie selects horror, comedy, and suspense appropriately', () => {
  assert.equal(
    pickSoundtrackMoodForMovie(
      [{ mood: 'dramatic', title: 'Haunted School', dialogue: 'A ghost waits in the dark hall' }],
      'horror'
    ),
    'horror_dread'
  );
  assert.equal(
    pickSoundtrackMoodForMovie(
      [{ mood: 'excited', title: 'Funny Prank', dialogue: 'That hilarious joke made everyone laugh' }],
      'comedy'
    ),
    'comedy_playful'
  );
  assert.equal(
    pickSoundtrackMoodForMovie(
      [{ mood: 'dramatic', title: 'Part 1 Twist', dialogue: 'A secret clue leaves a cliffhanger' }],
      'suspense'
    ),
    'suspense_noir'
  );
});

test('buildAutoSfxPlanForScenes produces genre-matched SFX cues', () => {
  const horrorCues = buildAutoSfxPlanForScenes(
    [
      { mood: 'dramatic', title: 'Open', dialogue: 'The haunted door creaks', durationSec: 4 },
      { mood: 'dramatic', title: 'Pulse', dialogue: 'Something moves closer', durationSec: 4 },
      { mood: 'dramatic', title: 'Twist', dialogue: 'Who is behind the ghost mask?', durationSec: 4 },
    ],
    'horror'
  );
  assert.ok(horrorCues.some((c) => c.sfxId === 'sfx_thunder_roll'));
  assert.ok(horrorCues.some((c) => c.sfxId === 'sfx_heartbeat'));
  assert.ok(horrorCues.some((c) => c.sfxId === 'sfx_sub_boom'));

  const comedyCues = buildAutoSfxPlanForScenes(
    [
      { mood: 'excited', title: 'Setup', dialogue: 'Funny classroom joke begins', durationSec: 4 },
      { mood: 'excited', title: 'Punchline', dialogue: 'Everyone starts laughing at the prank', durationSec: 4 },
    ],
    'comedy'
  );
  assert.ok(comedyCues.some((c) => c.sfxId === 'sfx_ui_pop'));
  assert.ok(comedyCues.some((c) => c.sfxId === 'sfx_applause_swell'));
});
