export interface FreeAvatarPreset {
  id: string;
  name: string;
  subtitle: string;
  fileName: string;
  formatLabel: 'FBX' | 'GLB';
  url: string;
  sizeLabel: string;
  sourceLabel: string;
  tags: string[];
  accentColor: string;
}

/**
 * Bundled open-sample rigged .FBX & .GLB human avatars verified from the official
 * Three.js / Mixamo examples repository (served locally from /models/* for instant zero-CORS load).
 */
export const FREE_READY_AVATARS: FreeAvatarPreset[] = [
  {
    id: 'readyplayer_me',
    name: 'Ready Player Me',
    subtitle: 'Human avatar with facial morphs & eye rig',
    fileName: 'readyplayer_me.glb',
    formatLabel: 'GLB',
    url: '/models/readyplayer_me.glb',
    sizeLabel: '1.8 MB',
    sourceLabel: 'RPM · Three.js',
    tags: ['Lip-Sync Morphs', 'Eye Rig', 'Fingers'],
    accentColor: '#38BDF8',
  },
  {
    id: 'mixamo_human',
    name: 'Mixamo Human',
    subtitle: 'Full 66-bone FBX character with hand rig',
    fileName: 'mixamo_human.fbx',
    formatLabel: 'FBX',
    url: '/models/mixamo_human.fbx',
    sizeLabel: '3.0 MB',
    sourceLabel: 'Mixamo · FBX',
    tags: ['FBX', '66 Bones', 'Auto Emotions'],
    accentColor: '#A78BFA',
  },
  {
    id: 'samba_dancer',
    name: 'Mixamo Dancer',
    subtitle: 'Full 68-bone FBX character with eyes & dance',
    fileName: 'samba_dancer.fbx',
    formatLabel: 'FBX',
    url: '/models/samba_dancer.fbx',
    sizeLabel: '3.6 MB',
    sourceLabel: 'Mixamo · FBX',
    tags: ['FBX', 'Eyes & Fingers', 'Dance Clip'],
    accentColor: '#FB7185',
  },
  {
    id: 'michelle',
    name: 'Michelle',
    subtitle: 'Realistic human female presenter',
    fileName: 'Michelle.glb',
    formatLabel: 'GLB',
    url: '/models/Michelle.glb',
    sizeLabel: '3.2 MB',
    sourceLabel: 'Mixamo · Three.js',
    tags: ['Realistic Human', 'Rigged', 'Animated'],
    accentColor: '#F472B6',
  },
  {
    id: 'soldier',
    name: 'Soldier',
    subtitle: 'Realistic tactical human',
    fileName: 'Soldier.glb',
    formatLabel: 'GLB',
    url: '/models/Soldier.glb',
    sizeLabel: '2.1 MB',
    sourceLabel: 'Mixamo · Three.js',
    tags: ['Realistic Human', 'Idle / Walk', 'Rigged'],
    accentColor: '#34D399',
  },
  {
    id: 'xbot',
    name: 'Xbot',
    subtitle: 'Clean stylized humanoid with eye rig',
    fileName: 'Xbot.glb',
    formatLabel: 'GLB',
    url: '/models/Xbot.glb',
    sizeLabel: '2.8 MB',
    sourceLabel: 'Mixamo · Three.js',
    tags: ['Humanoid', 'Eye Rig', 'Animations'],
    accentColor: '#22D3EE',
  },
  {
    id: 'robot_expressive',
    name: 'Robot Expressive',
    subtitle: 'Animated bot with facial morphs',
    fileName: 'RobotExpressive.glb',
    formatLabel: 'GLB',
    url: '/models/RobotExpressive.glb',
    sizeLabel: '454 KB',
    sourceLabel: 'Three.js Samples',
    tags: ['Morphs', 'Lip-Sync', 'Lightweight'],
    accentColor: '#FBBF24',
  },
];
