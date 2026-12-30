/**
 * @module 책임: 전국 개찰의 첫 읽기 — 개찰일 목록 둘, 등록 사업장, 수집 표지 — 를 주입받아 한꺼번에 실행하고 화면이 고를 상태 하나로 모은다. 하루 본문은 고른
 * 날을 아는 브라우저가 받는다. 못 읽은 것은 비워 두어 브라우저가 다시 부른다.
 */
import type { MyBusinessesV1Response } from '@eatbid/contracts/api/v1/me';

import {
  scopeOfSession,
  type CurrentSessionRead,
  type MyOpeningDaysRead,
  type PrivateWorkspaceScope
} from '@/api/account';
import type { MyBusinessesRead } from '@/api/account/server';
import type { IntakeStatusV1Response } from '@/api/intake';
import type { OpeningDaysV1Response } from '@/api/opening-days';

export interface OpeningsReads {
  readonly dates: OpeningDaysV1Response | null;
  readonly myDates: MyOpeningDaysRead | null;
  readonly businesses: MyBusinessesV1Response | null;
  readonly marks: IntakeStatusV1Response | null;
}

export type OpeningsLoad =
  | {
      readonly kind: 'ready';
      readonly owner: PrivateWorkspaceScope;
      readonly businessIds: readonly string[];
      readonly reads: OpeningsReads;
    }
  /** 주소의 사업장이 이 계정의 것이 아니다. */
  | { readonly kind: 'forbidden' }
  /** 어느 계정의 화면인지 모른다. */
  | { readonly kind: 'failed' };

export interface OpeningsDependencies {
  /** 고른 사업장이다. 비면 계정의 모든 사업장이다. */
  readonly businessIds: readonly string[];
  readonly readDates: () => Promise<OpeningDaysV1Response>;
  readonly readMyDates: (businessIds: readonly string[]) => Promise<MyOpeningDaysRead>;
  readonly readBusinesses: () => Promise<MyBusinessesRead>;
  readonly readSession: () => Promise<CurrentSessionRead>;
  readonly readMarks: () => Promise<IntakeStatusV1Response>;
}

const orNull = <Value>(read: Promise<Value>): Promise<Value | null> => read.catch(() => null);

export async function loadOpenings({
  businessIds,
  readDates,
  readMyDates,
  readBusinesses,
  readSession,
  readMarks
}: OpeningsDependencies): Promise<OpeningsLoad> {
  const [dates, myDates, listed, session, marks] = await Promise.all([
    orNull(readDates()),
    orNull(readMyDates(businessIds)),
    orNull(readBusinesses()),
    orNull(readSession()),
    orNull(readMarks())
  ]);
  if (myDates?.kind === 'forbidden') return { kind: 'forbidden' };
  const owner = session === null ? null : scopeOfSession(session);
  if (owner === null) return { kind: 'failed' };
  const businesses = listed?.kind === 'businesses' ? listed.response : null;
  return {
    kind: 'ready',
    owner,
    businessIds,
    reads: { dates, myDates, businesses, marks }
  };
}
