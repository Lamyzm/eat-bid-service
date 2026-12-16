/**
 * @module 책임: 전국 탭의 조회(고른 기간과 다른 기간의 전국 지역)를 주입받아 실행하고 화면 모델 하나로 모은다.
 *
 * 다른 기간도 함께 읽는 까닭: 기간 칸 옆 숫자는 "그 기간으로 바꾸면 남는 공고 수"이고 전국 응답에는 기간 칸 숫자가 없어 그 기간의
 * `meta.sampleCount`로 센다. 두 읽기는 나란히 가서 화면이 기다리는 시간은 하나와 같다. 다른 기간을 못 읽으면 칸 숫자만 뺀다.
 */
import type { NationalAreasV1Response } from '@eatbid/contracts/api/v1/analysis';

import type { MyAreasOverviewRead } from '@/api/account/server';
import { ANALYSIS_PERIODS, type AnalysisPeriod } from '@/shared/lib/analysis-search';

import { presentNational, type NationalPage } from '../_national/utils/present-national';

export async function loadNational(
  period: AnalysisPeriod,
  readNational: (input: { readonly period: AnalysisPeriod }) => Promise<NationalAreasV1Response>,
  readOverview: (input: { readonly period: AnalysisPeriod }) => Promise<MyAreasOverviewRead>
): Promise<NationalPage> {
  // 내 지역은 먼저 펼칠 시도를 고르는 데만 쓴다. 못 읽어도 전국 화면은 공고 많은 시도로 선다.
  const overview = readOverview({ period }).catch(() => null);
  const reads = await Promise.all(
    ANALYSIS_PERIODS.map(async (each) => {
      if (each === period) return { period: each, response: await readNational({ period: each }) };
      try {
        return { period: each, response: await readNational({ period: each }) };
      } catch {
        return { period: each, response: null };
      }
    })
  );
  const current = reads.find((read) => read.period === period)?.response;
  if (current === undefined || current === null) throw new Error('고른 기간의 전국 응답이 없다');
  return {
    period,
    periodCounts: reads.flatMap((read) =>
      read.response === null ? [] : [{ period: read.period, count: read.response.meta.sampleCount }]
    ),
    view: presentNational(current, period),
    preferredSidoId: preferredSido(await overview)
  };
}

function preferredSido(read: MyAreasOverviewRead | null): string | null {
  if (read === null || read.kind !== 'overview') return null;
  return (
    read.response.areas.find((row) => row.reference.sido !== null)?.reference.sido?.codeValueId ??
    null
  );
}
