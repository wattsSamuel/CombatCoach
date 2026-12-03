export const combatStyles = [
  'All styles',
  'Boxing',
  'Kickboxing',
  'Muay Thai',
  'MMA',
] as const;

export type CombatStyle = Exclude<(typeof combatStyles)[number], 'All styles'>;

export type Technique = {
  name: string;
  styles: readonly CombatStyle[];
};

export const techniques: Record<string, Technique[]> = {
  Punches: [
    { name: 'Jab', styles: ['Boxing', 'Kickboxing', 'Muay Thai', 'MMA'] },
    { name: 'Body Jab', styles: ['Boxing', 'Kickboxing', 'Muay Thai', 'MMA'] },
    { name: 'Cross', styles: ['Boxing', 'Kickboxing', 'Muay Thai', 'MMA'] },
    { name: 'Body Cross', styles: ['Boxing', 'Kickboxing', 'Muay Thai', 'MMA'] },
    { name: 'Lead Hook', styles: ['Boxing', 'Kickboxing', 'Muay Thai', 'MMA'] },
    { name: 'Body Lead Hook', styles: ['Boxing', 'Kickboxing', 'Muay Thai', 'MMA'] },
    { name: 'Rear Hook', styles: ['Boxing', 'Kickboxing', 'Muay Thai', 'MMA'] },
    { name: 'Body Rear Hook', styles: ['Boxing', 'Kickboxing', 'Muay Thai', 'MMA'] },
    { name: 'Lead Uppercut', styles: ['Boxing', 'Kickboxing', 'Muay Thai', 'MMA'] },
    { name: 'Rear Uppercut', styles: ['Boxing', 'Kickboxing', 'Muay Thai', 'MMA'] },
  ],

  Kicks: [
    { name: 'Lead Low Kick', styles: ['Kickboxing', 'Muay Thai', 'MMA'] },
    { name: 'Rear Low Kick', styles: ['Kickboxing', 'Muay Thai', 'MMA'] },
    { name: 'Lead Body Kick', styles: ['Kickboxing', 'Muay Thai', 'MMA'] },
    { name: 'Rear Body Kick', styles: ['Kickboxing', 'Muay Thai', 'MMA'] },
    { name: 'Head Kick', styles: ['Kickboxing', 'Muay Thai', 'MMA'] },
    { name: 'Switch Kick', styles: ['Kickboxing', 'Muay Thai', 'MMA'] },
  ],

  Teeps: [
    { name: 'Lead Teep', styles: ['Kickboxing', 'Muay Thai', 'MMA'] },
    { name: 'Rear Teep', styles: ['Kickboxing', 'Muay Thai', 'MMA'] },
  ],

  Knees: [
    { name: 'Straight Knee', styles: ['Muay Thai', 'MMA'] },
    { name: 'Switch Knee', styles: ['Muay Thai', 'MMA'] },
    { name: 'Diagonal Knee', styles: ['Muay Thai', 'MMA'] },
    { name: 'Flying Knee', styles: ['Muay Thai', 'MMA'] },
  ],

  Elbows: [
    { name: 'Horizontal Elbow', styles: ['Muay Thai', 'MMA'] },
    { name: 'Upward Elbow', styles: ['Muay Thai', 'MMA'] },
    { name: 'Downward Elbow', styles: ['Muay Thai', 'MMA'] },
    { name: 'Spinning Elbow', styles: ['Muay Thai', 'MMA'] },
  ],

  Defence: [
    { name: 'Check', styles: ['Kickboxing', 'Muay Thai', 'MMA'] },
    { name: 'Slip', styles: ['Boxing', 'Kickboxing', 'Muay Thai', 'MMA'] },
    { name: 'Roll', styles: ['Boxing', 'Kickboxing', 'Muay Thai', 'MMA'] },
    { name: 'Parry', styles: ['Boxing', 'Kickboxing', 'Muay Thai', 'MMA'] },
    { name: 'Block', styles: ['Boxing', 'Kickboxing', 'Muay Thai', 'MMA'] },
    { name: 'Catch', styles: ['Kickboxing', 'Muay Thai', 'MMA'] },
  ],

  Footwork: [
    { name: 'Step Forward', styles: ['Boxing', 'Kickboxing', 'Muay Thai', 'MMA'] },
    { name: 'Step Back', styles: ['Boxing', 'Kickboxing', 'Muay Thai', 'MMA'] },
    { name: 'Pivot', styles: ['Boxing', 'Kickboxing', 'Muay Thai', 'MMA'] },
    { name: 'Switch Stance', styles: ['Boxing', 'Kickboxing', 'Muay Thai', 'MMA'] },
  ],

  Clinch: [
    { name: 'Clinch Entry', styles: ['Muay Thai', 'MMA'] },
    { name: 'Clinch Turn', styles: ['Muay Thai', 'MMA'] },
    { name: 'Clinch Knee', styles: ['Muay Thai', 'MMA'] },
    { name: 'Sweep', styles: ['Muay Thai', 'MMA'] },
  ],
};