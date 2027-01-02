/** @module 책임: 투찰 기록의 첫 칸들과 같은 자리에 빈 색 칸을 놓는다. */
import '@/shared/ui/expand-board/expand-board.css';

import { RecordFrame } from './record-frame';

const TILES = [
  { tone: 'blue', height: 'h-72' },
  { tone: 'amber', height: 'h-112' },
  { tone: 'sky', height: 'h-80' }
] as const;

export function RecordScreenSkeleton() {
  return (
    <RecordFrame>
      <p role='status' className='sr-only'>
        투찰 기록을 불러오고 있어요
      </p>
      {TILES.map(({ tone, height }) => (
        <div
          key={tone}
          aria-hidden
          data-slot='record-tile'
          data-tile-tone={tone}
          className={`${height} animate-pulse`}
        />
      ))}
    </RecordFrame>
  );
}
