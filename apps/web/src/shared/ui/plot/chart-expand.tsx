/**
 * @module 책임: 화면 안 그림을 크게 보는 판(AppDialog `expand`)의 틀과 닫기 — 화면 띠 끝의 `크게 보기` 아이콘, 판 띠 끝의 `−`·`+`·`전체 보기`·
 * `작게 보기` 아이콘, Esc 한 번에 한 가지 일(짚기 풀기 → 확대 풀기 → 닫기), 판 아래 범위 줄과 낭독기 알림, 그림이 사라진 자리의 닫기
 * (`ClearChartExpand`) — 를 쥔다. 주소 수명은 `use-chart-expand-history`가, 판 안의 그림·띠 갈래는 부르는 화면이 준다(screen-system §9.6).
 */
'use client';

import { type ReactNode, useEffect, useEffectEvent, useRef, useState } from 'react';

import {
  AppDialog,
  type AppDialogChangeDetails,
  AppDialogHeader,
  AppDialogTitle
} from '@/shared/ui/app-dialog';
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';

import { PlotBand } from './plot-band';
import { type ChartExpandKeep, useChartExpandHistory } from './use-chart-expand-history';
import type { ZoomControl } from './zoom-layer';

export type { ChartExpandKeep } from './use-chart-expand-history';

/** 띠 끝 아이콘 단추 꼴이다. `PlotBand`의 `⋯` 단추와 같은 28 칸·회색 아이콘이다. */
const ICON_BUTTON = 'w-7 bg-transparent px-0 text-ink-3 focus-visible:outline-ink-1';
/** 띠 폭이 448(`@md`) 아래면 숨긴다. 접고 펴기는 띠의 폭 질의가 정한다(§9.6, JS로 폭을 재지 않는다). */
const NARROW_HIDDEN = 'hidden @md/plot-band:inline-flex';

function BandIcon({
  label,
  title = label,
  disabled = false,
  className,
  onClick,
  children
}: {
  readonly label: string;
  readonly title?: string;
  readonly disabled?: boolean;
  readonly className?: string;
  readonly onClick: () => void;
  readonly children: ReactNode;
}) {
  return (
    // 누를 수 없게 바뀌어도 초점을 잃지 않는다 — `전체 보기`를 누르면 곧 누를 수 없게 되는데 초점이 문서 처음으로 튀면 안 된다.
    <Button
      variant='chip'
      aria-label={label}
      title={title}
      disabled={disabled}
      focusableWhenDisabled
      className={cn(ICON_BUTTON, className)}
      onClick={onClick}
    >
      {children}
    </Button>
  );
}

interface ChartExpandProps {
  /** 판 머리 제목이다(예: `경남 김해시 제한 공고의 낙찰 값`). */
  readonly title: string;
  /** 판 띠 왼쪽 무리(보기·기간 분절 단추)다. */
  readonly band: ReactNode;
  /** 판 띠의 조건 단추다. 좁은 띠에서는 `⋯` 판으로 접힌다(`PlotBand`의 `more`·`folded`·`moreLabel`). */
  readonly more?: ReactNode;
  readonly folded?: ReactNode;
  readonly moreLabel?: string;
  /** 판 안 그림의 확대 상태다. 띠 단추와 Esc가 쓴다. */
  readonly zoom: ZoomControl;
  /** 판 아래 줄의 가로 범위 글이다. 확대하지 않았으면 전체 범위다. */
  readonly rangeText: string;
  /** 판 안에서 바꿀 수 있는 검색 값이다. 닫을 때 쌓은 주소 칸을 지운 뒤 이 값을 다시 쓴다. */
  readonly keep: ChartExpandKeep;
  /** 그림 칸이다. 판의 남은 세로 자리를 다 채운다. */
  readonly children: ReactNode;
}

export function ChartExpand({
  title,
  band,
  more,
  folded,
  moreLabel,
  zoom,
  rangeText,
  keep,
  children
}: ChartExpandProps) {
  const history = useChartExpandHistory(keep);
  const { open } = history;
  // 확대를 풀었다는 알림이다. 다시 확대하면 비운다 — 같은 글이면 낭독기가 두 번째 알림을 읽지 않는다.
  const [announce, setAnnounce] = useState('');
  if (zoom.zoomed && announce !== '') setAnnounce('');
  const resetZoom = () => {
    zoom.reset();
    setAnnounce('확대를 풀었어요');
  };
  // 뒤로 가기나 주소로 닫혀도 확대 범위를 비우고 쌓은 칸 기억을 버린다. 단추로 닫은 것과 같은 끝을 지난다.
  const onClosed = useEffectEvent(() => {
    history.forget();
    zoom.reset();
    setAnnounce('');
  });
  const wasOpen = useRef(open);
  useEffect(() => {
    if (wasOpen.current && !open) onClosed();
    wasOpen.current = open;
  }, [open]);
  const close = () => void history.leave();
  const onOpenChange = (next: boolean, details?: AppDialogChangeDetails) => {
    if (next) {
      history.openPushed();
      return;
    }
    // 그림이 Esc를 먼저 썼으면(짚은 막대·점 풀기) 판은 그대로 둔다 — Esc 한 번은 한 가지 일만 한다.
    if (details?.event?.defaultPrevented === true) {
      details.cancel();
      return;
    }
    if (details?.reason === 'escape-key' && zoom.zoomed) {
      details.cancel();
      resetZoom();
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
      {/* 휴대폰 화면 전체 판은 아래 줄이 홈 막대에 깔리지 않게 안전 여백만큼 띄운다. */}
      <div className='flex min-h-0 flex-1 flex-col gap-3 px-6 pb-[max(--spacing(3),env(safe-area-inset-bottom))] max-sm:px-4'>
        {/* 화면 안 그림과 같은 띠다. 오른쪽 끝 판 다루기 자리에 확대 단추 셋과 `작게 보기`가 선다 — 휠·단축키를 모르는 분의 길이다(§9.6). */}
        <PlotBand
          more={more}
          folded={folded}
          moreLabel={moreLabel}
          end={
            <>
              {/* 좁은 띠(375)에는 −·+가 들지 않아 보기·기간과 `전체 보기`·`작게 보기`만 남긴다 — 그 폭에서는 끌어 확대한다. */}
              <BandIcon
                label='축소'
                disabled={!zoom.zoomed}
                className={NARROW_HIDDEN}
                onClick={zoom.zoomOut}
              >
                <Icons.minus aria-hidden='true' className='size-4' />
              </BandIcon>
              <BandIcon
                label='확대'
                disabled={!zoom.canZoomIn}
                className={NARROW_HIDDEN}
                onClick={zoom.zoomIn}
              >
                <Icons.add aria-hidden='true' className='size-4' />
              </BandIcon>
              <BandIcon label='전체 보기' disabled={!zoom.zoomed} onClick={resetZoom}>
                <Icons.zoomReset aria-hidden='true' className='size-4' />
              </BandIcon>
              {/* 확대 중 Esc는 확대부터 풀므로 그때는 단축키를 적지 않는다. */}
              <BandIcon
                label='작게 보기'
                title={zoom.zoomed ? '작게 보기' : '작게 보기 (Esc)'}
                onClick={close}
              >
                <Icons.minimize aria-hidden='true' className='size-4' />
              </BandIcon>
            </>
          }
        >
          {band}
        </PlotBand>
        {/* 그림 칸의 가장 낮은 높이는 범례 두 줄·가로축 이름·그림 최소 높이(160)가 다 드는 240이다. 낮은 창(375×667)에서도 넘치지 않는다. */}
        <div className='flex min-h-60 flex-1 flex-col'>{open ? children : null}</div>
        <p
          data-slot='chart-expand-range'
          className='flex min-h-8 items-center border-t border-line pt-1.5 text-table text-ink-3 tabular-nums'
        >
          {zoom.zoomed ? (
            <>
              확대 중&nbsp;<b className='font-semibold text-ink-1'>{rangeText}</b>
            </>
          ) : (
            rangeText
          )}
        </p>
        <span role='status' className='sr-only'>
          {announce}
        </span>
      </div>
    </AppDialog>
  );
}

/**
 * 그림이 사라진 자리(표본 모자람·읽기 실패·조건에 맞는 공고 없음)에 둔다. 판 안에서 기간·조건을 바꿔 그림이 빠지면 판도 함께 사라진다 —
 * 그때 판을 닫힘 경로로 보낸다: 쌓은 주소 칸을 지우고 바꾼 값을 다시 쓰며, 문서 처음으로 떨어진 초점을 `focusId` 자리(판 제목·본문)로 옮긴다.
 * 주소에 `big`이 남으면 다음에 그림이 돌아올 때 판이 저절로 열린다.
 */
export function ClearChartExpand({
  keep,
  focusId = 'main-content'
}: {
  readonly keep: ChartExpandKeep;
  /** 초점을 받을 요소 id다. 요소는 `tabIndex={-1}`을 가진다. 비우면 화면 본문(`main-content`)이다. */
  readonly focusId?: string;
}) {
  const history = useChartExpandHistory(keep);
  // 열린 판 하나에 한 번만 닫는다 — 효과가 두 번 돌면(개발 모드) 두 번째가 지운 칸 앞의 주소를 또 바꾼다.
  const left = useRef(false);
  const leave = useEffectEvent(() => {
    void history.leave();
    // 판이 없어진 뒤 초점이 문서 처음에 떨어졌을 때만 옮긴다 — 사용자가 이미 다른 곳에 둔 초점은 건드리지 않는다.
    window.requestAnimationFrame(() => {
      const active = document.activeElement;
      if (active === null || active === document.body) document.getElementById(focusId)?.focus();
    });
  });
  useEffect(() => {
    if (!history.open) {
      left.current = false;
      return;
    }
    if (left.current) return;
    left.current = true;
    leave();
  }, [history.open]);
  return null;
}

/** 판 안 그림이 쓰는 최소 높이(px)다. 위 그림 칸 최저(240)에서 범례 두 줄(48)·가로축 이름(20)·틈을 뺀 높이 안이다. */
export const EXPAND_PLOT_MIN_PX = 160;
