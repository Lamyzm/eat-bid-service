/**
 * @module 책임: 들어온 줄 앞뒤에 붙는 작은 표지 `방금 들어옴`·`N분 전 들어옴`을 그린다. 수집 뒤 30분이 지나거나 들어온 시각이 없는
 * 줄(첫 build)에는 아무것도 그리지 않는다(web redesign 02 §2.3·§2.4). 시각은 mart가 싣는 `first_visible_at`·`result_visible_at`이다.
 */
import { arrivedMarkText } from '../utils/present-intake';

export function ArrivedMark({
  arrivedAt,
  asOf
}: {
  /** 그 줄이 처음 보인 시각(서버). */
  readonly arrivedAt: string | null;
  /** 표지를 읽은 시각(서버). 브라우저 시계를 쓰지 않는다. */
  readonly asOf: string | null;
}) {
  const text = arrivedMarkText(arrivedAt, asOf);
  if (text === null) return null;
  return <span className='text-label font-semibold text-brand-strong'>{text}</span>;
}
