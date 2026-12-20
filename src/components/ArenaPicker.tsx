import { Flame, Snowflake, Trees } from 'lucide-react';
import { gameMaps } from '@/data/maps';

export function ArenaPicker({ id, select }: { id: string; select: (id: string) => void }) {
  return (
    <div role="group" aria-label="Arena" className="mx-auto w-full max-w-xl text-center">
      <div className="flex gap-2">
        {gameMaps.map((map) => {
          const cold = map.id === 'fjord';
          const hot = map.id === 'inferno';
          const Icon = hot ? Flame : cold ? Snowflake : Trees;
          const selected = hot
            ? 'bg-[#ff974d] text-[#421a21]'
            : cold
              ? 'bg-[#95ebfa] text-[#17345c]'
              : 'bg-[#a7d864] text-[#193313]';
          return (
            <button
              key={map.id}
              type="button"
              aria-pressed={id === map.id}
              data-testid={`arena-${map.id}`}
              onClick={() => select(map.id)}
              className={`pixel-border flex flex-1 min-w-0 flex-col items-center justify-center gap-1 p-1 short:flex-row short:text-sm font-bold leading-tight ${id === map.id ? selected : 'bg-[#4d2813] text-[#f4e7c3] hover:brightness-125'}`}
            >
              <Icon size={18} className="shrink-0" />
              {map.name}
            </button>
          );
        })}
      </div>
      <p className="mt-1 text-sm text-[#f4e7c3]">{gameMaps.find((map) => map.id === id)?.description}</p>
    </div>
  );
}
