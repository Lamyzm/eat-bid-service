/**
 * @module 책임: 크롬 확장을 추가하는 자리에 무엇을 둘지를 브라우저 갈래·사이드 패널 판정·스토어 주소에서 고른다. 내 계정의 작은 칸과
 * `확장 설치` 화면이 같은 판정을 쓴다(#1115·#1596).
 */
import type { BrowserKind } from './browser-kind';
import type { SidePanelAdvice } from './side-panel-support';

export type AddPlace =
  /** 브라우저를 아직 모른다(서버 그림과 수화 직후). */
  | { readonly kind: 'waiting' }
  | { readonly kind: 'add'; readonly storeUrl: string }
  /** 크롬·엣지가 아닌 PC 브라우저다. */
  | { readonly kind: 'open-chrome' }
  /** 휴대폰·태블릿이다. */
  | { readonly kind: 'open-pc' }
  /** 사이드 패널(Chrome 114+)을 못 돌린다. 스토어도 설치를 막으므로(manifest minimum_chrome_version) 할 일을 준다. */
  | { readonly kind: 'too-old'; readonly advice: Exclude<SidePanelAdvice, 'supported'> }
  /** 스토어 항목을 내렸다. 갈 곳 없는 단추를 두지 않는다. */
  | { readonly kind: 'gone' };

export function addPlaceOf(
  browser: BrowserKind | 'unknown',
  sidePanel: SidePanelAdvice | 'unknown',
  storeUrl: string | null
): AddPlace {
  if (browser === 'unknown') return { kind: 'waiting' };
  if (browser === 'not-pc') return { kind: 'open-pc' };
  if (browser === 'other-desktop') return { kind: 'open-chrome' };
  if (sidePanel === 'unknown') return { kind: 'waiting' };
  if (sidePanel !== 'supported') return { kind: 'too-old', advice: sidePanel };
  return storeUrl === null ? { kind: 'gone' } : { kind: 'add', storeUrl };
}
