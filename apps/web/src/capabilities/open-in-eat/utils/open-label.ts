/** @module 책임: `eaT에서 열기` 단추의 읽히는 이름을 만든다. 보이는 글자를 그대로 담고, 누르면 무슨 일이 있는지와 어느 공고인지를 덧붙인다. */
import type { OpenWay } from './open-way';

const LABEL = {
  notice: 'eaT에서 열기',
  front: 'eaT에서 열기, 첫 화면이 새 창으로 열림',
  install: 'eaT에서 열기, 확장 필요',
  number: '공고번호 복사'
} as const satisfies Record<OpenWay['kind'], string>;

export function openLabelOf(way: OpenWay['kind'], opening: boolean, name: string): string {
  return `${opening ? '여는 중' : LABEL[way]} (${name})`;
}
