/**
 * @module 책임: 상위 열 줄 아래에 내 사업장 순위를 잇는다. 앞선 몇 곳은 늘 보이고 나머지는 `더 보기`로 그 아래에 편다. 펴도 위 열 줄의 높이는 그대로이고, 단추는
 * 늘 목록 끝에 있어 초점이 단추를 따라간다.
 */
'use client';

import { useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';

import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';
import { useRevealPick } from '@/shared/ui/expand-board/use-reveal-pick';
import { FlowText } from '@/shared/ui/flow-number';
import { Icons } from '@/shared/ui/icons';

import type { OwnRank, OwnRanks } from '../utils/present-race';

const LIST = 'flex flex-wrap items-center gap-x-7 text-label';
const TOGGLE = '-ml-2 gap-1 px-2 text-ink-2 max-lg:h-11';

export function OwnRanksBelow({
  own,
  picked,
  isPickedBelow,
  children
}: {
  readonly own: OwnRanks;
  /** 고른 업체다. 접은 칸에서 내 사업장을 눌러 왔을 때 여기 있다. */
  readonly picked: string | null;
  /** 고른 업체가 상위 열 줄에 없어 이 목록에만 있다. */
  readonly isPickedBelow: boolean;
  /** 상위 열 줄이다. 남는 높이를 다 쓴다. */
  readonly children: ReactNode;
}) {
  const [opened, setOpened] = useState(false);
  const more = useRef<HTMLButtonElement>(null);
  const fold = useRef<HTMLButtonElement>(null);
  // 1위는 늘 보이는 자리라, 접은 칸에서 아래쪽 줄을 골라 온 때만 옮겨진다.
  const reveal = useRevealPick(picked !== null);
  const isDue = useRef(isPickedBelow);
  const isPicked = ({ supplierPartyId }: OwnRank) =>
    supplierPartyId !== null && supplierPartyId === picked;

  /** 휴대폰에서는 흰 판이 아니라 칸 전체가 스크롤해 `useRevealPick`이 닿지 않는다. 골라 온 줄이 화면 아래에 있으면 그만큼만 한 번 내린다. */
  function showPicked(line: HTMLLIElement | null) {
    if (line === null || !isDue.current) return;
    isDue.current = false;
    line.scrollIntoView({ block: 'nearest' });
  }

  /**
   * 초점은 누를 때만 옮긴다. 단추가 그려질 때마다 옮기면 사업장을 바꾸거나 달을 넘기는 동안 다른 곳의 초점을 빼앗는다. 옮겨 갈 단추가 보인 뒤라야 초점을 받고,
   * 폈을 때는 판도 그 자리까지 내려가 나온 줄이 보인다.
   */
  function toggle(next: boolean) {
    flushSync(() => setOpened(next));
    (next ? fold : more).current?.focus();
  }

  return (
    <>
      {/* 열 줄과 내 사업장 줄이 판 하나에 함께 들어온다. 줄이 누를 높이(32px)보다 낮아질 만큼 낮은 판에서만 스크롤한다. */}
      <div ref={reveal} className='flex min-h-full flex-col gap-1.5 px-2.5'>
        {children}
        {own.first.length === 0 ? null : (
          <ul aria-label='내 사업장 순위' className={cn(LIST, 'border-t border-line pt-1.5')}>
            {own.first.map((each) => (
              <OwnLine
                key={each.businessId}
                own={each}
                picked={isPicked(each)}
                onPicked={showPicked}
              />
            ))}
            {own.rest.length === 0 ? null : (
              <li>
                <Button
                  ref={more}
                  variant='ghost'
                  size='sm'
                  aria-expanded={opened}
                  className={cn(TOGGLE, opened && 'invisible')}
                  onClick={() => toggle(true)}
                >
                  내 사업장 {formatCount(own.rest.length, '곳')} 더 보기
                  <Icons.chevronDown aria-hidden />
                </Button>
              </li>
            )}
          </ul>
        )}
      </div>
      {opened && own.rest.length > 0 ? (
        <ul aria-label='나머지 내 사업장 순위' className={cn(LIST, 'px-2.5')}>
          {own.rest.map((each) => (
            <OwnLine key={each.businessId} own={each} picked={isPicked(each)} />
          ))}
          <li>
            <Button
              ref={fold}
              variant='ghost'
              size='sm'
              aria-expanded
              className={TOGGLE}
              onClick={() => toggle(false)}
            >
              접기
              <Icons.chevronUp aria-hidden />
            </Button>
          </li>
        </ul>
      ) : null}
    </>
  );
}

function OwnLine({
  own: { name, rank, count },
  picked,
  onPicked
}: {
  readonly own: OwnRank;
  readonly picked: boolean;
  /** 고른 줄이 그려지면 그 줄을 받는다. */
  readonly onPicked?: (line: HTMLLIElement | null) => void;
}) {
  return (
    <li
      ref={picked ? onPicked : undefined}
      aria-current={picked || undefined}
      className={cn(
        'flex h-7 min-w-0 scroll-mb-6 items-center gap-1.5 rounded-chip',
        picked && 'outline-2 outline-offset-2 outline-brand-strong'
      )}
    >
      <span className='truncate font-semibold text-brand-strong'>{name}</span>
      {rank === null ? null : (
        <b className='text-subhead font-bold text-brand-strong tabular-nums'>
          <FlowText>{`${rank}위`}</FlowText>
        </b>
      )}
      <span className='text-ink-3 tabular-nums'>
        <FlowText>{formatCount(count)}</FlowText>
      </span>
    </li>
  );
}
