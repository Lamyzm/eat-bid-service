/**
 * @module 책임: 휴대폰 홈 화면·북마크에 쓰는 180px 아이콘을 빌드 때 그린다. 모양은 위 머리 로고의 파란 네모와 같고, iOS가 모서리를
 * 스스로 둥글리므로 흰 바탕을 꽉 채운 위에 네모를 가운데 둔다.
 */
import { ImageResponse } from 'next/og';

import { BRAND_MARK_COLORS } from '@/shell/theme/meta-theme-color';

export const size = { width: 180, height: 180 };
export const contentType = 'image/png';

export default function AppleIcon() {
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: BRAND_MARK_COLORS.panel
      }}
    >
      <div
        style={{ width: 112, height: 112, borderRadius: 28, background: BRAND_MARK_COLORS.brand }}
      />
    </div>,
    size
  );
}
