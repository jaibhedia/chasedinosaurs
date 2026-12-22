import { create } from 'zustand';
import { items, type Item } from '../../server/src/plains';
import { useGameStore } from '@/store/gameStore';
import { useIsTouchDevice } from '@/hooks/useIsTouchDevice';
import { useGamepadConnected } from '@/hooks/useGamepadConnected';

export interface PlainsHudState {
  held?: Item;
  active?: Item;
  seconds?: number;
  banner?: string;
  instruction?: string;
  showIntro?: boolean;
  meteorWarning?: boolean;
}
export const usePlainsHud = create<PlainsHudState>(() => ({}));
export function itemHint(item: Item, arena?: string) {
  if (item === 'feather' && arena === 'ruins') return 'Long-range gates';
  if (item === 'feather' && arena === 'inferno') return 'Glide over lava';
  if (item === 'feather' && arena === 'fjord') return 'Ice grip';
  return items[item].hint;
}
const activateItem = () => window.dispatchEvent(new Event('plains-use'));

export function PlainsHud() {
  const { held, active, seconds, banner, instruction, showIntro, meteorWarning } = usePlainsHud();
  const touch = useIsTouchDevice();
  const pad = useGamepadConnected();
  const side = useGameStore((s) => (s.stickSide === 'left' ? 'right' : 'left'));
  const paused = useGameStore((s) => s.paused);
  const arena = useGameStore((s) => s.selectedMap?.id);
  const playing = useGameStore((s) => s.gamePhase === 'playing');
  if (paused || !playing) return null;
  const icon = active ?? held;
  return (
    <>
      {meteorWarning && (
        <div
          aria-hidden
          className="fixed inset-0 pointer-events-none z-50 animate-pulse"
          style={{ boxShadow: arena === 'ruins'
            ? 'inset 0 0 9vmin 1vmin #8336dfaa, inset 0 0 2vmin #c28fff'
            : arena === 'fjord'
            ? 'inset 0 0 9vmin 1vmin #327ddabb, inset 0 0 2vmin #b5faff'
            : 'inset 0 0 9vmin 1vmin #f52b16ce, inset 0 0 2vmin #ff584a' }}
        />
      )}
      {(banner || showIntro) && (
        <div
          role="status"
          className="fixed z-[55] pointer-events-none left-1/2 -translate-x-1/2 px-chip px-3 py-1 whitespace-nowrap text-center leading-none"
          style={{ top: 'calc(env(safe-area-inset-top, 0px) + 72px)' }}
        >
          <div className="text-[#ffc93c] text-lg leading-none">{banner ?? 'Find items at cyan +'}</div>
          <div className="text-[#f4e7c3]">
            {instruction ?? (pad ? 'Press X to use' : touch ? 'Tap its icon to use' : 'Press E to use')}
          </div>
        </div>
      )}
      {icon && (
        <button
          type="button"
          onClick={activateItem}
          disabled={!!active}
          aria-label={`${active ? 'Active' : 'Use'} ${items[icon].name}`}
          className="fixed z-[60] px-panel flex gap-2 items-center px-2 py-1 text-[#f4e7c3] touch-manipulation"
          style={{
            bottom: 'calc(env(safe-area-inset-bottom, 0px) + 18px)',
            ...(touch
              ? { [side]: `calc(env(safe-area-inset-${side}, 0px) + 88px)` }
              : { left: '50%', transform: 'translateX(-50%)' }),
          }}
        >
          <img width={32} height={32} src={`${import.meta.env.BASE_URL}assets/plains/${icon}.png`} alt="" />
          <span className="flex flex-col text-left leading-none">
            <span className="text-[#ffc93c]">
              {active ? `${seconds}s` : pad ? '[X]' : touch ? 'Tap' : '[E]'} {itemHint(icon, arena)}
            </span>
            <span className="text-sm">{items[icon].name}</span>
          </span>
        </button>
      )}
    </>
  );
}
