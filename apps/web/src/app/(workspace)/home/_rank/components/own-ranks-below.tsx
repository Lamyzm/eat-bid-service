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
import { Icons } from '@/shared/ui/icons';

import type { OwnRank, OwnRanks } from '../utils/present-race';

const LIST = 'flex flex-wrap items-center gap-x-7 text-label';
const TOGGLE = '-ml-2 gap-1 px-2 text-ink-2';

/** 편 목록 끝의 `접기`로 초점을 옮긴다. 초점이 가면 판도 그 자리까지 내려가 나온 줄이 보인다. */
function focusOn(button: HTMLButtonElement | null) {
  button?.focus();
}

export function OwnRanksBelow({
  own,
  children
}: {
  readonly own: OwnRanks;
  /** 상위 열 줄이다. 남는 높이를 다 쓴다. */
  readonly children: ReactNode;
}) {
  const [opened, setOpened] = useState(false);
  const more = useRef<HTMLButtonElement>(null);

  function close() {
    // 숨어 있던 `더 보기`가 다시 보인 뒤라야 초점을 받는다.
    flushSync(() => setOpened(false));
    more.current?.focus();
  }

  return (
    <>
      {/* 열 줄과 내 사업장 줄이 판 하나에 함께 들어온다. 줄이 누를 높이(32px)보다 낮아질 만큼 낮은 판에서만 스크롤한다. */}
      <div className='flex min-h-full flex-col gap-1.5 px-2.5'>
        {children}
        {own.first.length === 0 ? null : (
          <ul aria-label='내 사업장 순위' className={cn(LIST, 'border-t border-line pt-0.5')}>
            {own.first.map((each) => (
              <OwnLine key={each.businessId} own={each} />
            ))}
            {own.rest.length === 0 ? null : (
              <li>
                <Button
                  ref={more}
                  variant='ghost'
                  size='sm'
                  aria-expanded={opened}
                  className={cn(TOGGLE, opened && 'invisible')}
                  onClick={() => setOpened(true)}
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
            <OwnLine key={each.businessId} own={each} />
          ))}
          <li>
            <Button
              ref={focusOn}
              variant='ghost'
              size='sm'
              aria-expanded
              className={TOGGLE}
              onClick={close}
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

function OwnLine({ own: { name, rank, count } }: { readonly own: OwnRank }) {
  return (
    <li className='flex h-7 min-w-0 items-center gap-1.5'>
      <span className='truncate font-semibold text-brand-strong'>{name}</span>
      {rank === null ? null : (
        <b className='text-subhead font-bold text-brand-strong tabular-nums'>{rank}위</b>
      )}
      <span className='text-ink-3 tabular-nums'>{formatCount(count)}</span>
    </li>
  );
}
