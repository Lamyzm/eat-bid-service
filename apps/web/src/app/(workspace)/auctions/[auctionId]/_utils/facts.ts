/** @module 책임: 머리 줄에 적을 공고의 사실을 앞선 차례로 세운다. 좁은 창에서는 뒤 항목부터 숨으므로 품목과 개찰 시각이 앞에 온다. 모르는 사실은 뺀다. */
import { dayClockText } from './clock-text';
import type { Notice } from './notice';
import { wonText } from './won';

export function noticeFacts(notice: Notice): readonly string[] {
  const { itemLabel, title, openedAt, baseAmount, floorRate } = notice;
  return [
    // 품목을 모르는 공고는 무엇인지 알 수 있게 공고 이름을 보인다.
    itemLabel ?? title,
    openedAt === null ? null : `${dayClockText(openedAt)} 개찰`,
    `기초금액 ${wonText(baseAmount)}`,
    floorRate === null ? null : `하한율 ${Number(floorRate)}%`
  ].filter((fact) => fact !== null);
}
