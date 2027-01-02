/**
 * @module 책임: 사진을 누르면 화면을 채워 크게 보이고, 그 안에서 앞뒤 사진으로 넘기거나 한 번 더 키우는 판을 소유한다(#1633). 사진은 여러 칸의 안쪽에
 * 흩어져 있어 어느 사진을 열었는지를 이 부품이 쥐고, 누르는 자리(`PhotoOpener`)는 번호만 안다.
 */
'use client';

import { createContext, use, useCallback, useState, type ReactNode } from 'react';

import { AppDialog, AppDialogTitle } from '@/shared/ui/app-dialog';
import { Button } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';

import { useBackCloses } from '../hooks/use-back-closes';
import type { ManualPhoto as ManualPhotoData } from '../utils/manual-photos';
import { ManualPhoto } from './manual-photo';
import { useSceneTurns } from './scene-turns';

import './photo-viewer.css';

export interface ViewerPhoto {
  readonly no: number;
  readonly title: ReactNode;
  readonly alt: string;
  readonly photo: ManualPhotoData;
}

const OpenPhotoContext = createContext<((no: number) => void) | null>(null);

/** 사진을 눌러 크게 보는 자리다. */
export function PhotoOpener({
  no,
  children
}: {
  readonly no: number;
  readonly children: ReactNode;
}) {
  const open = use(OpenPhotoContext);
  if (open === null) throw new Error('PhotoViewer 밖에서 사진을 크게 볼 수 없다');
  return (
    <Button
      data-slot='photo-opener'
      variant='ghost'
      interaction='quiet'
      aria-label={`${no}번 사진 크게 보기`}
      aria-haspopup='dialog'
      onClick={() => open(no)}
    >
      {children}
      <span data-slot='photo-zoom' aria-hidden='true'>
        <Icons.maximize />
      </span>
    </Button>
  );
}

/** 키운 사진의 누를 곳을 보이는 자리로 민다. 왼쪽 위부터 보이면 손가락으로 한참 찾아야 한다. 테가 화면보다 넓으면 테의 왼쪽부터 보인다. */
function showMark(room: HTMLDivElement | null) {
  room
    ?.querySelector("[data-slot='manual-mark']")
    ?.scrollIntoView({ block: 'center', inline: 'nearest' });
}

function Viewer({
  photos,
  shown,
  show,
  close
}: {
  readonly photos: readonly ViewerPhoto[];
  readonly shown: ViewerPhoto;
  readonly show: (no: number) => void;
  readonly close: () => void;
}) {
  const [larger, setLarger] = useState(false);
  const at = photos.indexOf(shown);
  const before = photos[at - 1];
  const after = photos[at + 1];
  return (
    <>
      <div data-slot='viewer-head'>
        <span data-slot='manual-no'>{shown.no}</span>
        <AppDialogTitle>{shown.title}</AppDialogTitle>
        <Button data-slot='viewer-close' variant='ghost' aria-label='닫기' onClick={close}>
          <Icons.close aria-hidden='true' />
        </Button>
      </div>
      <div
        // 사진을 바꾸거나 키우면 새로 세워 그 사진의 누를 곳부터 보인다.
        key={`${shown.no}-${larger}`}
        ref={larger ? showMark : undefined}
        data-slot='viewer-room'
        data-larger={larger ? '' : undefined}
      >
        <ManualPhoto photo={shown.photo} alt={shown.alt} />
      </div>
      <div data-slot='viewer-bar'>
        <Button
          disabled={before === undefined}
          focusableWhenDisabled
          onClick={() => before !== undefined && show(before.no)}
        >
          <Icons.chevronLeft aria-hidden='true' />
          이전
        </Button>
        <Button data-look='line' onClick={() => setLarger(!larger)}>
          {larger ? '작게' : '더 크게'}
        </Button>
        <Button
          disabled={after === undefined}
          focusableWhenDisabled
          onClick={() => after !== undefined && show(after.no)}
        >
          다음
          <Icons.chevronRight aria-hidden='true' />
        </Button>
      </div>
      <p role='status' className='sr-only'>
        {shown.no}번 사진
      </p>
    </>
  );
}

export function PhotoViewer({
  photos,
  children
}: {
  readonly photos: readonly ViewerPhoto[];
  readonly children: ReactNode;
}) {
  const { tell } = useSceneTurns();
  const [no, setNo] = useState<number | null>(null);
  const shown = photos.find((photo) => photo.no === no);
  const open = useCallback(
    (next: number) => {
      setNo(next);
      tell({ type: 'covered', covered: true });
    },
    [tell]
  );
  const close = () => {
    setNo(null);
    tell({ type: 'covered', covered: false });
  };
  useBackCloses(shown !== undefined, close);
  return (
    <OpenPhotoContext value={open}>
      {children}
      <AppDialog variant='expand' open={shown !== undefined} onOpenChange={close}>
        {shown === undefined ? null : (
          <Viewer photos={photos} shown={shown} show={setNo} close={close} />
        )}
      </AppDialog>
    </OpenPhotoContext>
  );
}
