/**
 * @module 책임: 오늘 수집 칸 목록의 끝 자리를 그린다 — 다음 쪽이 있으면 칸 안에서 끝에 닿을 때 스스로 받고(무한 스크롤), 받는 동안 같은 높이의
 * 뼈대로 자리를 지키며, 다 받았으면 끝 표시와 `맨 위로`를 둔다.
 *
 * 자동 받기는 목록이 칸 안에서 스크롤할 때(넓은 틀의 고정 판)만 켠다. 휴대폰은 쪽 하나가 스크롤해 칸 아래 개찰 결과·지도가 이어지므로,
 * 끝에 닿을 때마다 받으면 그 아래로 영영 못 간다 — 거기서는 단추를 눌러야 받는다. 단추는 넓은 틀에서도 남겨 키보드·스크린리더가 다음
 * 쪽에 닿는 길이 된다.
 *
 * 흔들림 0: 끝 자리는 상태가 바뀌어도 높이가 같고(`today-lane-tail`), 판이 줄 수를 key로 달아 한 쪽을 다 받으면 새 요소로 선다. 새 줄은
 * 옛 끝 자리가 있던 곳을 채우고 옛 요소가 밀려 내려가지 않아 레이아웃 흔들림으로 세지 않는다.
 */
'use client';

import { useEffect, useRef, type RefObject } from 'react';

import { Button } from '@/shared/ui/button';
import { LoadingButton } from '@/shared/ui/loading-button';
import { Skeleton } from '@/shared/ui/skeleton';

export interface LaneTailProps {
  readonly more: {
    readonly loading: boolean;
    readonly failed: boolean;
    readonly load: () => void;
  } | null;
  /** 칸 안 스크롤 자리. 이 자리가 스스로 스크롤할 때만 자동으로 받는다. */
  readonly scrollRef: RefObject<HTMLDivElement | null>;
  /** 끝 표시 문장 `오늘 새 공고는 여기까지예요`. */
  readonly endText: string;
  /** 다음 쪽을 이어 받은 칸이다. 끝에 `맨 위로`를 둔다 — 크기를 재지 않고 받은 쪽 수로 가른다. */
  readonly extended: boolean;
  /** 단추로 받을 때만 부른다 — 받은 뒤 초점을 새 첫 줄로 옮기려고 지금 줄을 기억한다. 스크롤로 받을 때 초점을 옮기면 보던 자리가 튄다. */
  readonly onButtonLoad: () => void;
}

const FIRST_FOCUSABLE = '[data-key] a[href], [data-key] button:not([disabled])';

const scrollsItself = (element: HTMLElement) => {
  const overflow = getComputedStyle(element).overflowY;
  return overflow === 'auto' || overflow === 'scroll';
};

export function LaneTail({ more, scrollRef, endText, extended, onButtonLoad }: LaneTailProps) {
  return (
    <div className='today-lane-tail flex flex-col items-center justify-center gap-2 pt-3 pb-1'>
      {more === null ? (
        <LaneEnd scrollRef={scrollRef} text={endText} showTop={extended} />
      ) : more.loading ? (
        <LaneLoading />
      ) : (
        <LaneNext
          load={more.load}
          auto={!more.failed}
          scrollRef={scrollRef}
          onButtonLoad={onButtonLoad}
        />
      )}
    </div>
  );
}

function LaneNext({
  load,
  auto,
  scrollRef,
  onButtonLoad
}: {
  readonly load: () => void;
  /** 거짓이면 끝에 닿아도 받지 않고 단추만 둔다(받기 실패 뒤). */
  readonly auto: boolean;
  readonly scrollRef: RefObject<HTMLDivElement | null>;
  readonly onButtonLoad: () => void;
}) {
  const sentinel = useRef<HTMLDivElement>(null);
  // 받을 함수는 렌더마다 새로 온다. 관찰자는 마운트 때 한 번 달고 ref로 지금 함수를 부른다.
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  }, [load]);

  useEffect(() => {
    const root = scrollRef.current;
    const target = sentinel.current;
    if (!auto || root === null || target === null || !scrollsItself(root)) return;
    // 끝에서 줄 셋쯤 남았을 때 미리 받아 기다림이 눈에 덜 띄게 한다.
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        loadRef.current();
      },
      { root, rootMargin: '0px 0px 160px 0px' }
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [auto, scrollRef]);

  return (
    <div ref={sentinel} className='flex w-full justify-center'>
      <LoadingButton
        variant='neutral'
        size='md'
        loading={false}
        onClick={() => {
          onButtonLoad();
          load();
        }}
      >
        더 보기
      </LoadingButton>
    </div>
  );
}

function LaneLoading() {
  return (
    <div aria-busy='true' className='flex w-full flex-col gap-2 px-3'>
      <Skeleton className='h-5 w-3/5' />
      <Skeleton className='h-4 w-2/5' />
      <Skeleton className='h-5 w-1/2' />
      <span role='status' className='sr-only'>
        더 불러오는 중이에요
      </span>
    </div>
  );
}

function LaneEnd({
  scrollRef,
  text,
  showTop
}: {
  readonly scrollRef: RefObject<HTMLDivElement | null>;
  readonly text: string;
  readonly showTop: boolean;
}) {
  const toTop = () => {
    const root = scrollRef.current;
    if (root === null) return;
    if (scrollsItself(root)) root.scrollTop = 0;
    // 쪽이 스크롤하는 휴대폰은 초점이 옮겨 가며 그 줄을 화면에 들인다.
    root.querySelector<HTMLElement>(FIRST_FOCUSABLE)?.focus();
  };

  return (
    <>
      <p className='text-table text-ink-3'>{text}</p>
      {/* 첫 쪽만으로 끝난 칸은 위로 돌아갈 만큼 길지 않다. 자리는 끝 자리 높이가 지킨다. */}
      {showTop ? (
        <Button variant='ghost' size='chip' onClick={toTop}>
          맨 위로
        </Button>
      ) : null}
    </>
  );
}
