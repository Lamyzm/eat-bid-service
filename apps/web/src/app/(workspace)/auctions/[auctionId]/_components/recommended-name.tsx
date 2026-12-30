/** @module 책임: `eatbid 추천`과 합친 방식의 이름을 그린다. 이름 자리가 좁은 폭에서는 `eatbid`를 숨겨, 뒤에 선 방식이 잘리지 않게 한다. */
import type { SelectableValueMethod } from '@eatbid/contracts/api/v1/me';

import { MergedName } from '@/entities/value-method/components/merged-name';
import { RECOMMENDED_SHORT } from '@/entities/value-method/utils/recommended-name';

export function RecommendedName({
  sole,
  brandClassName
}: {
  readonly sole: SelectableValueMethod | null;
  /** 어느 폭에서 `eatbid`를 숨기는가다. */
  readonly brandClassName: string;
}) {
  return (
    <>
      <span className={brandClassName}>eatbid </span>
      <MergedName name={RECOMMENDED_SHORT} sole={sole} />
    </>
  );
}
