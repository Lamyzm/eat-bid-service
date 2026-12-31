/**
 * @module 책임: 패널 맨 위 색 판의 틀 둘 — 값이 놓이는 판(사업장, 큰 글자, 금액, 보조 줄, 단추 줄)과 안내 판(제목, 사실 줄, 단추 줄) — 의 DOM을 그린다.
 * 값 판은 모든 상태가 이 틀 하나를 써서 상태가 바뀌어도 단추의 자리가 같다(PDR-0047). 무엇을 끼울지는 상태마다의 카드 파일이 정한다.
 */
import { element, type Children } from './dom';

/** 파랑은 값과 내 투찰, 회색은 안내와 남의 결과다. */
export type Tone = 'blue' | 'grey';

export interface HeroParts {
  readonly tone: Tone;
  readonly firmName: string | null;
  /** 사업장 이름 뒤 작은 글이다(`eatbid 추천`, `넣은 값`). */
  readonly label: string | null;
  /** 이름 줄 오른쪽 끝의 표지다. */
  readonly tag?: HTMLElement | null;
  readonly big: HTMLElement;
  readonly amount: Children;
  /** 보조 줄이다. 글이 없어도 자리는 지킨다. */
  readonly note: HTMLElement;
  readonly actions: Children;
  readonly testId?: string;
}

export function hero(document: Document, parts: HeroParts): HTMLElement {
  // 이름은 e2e가 읽는 `panel-firm`이다. 같은 공고를 다른 사업장으로 다시 열었을 때 바뀐 것을 여기서 바로 안다.
  const name = parts.firmName === null ? null : element(document, 'b', { testId: 'panel-firm' }, [parts.firmName]);
  if (name !== null) name.title = parts.firmName ?? '';
  const label = parts.label === null ? null : element(document, 'span', {}, [parts.label]);
  const node = element(document, 'section', { className: 'tile hero', ...(parts.testId === undefined ? {} : { testId: parts.testId }) }, [
    element(document, 'div', { className: 'who' }, [element(document, 'h2', {}, name === null ? [label ?? '내 결과'] : [name, label === null ? null : ' ', label]), parts.tag ?? null]),
    parts.big,
    element(document, 'p', { className: 'am', testId: 'panel-amount' }, parts.amount),
    parts.note,
    element(document, 'div', { className: 'ac' }, parts.actions),
  ]);
  node.dataset.tone = parts.tone;
  return node;
}

export interface MessageParts {
  readonly title: Children;
  /** 상태 사전의 표지다. 시험과 초점 규칙이 읽는다. */
  readonly code: string;
  readonly alert?: boolean;
  readonly detail: Children;
  readonly actions: Children;
}

/** 공고보다 먼저 할 일을 알리는 회색 판이다. */
export function messageHero(document: Document, parts: MessageParts): HTMLElement {
  const message = element(document, 'div', { testId: 'panel-message' }, [element(document, 'h2', {}, parts.title)]);
  message.setAttribute('role', parts.alert === true ? 'alert' : 'status');
  message.dataset.state = parts.code;
  const node = element(document, 'section', { className: 'tile hero mh' }, [message, ...parts.detail, element(document, 'div', { className: 'ac' }, parts.actions)]);
  node.dataset.tone = 'grey';
  return node;
}

export function detail(document: Document, children: Children, testId = 'panel-detail'): HTMLElement {
  return element(document, 'p', { className: 'de', testId }, children);
}

export function tag(document: Document, text: string, className = ''): HTMLElement {
  return element(document, 'span', { className: `tag ${className}`.trim(), testId: 'panel-tag' }, [text]);
}

/** 보조 줄이다. 넣은 뒤 결과가 여기에 떠 읽는 도구에도 전해진다. */
export function note(document: Document, children: Children, testId?: string): HTMLElement {
  const node = element(document, 'p', { className: 'sb', ...(testId === undefined ? {} : { testId }) }, children);
  node.setAttribute('role', 'status');
  return node;
}

/** 숫자가 아닌 말(`넣음`, `계산 전`)이다. 숫자 줄과 같은 높이라 아래가 밀리지 않는다. */
export function word(document: Document, text: string, testId = 'panel-big'): HTMLElement {
  return element(document, 'p', { className: 'v wd', testId }, [text]);
}

/** 큰 숫자다. `%`는 숫자와 같은 크기로, `등`은 작게 붙인다. `roll`이면 불러오던 자리에 숫자가 하나씩 들어온다. 다 들어오면 한 덩어리 글로 바꿔, 읽는 도구가 숫자를 글자마다 끊어 읽지 않게 한다. */
export function figureText(document: Document, text: string, unit: string, options: { readonly roll?: boolean; readonly testId?: string; readonly className?: string } = {}): HTMLElement {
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
  return element(document, 'p', { className: `v ${options.className ?? ''}`.trim(), testId: options.testId ?? 'panel-big' }, [...digits, unit === '%' ? unit : element(document, 'small', {}, [unit])]);
}

/** 아직 모르는 글자의 자리다. 읽는 도구에서는 빠진다. */
export function skeleton(document: Document, width: string): HTMLElement {
  const node = element(document, 'span', { className: 'sk' }, [width]);
  node.setAttribute('aria-hidden', 'true');
  return node;
}
