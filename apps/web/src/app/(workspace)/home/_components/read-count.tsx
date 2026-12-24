/**
 * @module 책임: 칸의 주인공 건수를 그린다. 수집이 늦어 아직 읽지 못했으면(`null`) 그 자리에 `–`를 쓰고, 읽기 도구에는 `건수 모름`으로 읽힌다. 두 모습을 한
 * 부품이 그려야 뒤늦게 읽은 건수가 처음 보이는 숫자처럼 구르지 않는다(#1289).
 */
import { EntryNumber } from '@/shared/ui/expand-board/entry-number';

export function ReadCount({
  children,
  followed
}: {
  readonly children: string | null;
  /** 바로 뒤에 다른 글이 이어지는지다(`EntryNumber`의 `followed`). */
  readonly followed: boolean;
}) {
  const isUnread = children === null;
  return (
    <>
      <span aria-hidden={isUnread || undefined}>
        <EntryNumber followed={followed}>{children ?? '–'}</EntryNumber>
      </span>
      {isUnread ? <span className='sr-only'>건수 모름</span> : null}
    </>
  );
}
