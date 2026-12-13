/**
 * @module 책임: 점검 중일 때 화면 전체를 `page.maintenance` 한 덩이(그림·제목·끝나는 시각 한 줄)로 그린다. 점검을 켜는 플래그와 끝나는
 * 시각은 부르는 쪽(runtime config)이 넘긴다 — 이 부품은 설정을 읽지 않아 어디서 켜든 같은 꼴이다.
 */
import { CUSTOMER_STATES, customerStateCopy } from '@eatbid/state-words';
import type { Temporal } from '@eatbid/domain';

import { StatePage } from './state-page';

type MaintenancePageProps = {
  /** 끝나는 시각을 모르면 줄을 만들지 않는다. 짐작한 시각을 적으면 그 시각에 다시 와도 닫혀 있을 수 있다. */
  readonly endsAt?: Temporal.ZonedDateTime;
  /** 올해가 아니면 연도까지 적으려고 오늘을 받는다. 오늘은 주입된 Clock에서 읽는다(AGENTS 15). */
  readonly today: Temporal.PlainDate;
};

/** 할 일 단추가 없다 — 점검이 끝나면 화면이 다시 열리는 것 말고 사용자가 할 일이 없다(state-words §3.1). */
export function MaintenancePage({ endsAt, today }: MaintenancePageProps) {
  const copy = customerStateCopy(
    'page.maintenance',
    endsAt === undefined ? { today } : { endsAt, today }
  );
  return (
    <StatePage
      art={CUSTOMER_STATES['page.maintenance'].art}
      title={copy.title}
      detail={copy.detail}
    />
  );
}
