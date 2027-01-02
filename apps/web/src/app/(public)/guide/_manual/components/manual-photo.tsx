/** @module 책임: 설명서 사진 한 장을 비율대로 자리를 잡아 놓고 누를 곳에 테를 두른다(#1633). 화면과 크게 보기가 같은 부품을 쓴다. */
import Image from 'next/image';

import { cssVars } from '@/shared/lib/css-vars';

import type { ManualPhoto as ManualPhotoData } from '../utils/manual-photos';
import { PictureMark } from './picture-mark';

import './manual-picture.css';

export function ManualPhoto({
  photo,
  alt
}: {
  readonly photo: ManualPhotoData;
  readonly alt: string;
}) {
  return (
    <span
      data-slot='manual-photo'
      data-tile={photo.tile === true ? '' : undefined}
      style={cssVars({ '--ratio': `${photo.width} / ${photo.height}` })}
    >
      <Image
        src={photo.src}
        alt={alt}
        width={photo.width}
        height={photo.height}
        unoptimized
        loading='lazy'
      />
      <PictureMark at={photo.mark} />
    </span>
  );
}
