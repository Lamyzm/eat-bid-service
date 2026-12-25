/** @module 책임: canvas를 자리 크기와 화면 배율에 맞춰 준비하고 테마의 색을 읽게 한다. 무엇을 그릴지는 모른다. */

export interface Canvas {
  readonly context: CanvasRenderingContext2D;
  readonly width: number;
  readonly height: number;
  /** 1rem의 px이다. 글자와 함께 커져야 하는 점과 선이 쓴다. */
  readonly rem: number;
  /** 테마의 색을 읽는다. */
  readonly color: (name: `--eb-${string}`) => string;
}

/** 숨은 화면은 크기가 0이라 null이다. 다시 보일 때 크기가 바뀌므로 그때 다시 부른다. */
export function fitCanvas(element: HTMLCanvasElement): Canvas | null {
  const context = element.getContext('2d');
  const { clientWidth: width, clientHeight: height } = element;
  if (context === null || width === 0 || height === 0) return null;
  const ratio = window.devicePixelRatio;
  element.width = Math.round(width * ratio);
  element.height = Math.round(height * ratio);
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  const style = getComputedStyle(element);
  const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
  return { context, width, height, rem, color: (name) => style.getPropertyValue(name).trim() };
}

/** 자리 크기, 밝게·어둡게, 모니터의 배율이 바뀔 때마다 부른다. 처음 한 번은 크기를 재면서 불린다. */
export function watchCanvas(element: HTMLCanvasElement, onChange: () => void): () => void {
  const resized = new ResizeObserver(onChange);
  resized.observe(element);
  const { classList } = document.documentElement;
  // 화면을 옮길 때마다 같은 class가 다시 쓰인다. 밝기가 정말 바뀐 때만 알린다.
  let dark = classList.contains('dark');
  const themed = new MutationObserver(() => {
    if (classList.contains('dark') === dark) return;
    dark = !dark;
    onChange();
  });
  themed.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  // 배율이 다른 모니터로 창을 옮기면 자리 크기는 그대로라 따로 듣는다. 조건이 지금 배율이라 바뀔 때마다 다시 건다.
  let density: MediaQueryList | null = null;
  const watchDensity = () => {
    density = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    density.addEventListener('change', onDensity, { once: true });
  };
  const onDensity = () => {
    onChange();
    watchDensity();
  };
  watchDensity();
  return () => {
    density?.removeEventListener('change', onDensity);
    resized.disconnect();
    themed.disconnect();
  };
}
