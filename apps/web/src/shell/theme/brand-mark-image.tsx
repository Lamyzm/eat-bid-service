/**
 * @module 책임: 빌드 때 그리는 그림(apple-icon·공유 그림) 안에 로고 1안(소수점 표지)을 같은 비율로 세운다. 위 머리 로고와
 * 파비콘(`app/icon.svg`)이 쓰는 32칸 격자를 그대로 옮겨, 그림마다 막대·점 자리를 따로 고르지 않게 한다(#478).
 */
import { BRAND_MARK_COLORS } from './meta-theme-color';

/** 32칸 격자에서 바탕 네모가 차지하는 칸 수다(2~30). 픽셀 크기를 이 값으로 나눠 한 칸 크기를 얻는다. */
const MARK_CELLS = 28;

export function BrandMarkImage({ size }: { readonly size: number }) {
  const cell = size / MARK_CELLS;
  return (
    <div
      style={{
        position: 'relative',
        display: 'flex',
        width: size,
        height: size,
        borderRadius: 7 * cell,
        background: BRAND_MARK_COLORS.brand
      }}
    >
      <div
        style={{
          position: 'absolute',
          left: 4 * cell,
          top: 4 * cell,
          width: 8 * cell,
          height: 20 * cell,
          borderRadius: 3 * cell,
          background: BRAND_MARK_COLORS.onBrand
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: 16 * cell,
          top: 16 * cell,
          width: 8 * cell,
          height: 8 * cell,
          borderRadius: 2.5 * cell,
          background: BRAND_MARK_COLORS.onBrand
        }}
      />
    </div>
  );
}
