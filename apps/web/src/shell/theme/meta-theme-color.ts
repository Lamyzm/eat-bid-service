/**
 * @module 책임: CSS 변수를 읽지 못하는 자리(주소창 meta theme-color, 웹 앱 manifest, 서버에서 그리는 아이콘·공유 그림)에 쓸 색
 * 거울을 둔다. 토큰 파일의 색을 여기 옮겨 적고, 둘이 같은지는 시험이 단언한다. 색 글자값 검사가 허락하는 자리는 이 파일과
 * 토큰 파일 둘뿐이다.
 */
export const META_THEME_COLORS = {
  light: '#f9fafb',
  dark: '#131519'
} as const;

/** 로고 네모의 주 색과 그 위 글자색이다(밝게 테마의 `--eb-brand`·`--eb-on-brand`). */
export const BRAND_MARK_COLORS = {
  brand: '#1f6fe5',
  onBrand: '#ffffff',
  ink: '#191f28',
  panel: '#ffffff'
} as const;
