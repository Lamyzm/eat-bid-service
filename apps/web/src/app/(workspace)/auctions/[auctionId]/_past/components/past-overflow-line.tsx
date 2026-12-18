/**
 * @module 책임: 지난 낙찰 그림 위 넘침 문장 한 줄을 그린다. 넘는 공고가 없으면 글을 비우되 한 줄 자리는 남겨, 개찰 전 판과 개찰 뒤 판의 그림이 같은
 * 자리에서 시작하게 한다.
 */
import { pastOverflowText } from '../utils/past-plot';

const LINE = 'text-table text-ink-2 max-sm:min-h-10';

export function PastOverflowLine({ gaps }: { readonly gaps: readonly string[] }) {
  const text = pastOverflowText(gaps);
  // 줄을 지우면 넘는 공고가 있는 학교와 없는 학교의 그림 높이가 달라지고, 조건 칩을 누를 때 줄이 켜졌다 꺼지며 그림이 밀린다. 빈칸 한 칸으로
  // 글줄 높이만 남기고 읽기 프로그램에는 숨긴다. 문장이 두 줄로 감기는 좁은 폭에서는 늘 두 줄 자리를 잡는다(#1136 리뷰 2회차).
  return text === null ? (
    <p aria-hidden='true' className={LINE}>
      {'\u00a0'}
    </p>
  ) : (
    <p className={LINE}>{text}</p>
  );
}
