/**
 * @module 책임: 화면 e2e가 4폭에서 함께 붙이는 실행 검사 셋 — 콘솔 오류 모으기, 계산된 색의 초록 찾기, 답 숫자(32) 하나 — 을 소유한다(08 §8.7).
 * 정적 검사(초록 클래스 lint·`copy:lint`)가 못 보는 것, 즉 토큰·라이브러리 기본 색을 거쳐 실제로 칠해진 값만 본다.
 */
import type { Page } from '@playwright/test';

/**
 * 콘솔 `error`와 잡히지 않은 페이지 오류를 모은다. 화면을 띄우기 **전에** 부르고, 다 본 뒤 `expectNone()`으로 단언한다.
 * 경고는 세지 않는다 — React 개발 경고까지 막으면 화면과 상관없는 라이브러리 경고로 시험이 깨진다.
 */
export function collectConsoleErrors(page: Page): {
  readonly errors: readonly string[];
  expectNone(): void;
} {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  return {
    errors,
    expectNone() {
      if (errors.length > 0)
        throw new Error(`콘솔 오류가 ${errors.length}건 있습니다:\n${errors.join('\n')}`);
    }
  };
}

/**
 * 계산된 색 글이 초록 계열인지 가른다. 브라우저는 hex 토큰을 `rgb()`로, oklch 토큰을 `oklch()`로 돌려주므로 둘 다 읽는다.
 * 초록의 범위는 색상각으로 잡고, 거의 회색(채도 낮음)인 색은 초록으로 보지 않는다 — 우리 회색 일곱은 푸른 기가 살짝 있다.
 */
export function isGreenish(color: string): boolean {
  const oklch = /^oklch\(\s*([\d.]+%?)\s+([\d.]+)\s+([\d.]+)/i.exec(color);
  if (oklch !== null) {
    const chroma = Number(oklch[2]);
    const hue = Number(oklch[3]);
    return chroma >= 0.05 && hue >= 110 && hue <= 175;
  }
  const rgb = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?/i.exec(color);
  if (rgb === null) return false;
  const alpha =
    rgb[4] === undefined ? 1 : Number.parseFloat(rgb[4]) / (rgb[4].endsWith('%') ? 100 : 1);
  if (alpha === 0) return false;
  const [r, g, b] = [rgb[1], rgb[2], rgb[3]].map((part) => Number(part) / 255) as [
    number,
    number,
    number
  ];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  const lightness = (max + min) / 2;
  const saturation = delta === 0 ? 0 : delta / (1 - Math.abs(2 * lightness - 1));
  if (saturation < 0.25 || delta < 0.08) return false;
  let hue: number;
  if (max === r) hue = 60 * (((g - b) / delta) % 6);
  else if (max === g) hue = 60 * ((b - r) / delta + 2);
  else hue = 60 * ((r - g) / delta + 4);
  if (hue < 0) hue += 360;
  return hue >= 75 && hue <= 170;
}

const COLOR_PROPERTIES = [
  'color',
  'background-color',
  'border-top-color',
  'border-bottom-color',
  'border-left-color',
  'border-right-color',
  'outline-color',
  'fill',
  'stroke'
] as const;

/** 보이는 요소의 계산된 색 중 초록 계열을 찾는다. 하나라도 있으면 요소·속성·값을 적어 실패한다. */
export async function expectNoComputedGreen(page: Page): Promise<void> {
  const samples = await page.evaluate((properties) => {
    const out: { where: string; property: string; value: string }[] = [];
    for (const element of document.querySelectorAll('body *')) {
      // 개발 서버에만 붙는 도구(TanStack Query devtools 단추의 초록 로고, Next 개발 표시)는 화면이 아니다.
      if (element.closest('.tsqd-parent-container, [class*="tsqd-"], nextjs-portal') !== null) continue;
      const box = element.getBoundingClientRect();
      if (box.width === 0 || box.height === 0) continue;
      const style = getComputedStyle(element);
      if (style.visibility === 'hidden') continue;
      const where = `${element.tagName.toLowerCase()}${element.getAttribute('data-slot') ? `[data-slot=${element.getAttribute('data-slot')}]` : ''}`;
      for (const property of properties)
        out.push({ where, property, value: style.getPropertyValue(property) });
    }
    return out;
  }, COLOR_PROPERTIES);
  const green = samples.filter((sample) => isGreenish(sample.value));
  if (green.length > 0) {
    const lines = green
      .slice(0, 10)
      .map((sample) => `${sample.where} ${sample.property}: ${sample.value}`);
    throw new Error(`초록 계열 색이 ${green.length}곳에 칠해졌습니다:\n${lines.join('\n')}`);
  }
}

/**
 * 화면의 답 숫자(글자 32px 덩이)가 꼭 하나인지 본다(부품판 규칙: 32는 화면에 하나). 덩이는 글을 직접 가진 보이는 요소이고,
 * 숫자와 단위가 한 덩이 안 두 요소여도 32px은 숫자 쪽 하나뿐이라 하나로 센다. 부품판처럼 답이 없는 화면에는 부르지 않는다.
 */
export async function expectOneAnswerNumber(page: Page): Promise<void> {
  const blocks = await page.evaluate(() => {
    const found: string[] = [];
    for (const element of document.querySelectorAll('body *')) {
      const ownText = [...element.childNodes]
        .filter((node) => node.nodeType === Node.TEXT_NODE)
        .map((node) => node.textContent ?? '')
        .join('')
        .trim();
      if (ownText === '') continue;
      const box = element.getBoundingClientRect();
      if (box.width === 0 || box.height === 0) continue;
      if (getComputedStyle(element).fontSize === '32px') found.push(ownText);
    }
    return found;
  });
  if (blocks.length !== 1) {
    throw new Error(
      `32px 답 숫자는 화면에 하나여야 하는데 ${blocks.length}개입니다: ${blocks.join(' | ')}`
    );
  }
}
