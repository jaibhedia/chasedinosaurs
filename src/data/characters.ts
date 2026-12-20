import { Character } from '@/store/gameStore';

export const characters: Character[] = [
  {
    id: 'char-1',
    name: 'Doux',
    speed: 4.2,
    passive: 'Quick turns',
    color: '#FFB36B',
    spriteId: 'doux',
    powerUp: {
      name: 'Super Speed',
      description: 'Sprint at 1.6× speed for 1.5s.',
      duration: 1500,
      cooldown: 9000,
      type: 'speed-boost'
    }
  },
  {
    id: 'char-2',
    name: 'Mort',
    speed: 4,
    passive: 'Half knockback',
    color: '#8AA8FF',
    spriteId: 'mort',
    powerUp: {
      name: 'Quick Blast',
      description: 'Blast a cone ahead to push and slow rivals.',
      duration: 500, // the blast itself; the knockback and stun are set in gameScene (BLAST_*)
      cooldown: 7500,
      type: 'earthquake'
    }
  },
  {
    id: 'char-3',
    name: 'Tard',
    speed: 3.9,
    passive: 'Mud resistance',
    color: '#95D66E',
    spriteId: 'tard',
    powerUp: {
      name: 'Invincibility Shield',
      description: 'Block steals for 2s. Grabbing the egg pops it.',
      duration: 2000,
      cooldown: 10500,
      type: 'shield'
    }
  },
  {
    id: 'char-4',
    name: 'Vita',
    speed: 4.1,
    passive: 'Pickup radar',
    color: '#64C6A8',
    spriteId: 'vita',
    powerUp: {
      name: 'Blink',
      description: 'Blink through obstacles in your run direction.',
      duration: 350,
      cooldown: 8000,
      type: 'teleport'
    }
  },
  {
    id: 'char-5',
    name: 'Mira',
    speed: 4,
    passive: 'No footprints',
    color: '#E99AC8',
    spriteId: 'mira',
    powerUp: {
      name: 'Mirage',
      description: 'Split into three for 4s. Steer one while two decoys flee with matching eggs.',
      duration: 4000,
      cooldown: 14000,
      type: 'mirage'
    }
  },
];
