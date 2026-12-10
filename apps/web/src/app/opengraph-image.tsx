/**
 * @module 책임: 메신저·검색 결과에 링크를 붙일 때 보이는 공유 그림(1200×630)을 빌드 때 그린다. 제목과 설명은 그림 아래에 메타데이터가
 * 따로 붙이므로 그림은 로고와 이름만 둔다 — 그림 그리개(next/og)의 기본 글꼴에 한글이 없어, 한글을 넣으면 네모 글자로 깨진다.
 */
import { ImageResponse } from 'next/og';

import { BRAND_MARK_COLORS } from '@/shell/theme/meta-theme-color';

export const alt = 'eatbid';
export const size = { width: 1200, height: 630 };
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
      <div
        style={{ width: 140, height: 140, borderRadius: 32, background: BRAND_MARK_COLORS.brand }}
      />
      <div
        style={{ fontSize: 150, fontWeight: 800, letterSpacing: -4, color: BRAND_MARK_COLORS.ink }}
      >
        eatbid
      </div>
    </div>,
    size
  );
}
