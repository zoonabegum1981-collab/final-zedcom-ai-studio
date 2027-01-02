import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EMPTY_FORMANTS,
  buildCaptionPhoneticCues,
  dampVisemeWeight,
  evaluatePhoneticVisemeFrame,
  inferAudioVisemeBias,
  tokenizeTextToVisemes,
} from '../three/phoneticViseme.ts';

test('tokenizeTextToVisemes handles English digraphs, silent trailing e, and doubled consonants', () => {
  const makeTokens = tokenizeTextToVisemes('make', 'en-US').map((t) => t.viseme);
  assert.deepEqual(makeTokens, ['PP', 'aa', 'kk']); // silent trailing 'e' omitted

  const actionTokens = tokenizeTextToVisemes('action', 'en-US').map((t) => t.viseme);
  assert.ok(actionTokens.includes('CH'));
  assert.ok(actionTokens.includes('nn'));

  const thinkTokens = tokenizeTextToVisemes('think', 'en-US').map((t) => t.viseme);
  assert.equal(thinkTokens[0], 'TH');

  const phoneTokens = tokenizeTextToVisemes('phone', 'en-US').map((t) => t.viseme);
  assert.equal(phoneTokens[0], 'FF');
  assert.equal(phoneTokens[phoneTokens.length - 1], 'nn'); // silent trailing 'e'

  const doubleT = tokenizeTextToVisemes('better', 'en-US');
  const dCount = doubleT.filter((t) => t.viseme === 'DD').length;
  assert.equal(dCount, 1);
});

test('tokenizeTextToVisemes maps Hindi, Urdu, Kashmiri, Punjabi, and Japanese scripts', () => {
  const hi = tokenizeTextToVisemes('नमस्ते दोस्त', 'hi-IN').map((t) => t.viseme);
  assert.ok(hi.includes('nn') && hi.includes('PP') && hi.includes('SS') && hi.includes('O'));

  const ur = tokenizeTextToVisemes('سلام دوستو', 'ur-IN').map((t) => t.viseme);
  assert.ok(ur.includes('SS') && ur.includes('PP') && ur.includes('O'));

  const pa = tokenizeTextToVisemes('ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ', 'pa-IN').map((t) => t.viseme);
  assert.ok(pa.includes('SS') && pa.includes('kk') && pa.includes('aa'));

  const ja = tokenizeTextToVisemes('こんにちは', 'ja-JP').map((t) => t.viseme);
  assert.ok(ja.includes('kk') && ja.includes('O') && ja.includes('nn') && ja.includes('CH'));
});

test('evaluatePhoneticVisemeFrame normalizes weights to 1.0 and rests at sil outside cue window', () => {
  const cache = { key: '', cues: [] };
  const cues = buildCaptionPhoneticCues('Hello mamma boom', 0, 2.4, 'en-US');
  assert.ok(cues.length > 4);

  for (let t = 0; t <= 2.4; t += 0.05) {
    const frame = evaluatePhoneticVisemeFrame({
      timeSec: t,
      captionStartSec: 0,
      captionEndSec: 2.4,
      captionText: 'Hello mamma boom',
      isSpeaking: true,
      deliveryMode: 'talk',
      language: 'en-US',
      formants: EMPTY_FORMANTS,
      audioEnergyFallback: 0.7,
      cuesCache: cache,
    });
    const sum = Object.values(frame.weights).reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(sum - 1.0) < 0.001, `Expected weight sum 1.0 at t=${t}, got ${sum}`);
  }

  // Strictly before startSec and after endSec should rest cleanly at sil (no modulo babble)
  const after = evaluatePhoneticVisemeFrame({
    timeSec: 5.0,
    captionStartSec: 0,
    captionEndSec: 2.4,
    captionText: 'Hello mamma boom',
    isSpeaking: true,
    deliveryMode: 'talk',
    language: 'en-US',
    formants: EMPTY_FORMANTS,
    audioEnergyFallback: 0,
    cuesCache: cache,
  });
  assert.equal(after.activeViseme, 'sil');
  assert.equal(after.weights.sil, 1);
});

test('bilabial PP cues keep lipPress high and suppress jawOpen cleanly', () => {
  const cues = buildCaptionPhoneticCues('m', 0, 1.0, 'en-US');
  const mid = (cues[0].startSec + cues[0].endSec) * 0.5;
  const frame = evaluatePhoneticVisemeFrame({
    timeSec: mid,
    captionStartSec: 0,
    captionEndSec: 1.0,
    captionText: 'm',
    isSpeaking: true,
    deliveryMode: 'talk',
    language: 'en-US',
    formants: EMPTY_FORMANTS,
    audioEnergyFallback: 0.8,
  });
  assert.equal(frame.activeViseme, 'PP');
  assert.ok(frame.lipPress > 0.85, `Expected high lipPress, got ${frame.lipPress}`);
  assert.ok(frame.jawOpen < 0.08, `Expected suppressed jawOpen during PP, got ${frame.jawOpen}`);
});

test('inferAudioVisemeBias classifies silence, sibilants, rounded vowels, and open vowels', () => {
  assert.equal(inferAudioVisemeBias(EMPTY_FORMANTS).viseme, 'sil');

  assert.equal(
    inferAudioVisemeBias({
      energy: 0.65,
      low: 0.1,
      f1: 0.2,
      f2Low: 0.15,
      f2High: 0.62,
      sibilance: 0.72,
      onset: 0.2,
      active: true,
    }).viseme,
    'SS'
  );

  assert.equal(
    inferAudioVisemeBias({
      energy: 0.82,
      low: 0.4,
      f1: 0.84,
      f2Low: 0.42,
      f2High: 0.3,
      sibilance: 0.1,
      onset: 0.2,
      active: true,
    }).viseme,
    'aa'
  );

  assert.equal(
    inferAudioVisemeBias({
      energy: 0.6,
      low: 0.5,
      f1: 0.28,
      f2Low: 0.75,
      f2High: 0.2,
      sibilance: 0.05,
      onset: 0.1,
      active: true,
    }).viseme,
    'U'
  );
});

test('dampVisemeWeight attacks faster than it releases and is delta-time stable', () => {
  const stepAttack = dampVisemeWeight(0, 1, 1 / 60, 32, 16);
  const stepRelease = 1 - dampVisemeWeight(1, 0, 1 / 60, 32, 16);
  assert.ok(stepAttack > stepRelease, 'Attack should respond faster than release');

  // Two 1/60s steps should match one 1/30s step exponentially
  const half1 = dampVisemeWeight(0, 1, 1 / 60, 24, 16);
  const half2 = dampVisemeWeight(half1, 1, 1 / 60, 24, 16);
  const full = dampVisemeWeight(0, 1, 1 / 30, 24, 16);
  assert.ok(Math.abs(half2 - full) < 1e-9);
});
