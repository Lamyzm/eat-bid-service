/** @module 책임: 대본의 글이 A4 한 쪽에 들어가는 가장 큰 글자 크기를 정한다. 줄 수는 글자 수로 어림하며, 종이의 여백과 줄 높이는 `paper.css`와 함께 바꾼다(#1693). */
import type { OperatorCallScript } from '@/api/operator-calls';

/** 한글 글이 낱말 단위로 줄을 바꿀 때 한 글자가 차지하는 폭이다(em). 브라우저에서 잰 값 0.72~0.78의 가운데보다 조금 넉넉하다. */
const CHARACTER_EM = 0.77;
const LINE_EM = 1.5;

/** 길이는 모두 mm다. `size`가 크기의 후보이고, 나머지 이름 끝의 `Em`은 그 크기에 비례하는 높이다. */
const FRONT = { sizes: [6.7, 6, 5.4, 4.8, 4.2, 3.7], height: 214, width: 182, restEm: 4.35 };
const BACK = {
  sizes: [5.1, 4.7, 4.3, 3.9, 3.5],
  height: 257,
  width: 131,
  heardWidth: 47,
  heardEm: 0.94,
  restEm: 0.83,
  rowEm: 3.82
};

const linesOf = (text: string, size: number, width: number) =>
  text
    .split('\n')
    .reduce(
      (sum, line) => sum + Math.max(1, Math.ceil((line.length * CHARACTER_EM * size) / width)),
      0
    );

/** 가장 작은 크기로도 넘치면 그 크기를 쓴다. 넘친 글은 잘리지 않고 다음 쪽으로 이어진다. */
const largestFit = (
  sizes: readonly number[],
  height: number,
  rows: (size: number) => readonly number[]
) =>
  sizes.find((size) => rows(size).reduce((sum, row) => sum + row * size, 0) <= height) ??
  sizes.at(-1)!;

/** 앞면의 할 말 크기(mm)다. */
export const stepSize = (steps: OperatorCallScript['steps']) =>
  largestFit(FRONT.sizes, FRONT.height, (size) =>
    steps.map(({ text }) => FRONT.restEm + LINE_EM * linesOf(text, size, FRONT.width))
  );

/** 뒷면의 답 크기(mm)다. */
export const replySize = (replies: OperatorCallScript['replies']) =>
  largestFit(BACK.sizes, BACK.height, (size) =>
    replies.map(({ heard, text }) =>
      Math.max(
        BACK.rowEm,
        BACK.restEm +
          LINE_EM *
            Math.max(
              linesOf(text, size, BACK.width),
              BACK.heardEm * linesOf(heard, size * BACK.heardEm, BACK.heardWidth)
            )
      )
    )
  );
