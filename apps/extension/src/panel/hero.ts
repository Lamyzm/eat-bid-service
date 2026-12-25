/**
 * @module 책임: 패널 맨 위 색 판의 틀(제목 줄과 표지, 큰 글자, 보조 줄, 흰 칸, 단추 줄)의 DOM을 그린다. 상태가 바뀌어도 자리가 같도록 모든 상태의 판이 이
 * 틀 하나를 쓰고, 무엇을 끼울지는 상태마다의 카드 파일이 정한다.
 */
import { element, type Children } from './dom';

/** 판의 색이다. 청록은 eatbid 값, 파랑은 내 투찰, 회색은 값이 없는 상태다. */
export type Tone = 'teal' | 'blue' | 'grey';

export interface HeroParts {
  readonly tone: Tone;
  readonly title: Children;
  /** 제목 줄 오른쪽 끝의 표지다. */
  readonly tag?: HTMLElement | null;
  readonly body: Children;
  readonly actions: Children;
  readonly testId?: string;
}

export function hero(document: Document, parts: HeroParts): HTMLElement {
  const actions = parts.actions.filter((action) => action !== null);
  const node = element(document, 'section', { className: 'hero', ...(parts.testId === undefined ? {} : { testId: parts.testId }) }, [
    element(document, 'div', { className: 'head' }, [element(document, 'h2', { className: 'tt' }, parts.title), parts.tag ?? null]),
    ...parts.body,
    actions.length === 0 ? null : element(document, 'div', { className: 'acts' }, actions),
  ]);
  node.dataset.tone = parts.tone;
  return node;
}

/**
 * 제목의 `해들푸드 eatbid 값`이다. 값이 있든 없든 같은 자리에 같은 사업장 이름을 둬, 같은 공고를 다른 사업장으로 다시 열었을 때 바뀐 것을 제목에서
 * 바로 알게 한다. 이름은 e2e가 읽는 `panel-firm`이다.
 */
export function firmTitle(document: Document, firmName: string | null, label: string | null): Children {
  const name = firmName === null ? null : element(document, 'span', { testId: 'panel-firm' }, [firmName]);
  if (name === null) return [label ?? '내 결과'];
  return label === null ? [name] : [name, ` ${label}`];
}

export function tag(document: Document, text: string, className = ''): HTMLElement {
  return element(document, 'span', { className: `tag ${className}`.trim(), testId: 'panel-tag' }, [text]);
}

/** 큰 숫자다. `roll`이면 불러오던 자리에 숫자가 하나씩 들어온다. 다 들어오면 한 덩어리 글로 바꿔, 읽는 도구가 숫자를 글자마다 끊어 읽지 않게 한다. */
export function big(document: Document, text: string, unit: string | null, options: { readonly roll?: boolean; readonly testId?: string } = {}): HTMLElement {
  const digits = options.roll === true
    ? [...text].map((digit, index) => {
        const node = element(document, 'span', { className: 'd' }, [digit]);
        node.style.animationDelay = `${index * 25}ms`;
        return node;
      })
    : [text];
  const last = digits.at(-1);
  if (typeof last === 'object') {
    last.addEventListener('animationend', () => {
      const first = digits[0] as HTMLElement;
      first.before(text);
      for (const digit of digits) (digit as HTMLElement).remove();
    }, { once: true });
  }
  return element(document, 'p', { className: unit === null ? 'big word' : 'big', testId: options.testId ?? 'panel-big' }, [
    ...digits,
    unit === null ? null : element(document, 'small', {}, [unit]),
  ]);
}

export function caption(document: Document, children: Children, testId?: string): HTMLElement {
  return element(document, 'p', { className: 'cap', ...(testId === undefined ? {} : { testId }) }, children);
}

/** 흰 칸의 두 줄이다. 첫 줄이 이름, 둘째 줄이 사실이다. */
export function slotLines(document: Document, title: Children, detail: string | null): Children {
  return [
    element(document, 'p', {}, [element(document, 'b', {}, title)]),
    detail === null ? null : element(document, 'p', {}, [detail]),
  ];
}

export function slot(document: Document, children: Children, testId: string, className = ''): HTMLElement {
  return element(document, 'div', { className: `slot ${className}`.trim(), testId }, children);
}

/** 아직 모르는 글자의 자리다. 읽는 도구에서는 빠진다. */
export function skeleton(document: Document, width: string): HTMLElement {
  const node = element(document, 'span', { className: 'sk' }, [width]);
  node.setAttribute('aria-hidden', 'true');
  return node;
}
