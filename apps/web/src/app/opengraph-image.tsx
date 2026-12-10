/**
 * @module 책임: 메신저·검색 결과에 링크를 붙일 때 보이는 공유 그림(1200×630)을 빌드 때 그린다. 제목과 설명은 그림 아래에 메타데이터가
 * 따로 붙이므로 그림은 로고와 이름만 둔다 — 그림 그리개(next/og)의 기본 글꼴에 한글이 없어, 한글을 넣으면 네모 글자로 깨진다.
 */
import { ImageResponse } from 'next/og';

import { SHARE_IMAGE } from '@/shell/site/metadata';
import { BrandMarkImage } from '@/shell/theme/brand-mark-image';
import { BRAND_MARK_COLORS } from '@/shell/theme/meta-theme-color';

// 공개 화면의 메타데이터가 이 그림을 주소로 다시 적으므로 크기·대체 글은 한 곳(SHARE_IMAGE)에서 읽는다.
export const alt = SHARE_IMAGE.alt;
export const size = { width: SHARE_IMAGE.width, height: SHARE_IMAGE.height };
export const contentType = 'image/png';

export default function OpengraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 40,
        background: BRAND_MARK_COLORS.panel
      }}
    >
      <BrandMarkImage size={140} />
      <div
        style={{ fontSize: 150, fontWeight: 800, letterSpacing: -4, color: BRAND_MARK_COLORS.ink }}
      >
        eatbid
      </div>
    </div>,
    size
  );
}
