/**
 * @module 책임: 공고 상세 시험의 `eatbid 추천`이 달마다 어느 방식의 값인지를 계정마다 하나로 정하고, 상세가 그것을 묻는 요청에 답한다. 지난 공고의 추천 값과 방식 응답이 같은 규칙을
 * 읽어야 화면이 둘을 이어 붙였는지 드러난다. 제품 코드는 import하지 않는다.
 */
import {
  maxValueMethodMonths,
  myValueMethodWinsV1Operations,
  myValueMethodWinsV1ResponseSchema,
  VALUE_METHODS,
  type SelectableValueMethod
} from '@eatbid/contracts/api/v1/me';

import { splitsValues } from '../split-values';
import { hasTail } from './account-scene';
import { kstAt, minutesFromNow, modelRate, type Round } from './world';

/** 섞인 계정은 최근 몇 달만 K2다. */
const K2_MONTHS = 3;
const VERSION = 'model-values-v2';

function monthIndex(month: string): number {
  const [year, at] = month.split('-').map(Number);
  return year! * 12 + at!;
}

/** 그 달에 고른 방식이다. 보통 계정은 늘 K2다. `-mixed` 계정은 최근 세 달이 K2이고 그 앞이 V6이며, 짝수 번호 사업장은 늘 V6다. */
export function chosenMethod(
  request: Request,
  businessId: string,
  month: string
): SelectableValueMethod {
  if (!hasTail(request, 'mixed')) return 'k2';
  if (Number(businessId) % 2 === 0) return 'v6';
  return monthIndex(kstAt(0).slice(0, 7)) - monthIndex(month) < K2_MONTHS ? 'k2' : 'v6';
}

/** 그 달의 추천과 같은 방식이다. 나눈 값은 어느 방식과도 같지 않다. */
const sameMethod = (request: Request, businessId: string, month: string) =>
  splitsValues(request) ? null : chosenMethod(request, businessId, month);

/** 서버가 추천으로 준 값이다. 나눈 값은 고른 방식의 값에서 사업장마다 다르게 비켜 있다. */
export function recommendedRate(
  request: Request,
  round: Round,
  { businessId, party }: { readonly businessId: string; readonly party: string }
): number | null {
  const method = chosenMethod(request, businessId, round.openedAt.slice(0, 7));
  const whole = modelRate(round, party, method);
  if (whole === null || !splitsValues(request)) return whole;
  return Number((whole + 0.0113 * (Number(party) % 10)).toFixed(4));
}

/** 나눈 값을 실은 응답은 계산판 뒤에 그 표지가 붙는다(ADR 0142). */
export function valueVersion(request: Request): string {
  return splitsValues(request) ? `${VERSION}+past-split-1` : VERSION;
}

function monthsBetween(from: string, through: string): readonly string[] {
  return Array.from({ length: monthIndex(through) - monthIndex(from) + 1 }, (_unused, index) => {
    const at = monthIndex(from) + index - 1;
    return `${Math.floor(at / 12)}-${String((at % 12) + 1).padStart(2, '0')}`;
  });
}

const NO_MONEY = { amount: '0.00', currency: 'KRW' } as const;
const FIGURES = {
  compared: 3,
  won: 0,
  wonAmount: NO_MONEY,
  replayWon: 0,
  replayAmount: NO_MONEY,
  missed: 0,
  replayWonMissed: 0,
  replayAmountMissed: NO_MONEY
};

/** 두 해 앞 같은 달부터 묻는 것은 상세뿐이다. 결과와 홈의 요청은 저마다의 응답기가 답한다. */
export function valueSourceResponse(request: Request): Response | undefined {
  const { pathname, searchParams } = new URL(request.url);
  if (pathname !== myValueMethodWinsV1Operations.getMyValueMethodWins.openApiPath) return undefined;
  const fromMonth = searchParams.get('fromMonth');
  const throughMonth = searchParams.get('throughMonth');
  const [businessId, ...others] = searchParams.getAll('businessId');
  if (fromMonth === null || throughMonth === null || businessId === undefined || others.length > 0)
    return undefined;
  const asked = monthsBetween(fromMonth, throughMonth);
  if (asked.length !== maxValueMethodMonths + 1) return undefined;
  const months = asked.slice(1);
  const found = asked.map((month) => sameMethod(request, businessId, month));
  return Response.json(
    myValueMethodWinsV1ResponseSchema.parse({
      fromMonth,
      throughMonth,
      methods: VALUE_METHODS.map((method) => ({
        method,
        figures: FIGURES,
        months: months.map((month) => ({ month, figures: FIGURES }))
      })),
      selectedSource: {
        method: found.every((method) => method === found[0]) ? found[0] : null,
        months: months.map((month) => ({ month, method: sameMethod(request, businessId, month) }))
      },
      basis: {
        asOf: minutesFromNow(0),
        calculationVersion: 'value-method-wins-1',
        roundSummaryBuildId: '88',
        replayBuild: { buildId: '91', computedAt: minutesFromNow(-90) }
      }
    })
  );
}
