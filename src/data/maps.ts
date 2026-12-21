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
    description: 'Drift faster on blue ice. Cut onto snow for grip.',
    width: 5760,
    height: 3584,
  },
  {
    id: 'inferno',
    name: 'Inferno Keep',
    description: 'Cross cooled lava. Dodge erupting vents.',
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
