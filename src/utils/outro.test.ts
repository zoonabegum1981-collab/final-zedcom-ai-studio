import test from 'node:test';
import assert from 'node:assert/strict';
import type { MovieScene } from '../types/studio';
import {
  MANDATORY_OUTRO,
  MANDATORY_OUTRO_SCENE_ID,
  endsWithMandatoryOutro,
  ensureMandatoryOutro,
  ensureMandatoryOutroScenes,
} from './outro';

const makeScene = (overrides: Partial<MovieScene> = {}): MovieScene => ({
  id: 'scene-1',
  title: 'Opening',
  dialogue: 'Welcome to today’s story.',
  stageDirection: 'Warm intro',
  characterId: 'kai',
  voice: 'Puck',
  stage: 'skyline',
  camera: 'waist',
  cameraMove: 'push_in',
  mood: 'confident',
  durationSec: 4,
  ...overrides,
});

test('ensureMandatoryOutro appends exact phrase with clean punctuation', () => {
  assert.equal(ensureMandatoryOutro(''), MANDATORY_OUTRO);
  assert.equal(
    ensureMandatoryOutro('This is amazing'),
    `This is amazing. ${MANDATORY_OUTRO}`
  );
  assert.equal(
    ensureMandatoryOutro('यह कमाल है।'),
    `यह कमाल है। ${MANDATORY_OUTRO}`
  );
  assert.equal(
    ensureMandatoryOutro('Great tip!'),
    `Great tip! ${MANDATORY_OUTRO}`
  );
});

test('endsWithMandatoryOutro and ensureMandatoryOutro are idempotent across casing and trailing punctuation', () => {
  const withOutro = ensureMandatoryOutro('Final thought.');
  assert.equal(endsWithMandatoryOutro(withOutro), true);
  assert.equal(ensureMandatoryOutro(withOutro), withOutro);
  assert.equal(
    endsWithMandatoryOutro('Watch more. Comment, follow and subscribe Kashur Giggles!'),
    true
  );
  assert.equal(
    ensureMandatoryOutro('Watch more. Comment, follow and subscribe Kashur Giggles.'),
    'Watch more. Comment, follow and subscribe Kashur Giggles.'
  );
});

test('ensureMandatoryOutroScenes appends to unvoiced last scene without adding an extra cut', () => {
  const scenes = [makeScene({ id: 's1', dialogue: 'Hello world.', durationSec: 3 })];
  const out = ensureMandatoryOutroScenes(scenes);
  assert.equal(out.length, 1);
  assert.equal(out[0].dialogue, `Hello world. ${MANDATORY_OUTRO}`);
  assert.ok(out[0].durationSec > 3);
  // Idempotent on second call
  assert.equal(ensureMandatoryOutroScenes(out), out);
});

test('ensureMandatoryOutroScenes adds a dedicated Outro CTA scene when last scene already has audio', () => {
  const scenes = [
    makeScene({ id: 's1', dialogue: 'Already voiced.', audioBase64: 'AAAA', durationSec: 3 }),
  ];
  const out = ensureMandatoryOutroScenes(scenes);
  assert.equal(out.length, 2);
  assert.equal(out[0].audioBase64, 'AAAA');
  assert.equal(out[0].dialogue, 'Already voiced.');
  assert.equal(out[1].id, MANDATORY_OUTRO_SCENE_ID);
  assert.equal(out[1].dialogue, MANDATORY_OUTRO);
  assert.equal(out[1].characterId, 'kai');
  assert.equal(out[1].voice, 'Puck');
  // Idempotent on second call
  assert.equal(ensureMandatoryOutroScenes(out), out);
});
