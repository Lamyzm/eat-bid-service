/**
 * @module 책임: 색 판 아래 칸 하나의 틀(제목, 펼치기와 닫기 단추, 불러오는 자리)을 그린다. 무엇을 보일지는 칸마다의 파일이 정하고, 무엇이 펼쳐졌는지는
 * render가 기억한다.
 */
import { button, element, hidden, icon, type Children } from './dom';
import { skeleton } from './hero';

/** 아래 자리 전체로 펼칠 수 있는 칸이다. */
export type SectionId = 'firms' | 'past' | 'year';

/** 칸이 지금 펼쳐졌는지와, 누르면 할 일이다. */
export interface Expansion {
  readonly open: boolean;
  onToggle(): void;
}

export interface SectionParts {
  readonly id: SectionId | 'today';
  readonly tone: 'sky' | 'grey' | 'teal';
  readonly className: string;
  readonly title: Children;
  /** 단추의 읽는 이름에 쓴다(`지난 낙찰 펼치기`). */
  readonly name: string;
  readonly body: Children;
  /** null이면 펼칠 것이 없다. */
  readonly expansion: Expansion | null;
}

/** 펼친 칸의 닫기 단추다. 어느 칸을 펼쳐도 이름이 같아, 다른 칸으로 옮겨 그려도 초점이 이어진다. */
export const CLOSE_BUTTON = 'panel-close';
export const openerOf = (id: SectionId): string => `panel-open-${id}`;

function toggle(document: Document, { id, name, expansion }: SectionParts): HTMLElement | null {
  if (expansion === null || id === 'today') return null;
  const { open, onToggle } = expansion;
  return button(document, [icon(document, open ? 'close' : 'plus', open ? 18 : 16), hidden(document, `${name} ${open ? '닫기' : '펼치기'}`)], onToggle, 'plus', open ? CLOSE_BUTTON : openerOf(id));
}

export function section(document: Document, parts: SectionParts): HTMLElement {
  const open = parts.expansion?.open === true;
  const node = element(document, 'section', { className: `tile ${parts.className}${open ? ' big' : ''}`, testId: `panel-${parts.id}` }, [
    element(document, 'h2', {}, parts.title),
    ...parts.body,
    toggle(document, parts),
  ]);
  node.dataset.tone = parts.tone;
  return node;
}

/** 아직 모르는 칸의 자리다. 답이 오면 글자만 채워진다. */
export function waitingLine(document: Document, width: string): HTMLElement {
  return element(document, 'p', { className: 'wait' }, [skeleton(document, width)]);
}
