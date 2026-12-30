/**
 * @module 책임: 화면 하나를 실제 창 크기 열한 가지에서 재는 검사 — 가로 넘침, 글자 겹침, 글자 잘림, 12px보다 작은 글자, 두 줄로 나뉜 숫자 — 를 소유한다(#1236). 펼침판을
 * 쓰는 화면(홈·결과·공고 상세·넣을 공고)의 e2e가 함께 쓴다. 판정은 시안 도구 `tools/size.js`를 따르고 세로로 반쯤 가려진 줄을 더 잡는다. 재는 단위는 요소가 아니라 눈에 보이는 글 조각이다.
 */
import { expect, type Page } from '@playwright/test';

/** 모니터 크기에서 브라우저 머리와 작업 표시줄을 뺀 실제 창 크기다. 뒤의 둘은 좁은 창과 휴대폰이다. */
export const WINDOW_SIZES = [
  { width: 3440, height: 1305 },
  { width: 2560, height: 1305 },
  { width: 1920, height: 945 },
  { width: 1600, height: 765 },
  { width: 1536, height: 729 },
  { width: 1440, height: 765 },
  { width: 1366, height: 633 },
  { width: 1280, height: 585 },
  { width: 1180, height: 750 },
  { width: 820, height: 1100 },
  { width: 390, height: 664 }
] as const;

export interface WindowFit {
  /** 문서가 창보다 넓은 px. 0보다 크면 가로 스크롤이 생긴다. */
  readonly overflowX: number;
  /** 같은 칸 안에서 서로 겹친 두 글이다. */
  readonly overlaps: readonly string[];
  /** 말줄임 없이 오른쪽이 잘렸거나 위아래가 반쯤 가려진 글, 그리고 칸 밖으로 나가 잘린 단추·입력칸이다. */
  readonly cuts: readonly string[];
  /** 12px보다 작게 그려진 글이다. SVG 글자는 그림이 줄어든 만큼 작아진 크기로 잰다. */
  readonly small: readonly string[];
  /** 자릿수 사이나 숫자와 단위(`건`·`원`·`%`) 사이에서 줄이 바뀌어 다른 수로 읽히는 글이다. */
  readonly splits: readonly string[];
}

/** 겹침은 같은 자리 안의 글끼리만 본다. 떠 있는 판이 뒤의 글을 덮는 것은 겹침이 아니다. */
const SAME_PLACE = [
  '[data-slot="board-tile"]',
  '[data-slot="tile-sheet"]',
  '[data-slot="card"]',
  '[role="dialog"]',
  'header'
].join(', ');

/** 숨긴 것과 개발 서버의 표시는 화면이 아니다. */
const NOT_SCREEN = '[hidden], [aria-hidden="true"], nextjs-portal, .tsqd-parent-container';

/** 글이 다 보여도 네모가 잘리면 누르거나 적기 어려운 것들이다. */
const CONTROLS = 'button, a, input, select, textarea';

/** 지금 창에서 보이는 글을 모두 잰다. 움직임이 끝난 뒤에 부른다. */
export function measureWindowFit(page: Page): Promise<WindowFit> {
  return page.evaluate(
    ({ samePlace, notScreen, controls }) => {
      const SMALLEST_TEXT = 12;
      /** 글 조각마다 같은 조상을 되풀이해 묻는다. 한 번 재는 동안 화면은 바뀌지 않으므로 기억해 둔다. */
      const remember = <Value>(read: (element: Element) => Value) => {
        const known = new Map<Element, Value>();
        return (element: Element): Value => {
          const value = known.get(element) ?? read(element);
          known.set(element, value);
          return value;
        };
      };
      const styleOf = remember((element) => {
        const {
          overflowX,
          overflowY,
          textOverflow,
          visibility,
          opacity,
          clipPath,
          fontSize,
          position
        } = getComputedStyle(element);
        return {
          overflowX,
          overflowY,
          textOverflow,
          visibility,
          opacity,
          clipPath,
          fontSize,
          position
        };
      });
      const boxOf = remember((element) => element.getBoundingClientRect());
      /** 눈에는 없고 읽기 도구에만 있는 글이다(`sr-only`, 건너뛰기 링크). */
      const readerOnly = (element: Element) => {
        for (let node: Element | null = element; node; node = node.parentElement)
          if (styleOf(node).clipPath === 'inset(50%)') return true;
        return false;
      };
      const visible = (element: Element) => {
        const box = boxOf(element);
        const style = styleOf(element);
        return (
          box.width > 1 &&
          box.height > 1 &&
          style.visibility !== 'hidden' &&
          Number(style.opacity) > 0.05 &&
          element.closest(notScreen) === null &&
          !readerOnly(element)
        );
      };
      /** 글 조각이 조상의 넘침 숨김을 지나 실제로 보이는 네모와, 오른쪽이 말줄임 없이 잘렸는지다. 안쪽에서 말줄임한 글은 그 끝까지만 남은 것으로 보고 바깥을 잰다. */
      const clip = (box: DOMRect, from: Element) => {
        let { left, right, top, bottom } = box;
        let cut = false;
        for (
          let node: Element | null = from;
          node && node !== document.body;
          node = node.parentElement
        ) {
          const style = styleOf(node);
          if (!/auto|scroll|hidden|clip/.test(style.overflowX + style.overflowY)) continue;
          const frame = boxOf(node);
          const scrolls = /auto|scroll/.test(style.overflowX);
          if (!scrolls && right > frame.right + 1.5 && style.textOverflow !== 'ellipsis')
            cut = true;
          left = Math.max(left, frame.left);
          right = Math.min(right, frame.right);
          top = Math.max(top, frame.top);
          bottom = Math.min(bottom, frame.bottom);
        }
        return { left, right, top, bottom, cut };
      };
      /**
       * 옆으로 넘기는 표에서 왼쪽에 고정한 이름 열의 오른쪽 끝이다. 그 밑으로 들어간 글은 이름 열의 바탕에 가려 보이지 않는다. 그런 열이 없거나 글이
       * 그 열의 것이면 null이다.
       */
      const pinnedEdge = (element: Element) => {
        const name = element.closest('tr')?.firstElementChild;
        if (!name || name.contains(element) || styleOf(name).position !== 'sticky') return null;
        return boxOf(name).right;
      };
      /** 위나 아래가 반쯤 가려진 줄이 있는지다. 통째로 숨은 줄(들어가는 만큼만 보이는 목록, 말줄임한 뒤의 줄)과 스크롤 자리의 끝 줄은 잘림이 아니다. */
      const halfHidden = (lines: DOMRectList, from: Element) =>
        [...lines].some((line) => {
          let { top, bottom } = line;
          for (
            let node: Element | null = from;
            node && node !== document.body;
            node = node.parentElement
          ) {
            const { overflowY } = styleOf(node);
            if (/auto|scroll/.test(overflowY)) return false;
            if (!/hidden|clip/.test(overflowY)) continue;
            const frame = boxOf(node);
            top = Math.max(top, frame.top);
            bottom = Math.min(bottom, frame.bottom);
            if (bottom - top <= line.height * 0.1) return false;
            if (bottom - top < line.height * 0.75) return true;
          }
          return false;
        });
      /** 단추·입력칸의 네모가 칸 밖으로 나갔는지다. 통째로 숨은 것도 누를 수 없으니 잘림이다. 글 사이의 링크는 네모가 없어 글로만 재고, 스크롤 자리 안은 내려서 볼 수 있다. */
      const controlCut = (element: Element) => {
        if (getComputedStyle(element).display === 'inline') return false;
        const box = boxOf(element);
        for (
          let node = element.parentElement;
          node && node !== document.body;
          node = node.parentElement
        ) {
          const { overflowX, overflowY } = styleOf(node);
          if (/auto|scroll/.test(overflowX + overflowY)) return false;
          const frame = boxOf(node);
          if (
            /hidden|clip/.test(overflowX) &&
            (box.left < frame.left - 1.5 || box.right > frame.right + 1.5)
          )
            return true;
          if (
            /hidden|clip/.test(overflowY) &&
            (box.top < frame.top - 1.5 || box.bottom > frame.bottom + 1.5)
          )
            return true;
        }
        return false;
      };
      const nameOf = (element: Element) =>
        (
          element.getAttribute('aria-label') ??
          (element.textContent || element.getAttribute('placeholder') || element.tagName)
        )
          .trim()
          .slice(0, 24);
      /** SVG 글자는 그림 배율을 곱한 크기로 보인다. */
      const drawnSize = (element: Element) => {
        const size = Number.parseFloat(styleOf(element).fontSize);
        const matrix = element instanceof SVGGraphicsElement ? element.getScreenCTM() : null;
        return matrix === null ? size : size * Math.hypot(matrix.b, matrix.d);
      };

      const texts: {
        readonly node: Text;
        readonly text: string;
        readonly element: Element;
        readonly place: Element | null;
        readonly height: number;
        readonly size: number;
        readonly box: ReturnType<typeof clip>;
      }[] = [];
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!(node instanceof Text)) continue;
        const text = node.data.trim();
        const element = node.parentElement;
        if (text === '' || element === null || /^(SCRIPT|STYLE)$/i.test(element.tagName)) continue;
        if (!visible(element)) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        const drawn = range.getBoundingClientRect();
        if (drawn.width < 2 || drawn.height < 2) continue;
        const clipped = clip(drawn, element);
        const edge = pinnedEdge(element) ?? clipped.left;
        const box = {
          ...clipped,
          left: Math.max(clipped.left, edge),
          cut:
            clipped.cut || clipped.left < edge - 1.5 || halfHidden(range.getClientRects(), element)
        };
        if (box.right - box.left < 2 || box.bottom - box.top < 2) continue;
        texts.push({
          node,
          text: text.slice(0, 24),
          element,
          place: element.closest(samePlace),
          height: drawn.height,
          size: drawnSize(element),
          box
        });
      }

      const overlaps = texts.flatMap((one, index) =>
        texts.slice(index + 1).flatMap((other) => {
          if (one.place !== other.place) return [];
          if (one.element.contains(other.element) || other.element.contains(one.element)) return [];
          const across =
            Math.min(one.box.right, other.box.right) - Math.max(one.box.left, other.box.left);
          const down =
            Math.min(one.box.bottom, other.box.bottom) - Math.max(one.box.top, other.box.top);
          const overlapped = across > 3 && down > Math.min(one.height, other.height) * 0.35;
          return overlapped ? [`${one.text} ✕ ${other.text}`] : [];
        })
      );
      /** 한 상자 안에서 이어 흐르는 글 조각들이다. `{count}건`은 숫자와 단위가 다른 조각이라 함께 읽어야 한다. */
      const flows = new Map<Element, Text[]>();
      for (const { node, element } of texts) {
        let flow = element;
        while (flow.parentElement !== null && getComputedStyle(flow).display === 'inline')
          flow = flow.parentElement;
        flows.set(flow, [...(flows.get(flow) ?? []), node]);
      }
      const touching = (before: Text, after: Text) => {
        const gap = document.createRange();
        gap.setStart(before, before.length);
        gap.setEnd(after, 0);
        return gap.toString() === '' && gap.cloneContents().querySelector('br') === null;
      };
      /** 숫자와 바로 뒤 단위 한 글자다. 다음 글자가 앞 글자의 오른쪽 끝보다 왼쪽에서 시작하면 줄이 바뀐 것이다. */
      const splits = [...flows.values()].flatMap((nodes) => {
        const letters = nodes.flatMap((node, order) => {
          const before = nodes[order - 1];
          const own = [...Array(node.length).keys()].map((at) => ({
            node,
            at,
            letter: node.data[at]
          }));
          return before === undefined || touching(before, node)
            ? own
            : [{ node, at: 0, letter: ' ' }, ...own];
        });
        const flowText = letters.map(({ letter }) => letter).join('');
        return [...flowText.matchAll(/\d(?:[\d,.:]*\d)?[가-힣%]?/g)].flatMap(
          ({ 0: number, index }) => {
            // 글자마다 잰다. 여러 요소에 걸친 범위는 요소의 네모와 그 안 글의 네모를 함께 돌려줘 한 줄인 글도 겹쳐 보인다.
            const boxes = letters.slice(index, index + number.length).map(({ node, at }) => {
              const range = document.createRange();
              range.setStart(node, at);
              range.setEnd(node, at + 1);
              return range.getBoundingClientRect();
            });
            return boxes.some((box, order) => order > 0 && box.left < boxes[order - 1]!.right - 2)
              ? [number]
              : [];
          }
        );
      });
      const unique = (values: readonly string[]) => [...new Set(values)];
      return {
        overflowX: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
        overlaps: unique(overlaps),
        cuts: unique([
          ...texts.filter(({ box }) => box.cut).map(({ text }) => text),
          ...[...document.querySelectorAll(controls)]
            .filter((element) => visible(element) && controlCut(element))
            .map(nameOf)
        ]),
        small: unique(
          texts
            .filter(({ size }) => size < SMALLEST_TEXT - 0.05)
            .map(({ size, text }) => `${size.toFixed(1)}px ${text}`)
        ),
        splits: unique(splits)
      };
    },
    { samePlace: SAME_PLACE, notScreen: NOT_SCREEN, controls: CONTROLS }
  );
}

/** 지금 창에서 넘침·겹침·잘림·작은 글자·나뉜 숫자가 하나도 없다고 단언한다. `where`는 실패했을 때 어느 창의 어느 모습인지 말한다. */
export async function expectWindowFit(page: Page, where: string): Promise<void> {
  expect({ where, ...(await measureWindowFit(page)) }).toEqual({
    where,
    overflowX: 0,
    overlaps: [],
    cuts: [],
    small: [],
    splits: []
  });
}
