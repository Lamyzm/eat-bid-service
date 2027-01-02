/** @module 책임: 기록 제목에 적을 업체 이름과, 그 이름을 한 줄에 넣을 글자 크기를 고르는 폭을 낸다(ADR 0163). */
import type { FirmRecordHolder } from '@eatbid/contracts/api/v1/firm-records';

/** 개찰 명단에서 상호를 읽지 못한 업체의 이름이다. */
const UNNAMED = '이름 없는 업체';

export function recordName({ name }: Pick<FirmRecordHolder, 'name'>): string {
  return name ?? UNNAMED;
}

/** 이름의 폭을 글자 크기의 배수로 어림한다. 굵은 한글 한 글자가 0.85, 빈칸이 0.25다. */
export function nameWidth(name: string): string {
  return [...name].reduce((width, letter) => width + (letter === ' ' ? 0.25 : 0.85), 0).toFixed(2);
}
