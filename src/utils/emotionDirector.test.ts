import assert from 'node:assert/strict';
import test from 'node:test';
import {
  pickBestAvailableClipName,
  selectAnimationForSituation,
} from '../three/emotionDirector.ts';
import { inferExpressionPresetFromText } from '../three/facialExpressions.ts';

test('selectAnimationForSituation maps happy, emotional, fear, angry, and surprise words accurately', () => {
  const happy = selectAnimationForSituation({
    text: 'I am so happy and excited we won!',
    speaking: true,
  });
  assert.equal(happy.detectedEmotion, 'happy');
  assert.equal(happy.autoClipName, 'Auto Happy');

  const emotional = selectAnimationForSituation({
    text: 'This is a deeply emotional moment with tears in my eyes.',
    speaking: true,
  });
  assert.equal(emotional.detectedEmotion, 'cry');
  assert.equal(emotional.autoClipName, 'Auto Sad');

  const fear = selectAnimationForSituation({
    text: 'A scary ghost is behind the door and I am terrified!',
    speaking: true,
  });
  assert.equal(fear.detectedEmotion, 'fear');
  assert.equal(fear.autoClipName, 'Auto Fear');
  assert.equal(fear.characterAction, 'look_around');

  const angry = selectAnimationForSituation({
    text: 'I am furious about how unfair this is!',
    speaking: true,
  });
  assert.equal(angry.detectedEmotion, 'angry');
  assert.equal(angry.autoClipName, 'Auto Angry');

  const surprise = selectAnimationForSituation({
    text: 'Whoa! That twist was shocking!',
    speaking: true,
  });
  assert.equal(surprise.detectedEmotion, 'surprise');
  assert.equal(surprise.autoClipName, 'Auto Surprise');
});

test('selectAnimationForSituation handles Hindi and Urdu emotional dialogue', () => {
  assert.equal(inferExpressionPresetFromText('मुझे बहुत डर लग रहा है भूत आ गया'), 'fear');
  assert.equal(inferExpressionPresetFromText('मैं आज बहुत खुश हूँ शानदार जीत'), 'happy');
  assert.equal(inferExpressionPresetFromText('یہ بہت جذباتی اور اداس لمحہ ہے رونا آ گیا'), 'cry');
});

test('pickBestAvailableClipName prefers matching embedded clips before procedural Auto clips', () => {
  const fearSel = selectAnimationForSituation({ text: 'Run! Ghost horror nightmare!', speaking: true });
  assert.equal(
    pickBestAvailableClipName(['Idle', 'Terrified_Reaction', 'Auto Fear', 'Auto Idle'], fearSel),
    'Terrified_Reaction'
  );
  assert.equal(
    pickBestAvailableClipName(['Idle', 'Auto Fear', 'Auto Idle'], fearSel),
    'Auto Fear'
  );
});
