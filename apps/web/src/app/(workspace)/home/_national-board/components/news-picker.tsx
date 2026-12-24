/** @module 책임: 지도와 목록에 보일 소식(모두·새 공고·결과)을 고르는 단추를 전국 건수와 함께 그린다. */
'use client';

import type { IntakeRegionCounts } from '@/api/intake';
import { FlowText } from '@/shared/ui/flow-number';
import { PickedMark, useMarkTrail } from '@/shared/ui/picked-mark';
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group';

import type { IntakeLane } from '@/app/(workspace)/home/_utils/intake-mark';
import { cn } from '@/shared/lib/cn';
import {
  NEWS_KINDS,
  NEWS_NAME,
  newsCount,
  newsCountText,
  newsDigits,
  type NewsKind
} from '../utils/news';
import { TILE_FOCUS } from '../utils/tile-focus';

export function NewsPicker({
  totals,
  unreadLanes,
  picked,
  onPick
}: {
  readonly totals: IntakeRegionCounts;
  /** 소식을 읽지 못한 갈래다. */
  readonly unreadLanes: readonly IntakeLane[];
  readonly picked: NewsKind;
  readonly onPick: (kind: NewsKind) => void;
}) {
  const mark = useMarkTrail();
  return (
    <ToggleGroup
      data-slot='news-picker'
      aria-label='볼 소식'
      value={[picked]}
      // 고른 단추를 다시 누르면 빈 값이 온다. 늘 하나는 골라져 있다.
      onValueChange={([next]) => onPick(NEWS_KINDS.find((kind) => kind === next) ?? picked)}
    >
      {NEWS_KINDS.map((kind) => {
        const count = newsCount(totals, kind);
        return (
          <ToggleGroupItem
            key={kind}
            value={kind}
            aria-label={`${NEWS_NAME[kind]} ${newsCountText(count, kind, unreadLanes)}`}
            className={cn(
              'pressable relative isolate h-10 cursor-pointer gap-1.5 rounded-nav px-3.5 text-control font-semibold whitespace-nowrap text-tile-sub hover:bg-transparent hover:text-tile-ink aria-pressed:z-1 aria-pressed:bg-transparent aria-pressed:text-tile-ink max-lg:h-11 max-lg:flex-1 max-lg:px-2 dark:aria-pressed:text-tile-ground',
              TILE_FOCUS
            )}
          >
            {/* 어두운 화면에서는 판 색이 칸 색과 거의 같아 고른 단추가 보이지 않는다. 글자색을 바탕으로 쓴다. */}
            {kind === picked ? (
              <PickedMark
                trail={mark}
                className='-z-1 rounded-[inherit] bg-panel shadow-sm dark:bg-tile-ink'
              />
            ) : null}
            {NEWS_NAME[kind]}
            <FlowText roll='digits' className='text-heading font-bold tracking-number tabular-nums'>
              {newsDigits(count, kind, unreadLanes)}
            </FlowText>
          </ToggleGroupItem>
        );
      })}
    </ToggleGroup>
  );
}
