/**
 * @module 책임: 상태 사전의 그림 열쇠와 숫자 카드의 3D 그림 이름을 web의 그림 파일(`public/states`)에 잇고, 전체 화면 그림은 첫 장면(Fluent 3D 정지)을 먼저 보인 뒤
 * 상태에 들어왔을 때 움직이는 그림(Fluent Animated, 한 번 재생)을 불러온다. OS 움직임 줄이기 설정과 상관없이 같다(#863).
 */
'use client';

import type { ArtKey } from '@eatbid/state-words';
import Image from 'next/image';
import { useEffect, useState } from 'react';

import { cn } from '@/shared/lib/cn';

interface PageArtFiles {
  readonly still: string;
  readonly animated: string;
}

/**
 * 그림을 고른 전체 화면 열쇠만 파일이 있다. 사전(`ART_SOURCES`)에 원천이 없는 열쇠는 그림 없이 글만 그린다 — 시험이 이 표의 열쇠가
 * 모두 사전에 원천을 가졌는지 본다. 움직이는 그림은 한 번만 재생하도록 반복 횟수를 1로 둔 파일이다(state-words §5).
 */
export const PAGE_ART_FILES: Readonly<Partial<Record<ArtKey, PageArtFiles>>> = {
  'not-found': { still: '/states/not-found.png', animated: '/states/not-found.webp' },
  failed: { still: '/states/failed.png', animated: '/states/failed.webp' },
  offline: { still: '/states/offline.png', animated: '/states/offline.webp' }
};

/**
 * 숫자 카드와 홈 빈 상태에 두는 3D 그림이다(PDR-0035 결정 2, 홈과 공고 상세만). 상태 그림과 같은 Microsoft Fluent Emoji 3D(MIT,
 * `public/states/LICENSE-fluentui-emoji.txt`)이고 움직이지 않는다. 화면은 가벼운 `webp`(3~8KB)를 쓰고, `png`는 원본(256px)을 그대로 둔
 * 출처본이다. 그림은 꾸밈이라 쓰는 자리가 대체 글을 비운다(`alt=""`). 그리는 부품은 숫자 카드(#1177)가 소유한다.
 */
export const FIGURE_ART_FILES = {
  calendar: { webp: '/states/calendar.webp', png: '/states/calendar.png' },
  stopwatch: { webp: '/states/stopwatch.webp', png: '/states/stopwatch.png' },
  trophy: { webp: '/states/trophy.webp', png: '/states/trophy.png' },
  sparkles: { webp: '/states/sparkles.webp', png: '/states/sparkles.png' },
  bullseye: { webp: '/states/bullseye.webp', png: '/states/bullseye.png' },
  'hot-beverage': { webp: '/states/hot-beverage.webp', png: '/states/hot-beverage.png' },
  'busts-in-silhouette': {
    webp: '/states/busts-in-silhouette.webp',
    png: '/states/busts-in-silhouette.png'
  },
  'bar-chart': { webp: '/states/bar-chart.webp', png: '/states/bar-chart.png' }
} as const;

export type FigureArt = keyof typeof FIGURE_ART_FILES;

/**
 * 3D 그림 한 장이다. 숫자 카드(44·76)와 빈 상태(64·96)가 같은 꼴로 쓴다 — 꾸밈이라 대체 글을 비우고, 끌거나 고를 수 없게 둔다.
 */
export function FigureImage({
  figure,
  size,
  className
}: {
  readonly figure: FigureArt;
  readonly size: number;
  readonly className?: string;
}) {
  return (
    <Image
      src={FIGURE_ART_FILES[figure].webp}
      alt=''
      aria-hidden
      width={size}
      height={size}
      unoptimized
      draggable={false}
      data-figure={figure}
      className={cn('pointer-events-none select-none', className)}
    />
  );
}

const SIZE = 112;

/**
 * 움직이는 그림은 한 장이 수백 KB라 `loading="lazy"`로 미리 받지 않고, 상태에 들어온 뒤에야 받는다. 다 받은 다음에 바꿔 끼워 첫 장면이
 * 빈칸으로 깜빡이지 않게 한다. 그림은 꾸밈이라 대체 글을 비우고 제목이 뜻을 말한다(§5).
 */
export function PageStateArt({
  art,
  className
}: {
  readonly art: ArtKey;
  readonly className?: string;
}) {
  const files = PAGE_ART_FILES[art];
  const [animatedReady, setAnimatedReady] = useState(false);
  // 끊긴 뒤에 처음 그리는 그림(대개 `offline`)은 받을 길이 없다. 깨진 그림 틀을 두지 않고 블록 단처럼 글만 남긴다.
  const [broken, setBroken] = useState(false);

  useEffect(() => {
    if (files === undefined) return;
    const preload = new window.Image();
    const ready = () => setAnimatedReady(true);
    preload.addEventListener('load', ready, { once: true });
    preload.src = files.animated;
    return () => preload.removeEventListener('load', ready);
  }, [files]);

  if (files === undefined || broken) return null;
  return (
    <Image
      src={animatedReady ? files.animated : files.still}
      alt=''
      aria-hidden
      width={SIZE}
      height={SIZE}
      unoptimized
      draggable={false}
      data-slot='state-art'
      data-art={art}
      data-playing={animatedReady ? 'true' : 'false'}
      onError={() => setBroken(true)}
      className={cn('size-28 select-none', className)}
    />
  );
}
