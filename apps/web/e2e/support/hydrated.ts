/** 서버가 그린 화면에 React가 붙을 때까지 기다리는 일을 시험들이 함께 쓴다. */
import { expect, type Locator } from '@playwright/test';

/**
 * 이 요소에 React가 붙을 때까지 기다린다. 그 전에 누르면 서버가 그린 링크의 기본 동작만 일어난다. 느리게 한 기기에서는 개발 서버의 화면에 붙는 데만 5초를 넘기도 해
 * 넉넉히 기다린다.
 */
export async function hydrated(
  target: Locator,
  { timeout = 30_000 }: { readonly timeout?: number } = {}
): Promise<void> {
  await expect
    .poll(
      () =>
        target.evaluate((node) => Object.keys(node).some((key) => key.startsWith('__reactProps'))),
      { timeout }
    )
    .toBe(true);
}
