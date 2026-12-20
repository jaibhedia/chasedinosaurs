export interface GameObject {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  type: 'furniture' | 'wall' | 'hiding-spot';
  color: string;
  propType?: string;
  isPushable?: boolean;
  vx?: number;
  vy?: number;
  mass?: number;
}
