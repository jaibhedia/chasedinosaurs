import { GameMap } from '@/store/gameStore';

export const gameMaps: GameMap[] = [
  {
    id: 'map-1',
    name: 'Summer Plains',
    description: 'Race across bridges or cut through the creek.',
    width: 2200,
    height: 1200,
  },
  {
    id: 'fjord',
    name: 'Frostbite Fjord',
    description: 'Drift around the ice loops or cut through the pines.',
    width: 5760,
    height: 3584,
  },
  {
    id: 'inferno',
    name: 'Inferno Keep',
    description: 'Race the drawbridges or flank through the fortress.',
    width: 5760,
    height: 3584,
  },
  {
    id: 'ruins',
    name: 'Whispering Ruins',
    description: 'Trigger shortcuts, recharge at fountains and bait guardian slams.',
    width: 5760,
    height: 3584,
  },
];
