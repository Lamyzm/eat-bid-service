/** @module 책임: Tailwind class 조건 조합과 충돌 해소를 공통 함수 하나로 제공한다. */
import { type ClassValue, clsx } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

// 토큰 파일이 새로 이름 붙인 글자 단·반경·폭·간격을 충돌 해소에 알린다. 알리지 않으면 `text-body`를 글자 색으로 읽어
// `text-primary-foreground`와 한 칸으로 보고 둘 중 하나를 지운다(#240). 부품판 이름(#912·#913)도 같다 — `text-table`을 색으로
// 읽으면 `text-ink-2`가 지워지고, `h-row`를 크기로 모르면 갈래가 덮어쓰려던 `h-12`가 함께 남아 CSS 순서가 높이를 정한다.
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      // 재설계(PDR-0035)가 더한 단(`control`·`subhead`·`section`·`stat`·`stat-name`)도 같다 — 모르면 숫자 카드의 `text-stat`이
      // 뒤의 `text-ink-1`에 지워져 36 숫자가 본문 크기로 그려진다(#1177).
      text: [
        'table',
        'heading',
        'label',
        'body',
        'title',
        'value',
        'headline',
        'display',
        'control',
        'subhead',
        'section',
        'stat',
        'stat-name'
      ],
      radius: ['badge', 'focus', 'chip', 'row', 'nav', 'cta', 'control', 'panel', 'summary'],
      container: ['read', 'notice'],
      // `h-chip`·`px-chip`처럼 @utility로 둔 이름도 같은 묶음으로 알려 크기 갈래가 옛 높이·안쪽을 덮게 한다.
      spacing: [
        'row',
        'row-head',
        'row-2',
        'row-group',
        'row-caption',
        'cell',
        'cell-first',
        'panel',
        'panel-edge',
        'chip',
        'nav',
        'badge',
        'stat-tile'
      ]
    }
  }
});

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
