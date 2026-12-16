/**
 * @module 책임: 화면 안 그림을 크게 보는 판(AppDialog `expand`)의 수명과 틀 — 주소 `big=1`로 열림을 실어 링크로 나누고 뒤로 가기로 닫기,
 * 확대 중 Esc는 확대부터 풀기, 닫으면 여는 단추로 초점 돌리기, 화면 띠 끝의 `크게 보기` 아이콘과 판 띠 끝의 `작게 보기`, 판 아래 확대 범위
 * 줄 — 을 쥔다. 판 안의 그림·띠 갈래는 부르는 화면이 준다(screen-system §9.6).
 */
'use client';

import { parseAsStringLiteral, useQueryState } from 'nuqs';
import { type ReactNode, useEffect, useRef } from 'react';

import {
  AppDialog,
  type AppDialogChangeDetails,
  AppDialogHeader,
  AppDialogTitle
} from '@/shared/ui/app-dialog';
import { Button } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';

import { PlotBand } from './plot-band';

const bigParser = parseAsStringLiteral(['1'] as const);

/** 띠 끝 아이콘 단추 꼴이다. `PlotBand`의 `⋯` 단추와 같은 28 칸·회색 아이콘이다. */
const ICON_BUTTON = 'w-7 bg-transparent px-0 text-ink-3 focus-visible:outline-ink-1';

interface ChartExpandProps {
  /** 판 머리 제목이다(예: `경남 김해시 제한 공고의 낙찰 값`). */
  readonly title: string;
  /** 판 띠 왼쪽 무리(보기·기간 분절 단추)다. */
  readonly band: ReactNode;
  /** 판 띠의 조건 단추다. 좁은 띠에서는 `⋯` 판으로 접힌다(`PlotBand`의 `more`·`folded`·`moreLabel`). */
  readonly more?: ReactNode;
  readonly folded?: ReactNode;
  readonly moreLabel?: string;
  /** 확대 중인가. 참이면 Esc를 한 번은 확대 풀기에 쓴다. */
  readonly zoomed: boolean;
  /** 판 아래 줄의 가로 범위 글이다. 확대하지 않았으면 전체 범위다. */
  readonly rangeText: string;
  readonly onResetZoom: () => void;
  /** 그림 칸이다. 판의 남은 세로 자리를 다 채운다. */
  readonly children: ReactNode;
}

export function ChartExpand({
  title,
  band,
  more,
  folded,
  moreLabel,
  zoomed,
  rangeText,
  onResetZoom,
  children
}: ChartExpandProps) {
  const [big, setBig] = useQueryState('big', bigParser);
  // 이 화면에서 단추로 열었으면 열 때 주소를 한 칸 쌓았다. 닫을 때 그 칸을 되돌려(뒤로 가기) 뒤로 가기 한 번이 판만 닫게 한다.
  // 링크로 바로 열린 판은 쌓은 칸이 없어 주소에서 지운다.
  const pushed = useRef(false);
  const openedSearch = useRef('');
  const resetRef = useRef(onResetZoom);
  useEffect(() => {
    resetRef.current = onResetZoom;
  });
  const open = big === '1';
  // 뒤로 가기나 주소로 닫혀도 확대 범위를 비운다. 단추로 닫은 것과 같은 끝을 지난다.
  const wasOpen = useRef(open);
  useEffect(() => {
    if (wasOpen.current && !open) {
      pushed.current = false;
      resetRef.current();
    }
    wasOpen.current = open;
  }, [open]);
  const close = () => {
    // 열고 나서 판 안에서 보기·기간을 바꿨으면 쌓은 칸을 되돌릴 때 바꾼 것까지 되돌아간다. 그때는 `big`만 지워 바꾼 상태를 지킨다.
    const unchanged = pushed.current && window.location.search === openedSearch.current;
    pushed.current = false;
    if (unchanged) {
      window.history.back();
      return;
    }
    void setBig(null, { history: 'replace' });
  };
  const onOpenChange = (next: boolean, details?: AppDialogChangeDetails) => {
    if (next) {
      pushed.current = true;
      void setBig('1', { history: 'push' }).then(() => {
        openedSearch.current = window.location.search;
      });
      return;
    }
    if (details?.reason === 'escape-key' && zoomed) {
      details.cancel();
      onResetZoom();
      return;
    }
    close();
  };
  return (
    <AppDialog
      variant='expand'
      open={open}
      onOpenChange={onOpenChange}
      trigger={
        <Button variant='chip' aria-label='크게 보기' title='크게 보기' className={ICON_BUTTON}>
          <Icons.maximize aria-hidden='true' className='size-4' />
        </Button>
      }
    >
      <AppDialogHeader className='max-sm:px-4'>
        <AppDialogTitle>{title}</AppDialogTitle>
      </AppDialogHeader>
      <div className='flex min-h-0 flex-1 flex-col gap-3 px-6 pb-3 max-sm:px-4'>
        {/* 화면 안 그림과 같은 띠다. 오른쪽 끝 판 다루기 자리에 여는 단추 대신 `작게 보기`가 선다(부품판 #998). */}
        <PlotBand
          more={more}
          folded={folded}
          moreLabel={moreLabel}
          end={
            <Button
              variant='chip'
              aria-label='작게 보기'
              title='작게 보기 (Esc)'
              className={ICON_BUTTON}
              onClick={close}
            >
              <Icons.minimize aria-hidden='true' className='size-4' />
            </Button>
          }
        >
          {band}
        </PlotBand>
        {/* 그림 칸의 가장 낮은 높이는 범례 두 줄·가로축 이름·그림 최소 높이(160)가 다 드는 240이다. 낮은 창(375×667)에서도 넘치지 않는다. */}
        <div className='flex min-h-60 flex-1 flex-col'>{open ? children : null}</div>
        <div className='flex min-h-8 items-center gap-2 border-t border-line pt-1.5 text-table text-ink-3'>
          {/* 확대가 풀리고 걸릴 때 낭독기가 알도록 범위 글만 알림 자리에 둔다(Esc 첫 번이 판을 닫지 않고 확대만 푼 까닭을 말한다). */}
          <span role='status' className='tabular-nums'>
            {zoomed ? (
              <>
                확대 중 <b className='font-semibold text-ink-1'>{rangeText}</b>
              </>
            ) : (
              rangeText
            )}
          </span>
          <Button variant='chip' className='ml-auto' disabled={!zoomed} onClick={onResetZoom}>
            전체 보기
          </Button>
        </div>
      </div>
    </AppDialog>
  );
}

/**
 * 그림이 사라진 자리(표본 모자람·읽기 실패)에 둔다. 판 안에서 기간을 바꿔 그림이 빠지면 판이 함께 사라지는데 주소에 `big`이 남으면
 * 다음에 그림이 돌아올 때 판이 저절로 열린다 — 그 전에 `big`을 지운다.
 */
export function ClearChartExpand() {
  const [big, setBig] = useQueryState('big', bigParser);
  useEffect(() => {
    if (big !== null) void setBig(null, { history: 'replace' });
  }, [big, setBig]);
  return null;
}

/** 판 안 그림이 쓰는 최소 높이(px)다. 위 그림 칸 최저(240)에서 범례 두 줄(48)·가로축 이름(20)·틈을 뺀 높이 안이다. */
export const EXPAND_PLOT_MIN_PX = 160;
