export interface FreeAvatarPreset {
  id: string;
  name: string;
  subtitle: string;
  fileName: string;
  url: string;
  sizeLabel: string;
  sourceLabel: string;
  tags: string[];
  accentColor: string;
}

/**
 * Bundled open-sample rigged .GLB avatars verified from the official Three.js
 * examples repository (served locally from /models/* for instant zero-CORS load).
 */
export const FREE_READY_AVATARS: FreeAvatarPreset[] = [
  {
    id: 'michelle',
    name: 'Michelle',
    subtitle: 'Realistic human female presenter',
    fileName: 'Michelle.glb',
    url: '/models/Michelle.glb',
    sizeLabel: '3.2 MB',
    sourceLabel: 'Mixamo · Three.js',
    tags: ['Realistic Human', 'Rigged', 'Animated'],
    accentColor: '#F472B6',
  },
  {
    id: 'xbot',
    name: 'Xbot',
    subtitle: 'Clean stylized humanoid',
    fileName: 'Xbot.glb',
    url: '/models/Xbot.glb',
    sizeLabel: '2.8 MB',
    sourceLabel: 'Mixamo · Three.js',
    tags: ['Humanoid', 'Rigged', 'Animations'],
    accentColor: '#22D3EE',
  },
  {
    id: 'soldier',
    name: 'Soldier',
    subtitle: 'Realistic tactical human',
    fileName: 'Soldier.glb',
    url: '/models/Soldier.glb',
    sizeLabel: '2.1 MB',
    sourceLabel: 'Mixamo · Three.js',
    tags: ['Realistic Human', 'Idle / Walk', 'Rigged'],
    accentColor: '#34D399',
  },
  {
    id: 'robot_expressive',
    name: 'Robot Expressive',
    subtitle: 'Animated bot with facial morphs',
    fileName: 'RobotExpressive.glb',
    url: '/models/RobotExpressive.glb',
    sizeLabel: '454 KB',
    sourceLabel: 'Three.js Samples',
    tags: ['Morphs', 'Lip-Sync', 'Lightweight'],
    accentColor: '#FBBF24',
  },
];
