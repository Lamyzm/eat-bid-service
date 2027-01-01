/**
 * @module 책임: 설치 사진 한 장을 자른 자리대로 놓고 누를 곳에 테를 두른다. 멀리서 찍힌 단추는 그 자리에서 키워 보인다. 자리 계산은
 * `photo-cut`이 한다(#1596).
 */
import Image from 'next/image';

import { cssVars } from '@/shared/lib/css-vars';

import type { InstallPhoto as InstallPhotoData } from '../utils/install-steps';
import { photoCut } from '../utils/photo-cut';

import './install-photo.css';

/** 사진을 언제 받을지다. `now`는 지금 보이는 장, `next`는 곧 넘길 장, `idle`은 아직 열지 않은 화면이다. */
export type PhotoTurn = 'now' | 'next' | 'idle';

export function InstallPhoto({
  photo,
  turn,
  className
}: {
  readonly photo: InstallPhotoData;
  readonly turn: PhotoTurn;
  readonly className?: string;
}) {
  const cut = photoCut(photo);
  return (
    <span
      data-slot='install-photo'
      className={className}
      style={cssVars({ '--ratio': String(cut.ratio) })}
    >
      <Image
        src={photo.src}
        alt={photo.alt}
        width={photo.width}
        height={photo.height}
        unoptimized
        loading={turn === 'idle' ? 'lazy' : 'eager'}
        fetchPriority={turn === 'now' ? 'high' : 'low'}
        style={cut.image}
      />
      {/* 테는 꾸밈이다. 무엇을 누를지는 단계 제목과 사진의 대체 글이 말한다. */}
      <span
        aria-hidden
        data-slot='install-mark'
        style={{
          ...cut.mark,
          ...(cut.lens === null
            ? undefined
            : {
                ...cssVars({ '--lens': String(cut.lens.scale) }),
                transformOrigin: cut.lens.origin,
                backgroundImage: `url(${photo.src})`,
                backgroundPosition: cut.lens.position,
                backgroundSize: cut.lens.size
              })
        }}
      />
      {cut.also === null ? null : (
        <span aria-hidden data-slot='install-mark' data-round='' style={cut.also} />
      )}
    </span>
  );
}
