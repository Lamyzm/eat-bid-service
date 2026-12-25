/**
 * @module 책임: `eaT에서 열기` 단추의 보이는 글자와 읽히는 이름을 한곳에서 만든다. 읽히는 이름은 보이는 글자로 시작하고, 누르면 무슨 일이 있는지와 어느 공고인지를
 * 덧붙인다.
 */
import type { OpenWay } from './open-way';

type Way = OpenWay['kind'];

const OPEN = 'eaT에서 열기';
export const NEEDS_EXTENSION = '확장 필요';

const WORDS = {
  notice: OPEN,
  front: OPEN,
  install: OPEN,
  number: '공고번호 복사'
} as const satisfies Record<Way, string>;

const WHAT_HAPPENS: Partial<Record<Way, string>> = {
  front: '첫 화면이 새 창으로 열림',
  install: NEEDS_EXTENSION
};

export function openWordsOf(way: Way, opening: boolean): string {
  return opening ? '여는 중…' : WORDS[way];
}

export function openLabelOf(way: Way, opening: boolean, name: string): string {
  const more = opening ? undefined : WHAT_HAPPENS[way];
  return `${openWordsOf(way, opening)}${more === undefined ? '' : `, ${more}`} (${name})`;
}
