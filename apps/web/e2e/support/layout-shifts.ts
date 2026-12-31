/**
 * 화면 밀림(layout shift)을 세는 도우미다. 합계만 남으면 CI에서 무엇이 밀렸는지 알 수 없어, 센 밀림이 있으면 옮겨 간 상자와 앞뒤 자리를 작업
 * 로그에 남긴다(#1577).
 */
import type { Page } from '@playwright/test';

export interface ShiftWatchOptions {
  /** 이 선택자에 맞는 상자의 자리만 바뀐 밀림은 세지 않는다. */
  readonly except?: string;
  /** 사용자가 누른 직후의 것(`hadRecentInput`)도 센다. CLS 정의는 빼므로 기본은 세지 않는다. */
  readonly countAfterInput?: boolean;
}

/** 지금부터의 화면 밀림을 더해 둔다. 돌려준 함수를 부르면 합계가 나온다. */
export async function watchShifts(
  page: Page,
  { except, countAfterInput = false }: ShiftWatchOptions = {}
): Promise<() => Promise<number>> {
  const watch = await page.evaluateHandle(
    ({ except: excepted, countAfterInput: afterInput }) => {
      const seen = { shifted: 0, moved: [] as string[] };
      const elementOf = (node: Node | null) =>
        node instanceof Element ? node : (node?.parentElement ?? null);
      const nameOf = (node: Node | null) => {
        const element = elementOf(node);
        if (element === null) return '(문서에서 사라진 상자)';
        const marks = ['id', 'data-slot', 'data-tile', 'role', 'aria-label', 'class']
          .flatMap((mark) => {
            const value = element.getAttribute(mark);
            return value === null ? [] : [`${mark}="${value.slice(0, 80)}"`];
          })
          .join(' ');
        const text = (element.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 30);
        const within = element.parentElement?.closest('[data-slot]')?.getAttribute('data-slot');
        const kind = node?.nodeType === Node.TEXT_NODE ? '의 글자' : '';
        return `<${element.localName} ${marks}>${kind} “${text}” (${within ?? '칸 밖'})`;
      };
      const boxOf = (rect: DOMRectReadOnly) => `x${rect.x} y${rect.y} ${rect.width}×${rect.height}`;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as (PerformanceEntry & {
          readonly value: number;
          readonly hadRecentInput: boolean;
          readonly sources: readonly {
            readonly node: Node | null;
            readonly previousRect: DOMRectReadOnly;
            readonly currentRect: DOMRectReadOnly;
          }[];
        })[]) {
          if (!afterInput && entry.hadRecentInput) continue;
          const isAllExcepted =
            excepted !== undefined &&
            entry.sources.length > 0 &&
            entry.sources.every(({ node }) => node instanceof Element && node.matches(excepted));
          if (isAllExcepted) continue;
          seen.shifted += entry.value;
          seen.moved.push(
            [
              `${Math.round(entry.startTime)}ms ${location.pathname}${location.search} 값 ${entry.value}`,
              ...entry.sources.map(
                (source) =>
                  `  ${nameOf(source.node)}: ${boxOf(source.previousRect)} → ${boxOf(source.currentRect)}`
              )
            ].join('\n')
          );
        }
      }).observe({ type: 'layout-shift' });
      return seen;
    },
    { except, countAfterInput }
  );
  return async () => {
    const { shifted, moved } = await watch.evaluate((seen) => seen);
    if (shifted > 0) console.warn(`[layout-shift] 합 ${shifted}\n${moved.join('\n')}`);
    return shifted;
  };
}
