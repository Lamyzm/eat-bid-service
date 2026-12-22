import { describe, expect, test } from 'bun:test';

import type {
  ValueCheckModelMonth,
  ValueCheckScoreMonth,
  ValueCheckScoreV1Response,
  ValueCheckTarget
} from '@eatbid/contracts/api/v1/operator';

import { Temporal } from '@eatbid/domain';

import { checkRangeOf, neededPeriod } from './check-range';
import { loadFirmCheck, type FirmCheckInput } from './present-check';

// 9000000016은 검증번호를 통과하는 표본 번호다. 9000000017은 통과하지 못한다.
const NUMBER = '9000000016';

function target(status: ValueCheckTarget['status'], supplierPartyId = '7701'): ValueCheckTarget {
  return {
    valueCheckTargetId: '31',
    firm: { supplierPartyId, supplierLabel: '가나식품', businessNumber: NUMBER },
    reason: '업체 성적 화면에서 계산',
    addedAt: '2026-12-10T01:00:00Z',
    addedByPrincipalId: '1',
    status
  };
}

function replay(wins: number, amount: string, expected: string) {
  return {
    replayWins: wins,
    replayAmount: { amount, currency: 'KRW' as const },
    expectedWins: expected
  };
}

function month(
  value: string,
  actual: ReturnType<typeof replay>,
  eatbid: ReturnType<typeof replay> | null,
  kind: 'learned' | 'formula' = 'formula'
): ValueCheckScoreMonth {
  return {
    month: value,
    auctionCount: 30,
    actual,
    eatbid:
      eatbid === null
        ? { state: 'none', reason: 'not-computed' }
        : { ...eatbid, state: 'value', kind, modelVersion: `${kind}-v1` }
  };
}

/** 옛 꼴의 달에서 모델별 달을 만든다. eatbid 값이 있던 달은 K2 값, 없던 달은 K2 모형 없음이고 B0는 실제와 같은 숫자다. */
function modelMonth(entry: ValueCheckScoreMonth): ValueCheckModelMonth {
  const { eatbid } = entry;
  return {
    month: entry.month,
    auctionCount: entry.auctionCount,
    actual: entry.actual,
    models: [
      eatbid.state === 'value'
        ? {
            state: 'value',
            modelId: 'k2',
            modelVersion: 'k2-v',
            replayWins: eatbid.replayWins,
            replayAmount: eatbid.replayAmount,
            expectedWins: eatbid.expectedWins
          }
        : { state: 'none', modelId: 'k2', reason: 'no-model' },
      { state: 'value', modelId: 'b0', modelVersion: 'b0-v', ...entry.actual }
    ]
  };
}

function scored(
  mark: 'beats' | 'similar' | 'falls-short' | 'not-yet',
  months: readonly ValueCheckScoreMonth[],
  verdictMonths = months.length
): ValueCheckScoreV1Response {
  const verdict = { mark, months: verdictMonths, auctions: 30 * months.length };
  return {
    valueCheckTargetId: '31',
    asOf: '2026-12-10T02:00:00Z',
    score: {
      kind: 'scored',
      buildId: '9',
      calculationVersion: 'value-check-replay-1',
      computedAt: '2026-12-10T05:20:00Z',
      verdict,
      salesReadiness: { readiness: 'not-working', multiplier: '1.03' },
      months: [...months],
      models: {
        selection: {
          month: '2026-12',
          modelId: 'k2',
          reason: 'leader',
          windowFrom: '2026-06',
          windowTo: '2026-11',
          windowAuctionCount: 180,
          windowWins: [
            { modelId: 'k2', replayWins: 9 },
            { modelId: 'b0', replayWins: null }
          ],
          ruleVersion: 'sel-2026-12-16'
        },
        verdict,
        salesReadiness: { readiness: 'not-working', multiplier: '1.03' },
        months: months.map(modelMonth)
      }
    }
  };
}

function input(overrides: Partial<FirmCheckInput>): FirmCheckInput {
  return {
    supplierPartyId: '7701',
    businessNumber: NUMBER,
    listTargets: async () => ({ targets: [] }),
    readScore: async () => {
      throw new Error('성적을 읽지 않아야 한다');
    },
    // 2026-12에 본다. 지난 1년은 2025-12~2026-11이다.
    current: Temporal.PlainYearMonth.from('2026-12'),
    range: checkRangeOf(Temporal.PlainYearMonth.from('2026-12'), {}),
    ...overrides
  };
}

describe('다시 계산한 성적 칸 고르기', () => {
  test('확인 대상이 아닌 업체는 번호를 넣을 수 있으면 계산하기, 검증번호가 틀리면 넣을 수 없음이다', async () => {
    expect(await loadFirmCheck(input({}))).toEqual({ kind: 'not-checked', businessNumber: NUMBER });
    expect(await loadFirmCheck(input({ businessNumber: '9000000017' }))).toEqual({
      kind: 'no-number'
    });
    expect(await loadFirmCheck(input({ businessNumber: null }))).toEqual({ kind: 'no-number' });
  });

  test('다른 업체의 확인 대상 줄은 이 업체 것으로 읽지 않는다', async () => {
    const check = await loadFirmCheck(
      input({ listTargets: async () => ({ targets: [target({ kind: 'pending' }, '8802')] }) })
    );
    expect(check.kind).toBe('not-checked');
  });

  test('대기와 계산 중은 같은 기다림 칸이고, 계산을 시작했으면 시작 시각을 한국 시각으로 든다', async () => {
    expect(
      await loadFirmCheck(
        input({ listTargets: async () => ({ targets: [target({ kind: 'pending' })] }) })
      )
    ).toEqual({ kind: 'waiting', startedText: null });
    expect(
      await loadFirmCheck(
        input({
          listTargets: async () => ({
            targets: [target({ kind: 'computing', startedAt: '2026-12-10T05:07:00Z' })]
          })
        })
      )
    ).toEqual({ kind: 'waiting', startedText: '12월 10일 14:07' });
  });

  test('계산이 실패하면 다시 계산할 대상 번호와 업체 번호를 함께 든다', async () => {
    const check = await loadFirmCheck(
      input({
        listTargets: async () => ({
          targets: [
            target({
              kind: 'failed',
              startedAt: '2026-12-10T05:07:00Z',
              failureCategory: 'CONFIGURATION'
            })
          ]
        })
      })
    );
    expect(check).toEqual({ kind: 'failed', targetId: '31', businessNumber: NUMBER });
  });

  test('목록이나 성적을 읽지 못해도 던지지 않고 그 칸만 읽지 못함이다', async () => {
    expect(
      await loadFirmCheck(
        input({
          listTargets: async () => {
            throw new Error('목록 장애');
          }
        })
      )
    ).toEqual({ kind: 'unavailable' });
    const done = target({
      kind: 'done',
      startedAt: '2026-12-10T05:07:00Z',
      finishedAt: '2026-12-10T05:20:00Z'
    });
    expect(
      await loadFirmCheck(
        input({
          listTargets: async () => ({ targets: [done] }),
          readScore: async () => {
            throw new Error('성적 장애');
          }
        })
      )
    ).toEqual({ kind: 'score-unavailable' });
  });

  test('모델 줄은 값을 낸 달만 더하고 일부만 셌으면 같은 달 실제를 함께 들며, 표지·문장은 선정 모델로 내며 문장 배수는 화면 건수로 다시 나눌 수 있다', async () => {
    const done = target({
      kind: 'done',
      startedAt: '2026-12-10T05:07:00Z',
      finishedAt: '2026-12-10T05:20:00Z'
    });
    const check = await loadFirmCheck(
      input({
        listTargets: async () => ({ targets: [done] }),
        readScore: async () =>
          scored('beats', [
            month(
              '2025-12',
              replay(1, '8111282.00', '1.000000'),
              replay(2, '20000000.00', '1.300000')
            ),
            month('2026-01', replay(0, '0.00', '0.500000'), replay(1, '5474000.00', '0.700000')),
            // K2 모형이 없는 달이다. K2 줄은 이 달을 세지 않고 같은 두 달의 실제를 함께 든다.
            month('2026-02', replay(3, '29324500.00', '2.000000'), null)
          ])
      })
    );
    if (check.kind !== 'scored') throw new Error(`성적이어야 하는데 ${check.kind}이다.`);
    const { card } = check;
    expect(card.verdict).toEqual({ kind: 'eatbid-better' });
    // 문장의 두 건수는 선정 줄 건수(3)와 같은 달 실제(1)라 화면 숫자로 다시 나눌 수 있다.
    expect(card.headline).toBe('K2 값 낙찰 3건은 실제 낙찰 1건의 3.0배예요');
    expect(card.periodText).toBe('2025년 12월~2026년 2월');
    expect([card.auctions, card.placedMonths]).toEqual([90, 3]);
    expect(card.actual).toEqual({ wins: 4, amountText: '3,744만 원' });
    expect(card.models.map((line) => [line.name, line.selected, line.wins, line.partial])).toEqual([
      ['K2', true, 3, { countedMonths: 2, sameActual: { wins: 1, amountText: '811만 원' } }],
      ['B0', false, 4, null]
    ]);
    expect(card.months[2]?.cells?.[0]).toEqual({
      state: 'none',
      modelId: 'k2',
      label: '모형 없음',
      reason: '이 달 계산에 쓸 모형이 아직 없어요'
    });
    expect(card.selection).toEqual({
      monthText: '12월',
      name: 'K2',
      windowText: '2026년 6~11월',
      windowWinsText: 'K2 9건, B0 자료 없음',
      fewRecords: false
    });
    expect(card.facts).toEqual({
      computedText: '12월 10일 14:20',
      calculationVersion: 'value-check-replay-1',
      ruleVersion: 'sel-2026-12-16',
      salesText: '안 먹힘',
      multiplierText: '1.03배'
    });
  });

  test('옛 server가 모델별 줄 없이 답하면 한 줄 숫자로 판을 짓지 않고 읽지 못함이다', async () => {
    const done = target({
      kind: 'done',
      startedAt: '2026-12-10T05:07:00Z',
      finishedAt: '2026-12-10T05:20:00Z'
    });
    const full = scored('beats', [
      month('2026-01', replay(1, '100.00', '1.000000'), replay(1, '100.00', '1.000000'))
    ]);
    if (full.score.kind !== 'scored') throw new Error('성적이어야 한다.');
    const { models: _models, ...legacy } = full.score;
    const check = await loadFirmCheck(
      input({
        listTargets: async () => ({ targets: [done] }),
        readScore: async () => ({ ...full, score: legacy })
      })
    );
    expect(check).toEqual({ kind: 'score-unavailable' });
  });

  test('표지와 평균 배수의 방향이 어긋나면 배수 문장을 두지 않고, 석 달이 안 된 아직 모름은 달 수를 말한다', async () => {
    const done = target({
      kind: 'done',
      startedAt: '2026-12-10T05:07:00Z',
      finishedAt: '2026-12-10T05:20:00Z'
    });
    const read = (mark: 'beats' | 'not-yet') =>
      loadFirmCheck(
        input({
          listTargets: async () => ({ targets: [done] }),
          readScore: async () =>
            scored(mark, [
              month('2026-01', replay(1, '100.00', '1.000000'), replay(0, '0.00', '0.900000'))
            ])
        })
      );
    const beats = await read('beats');
    const notYet = await read('not-yet');
    if (beats.kind !== 'scored' || notYet.kind !== 'scored') throw new Error('성적이어야 한다.');
    expect(beats.card.headline).toBeNull();
    expect(notYet.card.verdict).toEqual({ kind: 'not-yet', notices: 30 });
    // 이 표본은 한 달뿐이라 까닭은 달 수다. 공고 수를 말하는 문장은 아래 시험이 본다.
    expect(notYet.card.headline).toBe('공고를 넣은 달이 석 달도 안 돼서 아직 알 수 없어요');
  });

  test('계산은 끝났는데 공고는 있고 어느 모델도 값을 낸 달이 없으면 값을 내지 못한 빈 칸이다', async () => {
    const done = target({
      kind: 'done',
      startedAt: '2026-12-10T05:07:00Z',
      finishedAt: '2026-12-10T05:20:00Z'
    });
    const check = await loadFirmCheck(
      input({
        listTargets: async () => ({ targets: [done] }),
        readScore: async () => {
          const response = scored('not-yet', [
            month('2026-01', replay(0, '0.00', '0.100000'), null)
          ]);
          if (response.score.kind !== 'scored' || response.score.models === undefined)
            throw new Error('성적이어야 한다.');
          // B0도 기억이 모자라 값을 내지 못한 달이다.
          const months = response.score.models.months.map((entry) => ({
            ...entry,
            models: entry.models.map((cell) => ({
              state: 'none' as const,
              modelId: cell.modelId,
              reason: 'below-memory-minimum' as const
            }))
          }));
          return {
            ...response,
            score: { ...response.score, models: { ...response.score.models, months } }
          };
        }
      })
    );
    expect(check).toEqual({
      kind: 'empty',
      reason: 'no-value',
      targetId: '31',
      businessNumber: NUMBER
    });
  });

  test('계산은 끝났는데 활성 성적에 아직 줄이 없으면 정리 중이고, 넣은 공고가 없으면 공고 없음이다', async () => {
    const done = target({
      kind: 'done',
      startedAt: '2026-12-10T05:07:00Z',
      finishedAt: '2026-12-10T05:20:00Z'
    });
    const read = (score: ValueCheckScoreV1Response) =>
      loadFirmCheck(
        input({ listTargets: async () => ({ targets: [done] }), readScore: async () => score })
      );
    const unpublished = await read({
      valueCheckTargetId: '31',
      asOf: '2026-12-10T02:00:00Z',
      score: { kind: 'none' }
    });
    const noAuctions = await read(
      scored('not-yet', [
        { ...month('2026-01', replay(0, '0.00', '0.000000'), null), auctionCount: 0 }
      ])
    );
    expect([
      unpublished.kind === 'empty' && unpublished.reason,
      noAuctions.kind === 'empty' && noAuctions.reason
    ]).toEqual(['not-published', 'no-auctions']);
  });

  test('비슷해요에는 문장을 두지 않고, 서버가 센 달이 석 달이 안 되면 아직 모름의 까닭은 달 수다', async () => {
    const done = target({
      kind: 'done',
      startedAt: '2026-12-10T05:07:00Z',
      finishedAt: '2026-12-10T05:20:00Z'
    });
    const months = [
      month('2026-01', replay(1, '100.00', '2.000000'), replay(3, '300.00', '6.000000'))
    ];
    const read = (score: ValueCheckScoreV1Response) =>
      loadFirmCheck(
        input({ listTargets: async () => ({ targets: [done] }), readScore: async () => score })
      );
    const similar = await read(scored('similar', months));
    const fewMonths = await read(scored('not-yet', months, 2));
    if (similar.kind !== 'scored' || fewMonths.kind !== 'scored')
      throw new Error('성적이어야 한다.');
    expect(similar.card.headline).toBeNull();
    expect(fewMonths.card.headline).toBe('공고를 넣은 달이 석 달도 안 돼서 아직 알 수 없어요');
  });

  test('석 달을 채웠는데 아직 모름이면 공고 수를 말하고, 평균 배수가 1.0배면 넘음이어도 문장을 두지 않는다', async () => {
    const done = target({
      kind: 'done',
      startedAt: '2026-12-10T05:07:00Z',
      finishedAt: '2026-12-10T05:20:00Z'
    });
    const read = (mark: 'beats' | 'not-yet', ours: string) =>
      loadFirmCheck(
        input({
          listTargets: async () => ({ targets: [done] }),
          readScore: async () =>
            scored(
              mark,
              ['2026-01', '2026-02', '2026-03'].map((value) =>
                month(value, replay(1, '100.00', '1.000000'), replay(1, '100.00', ours))
              )
            )
        })
      );
    const notYet = await read('not-yet', '1.500000');
    const flat = await read('beats', '1.040000');
    if (notYet.kind !== 'scored' || flat.kind !== 'scored') throw new Error('성적이어야 한다.');
    expect(notYet.card.headline).toBe('공고가 90건뿐이라 아직 알 수 없어요');
    expect(flat.card.headline).toBeNull();
  });

  test('3년을 골랐는데 성적의 첫 달이 고른 첫 달보다 늦으면 그 기간을 아직 계산하지 않은 칸이다(#1041)', async () => {
    const done = target({
      kind: 'done',
      startedAt: '2026-12-10T05:07:00Z',
      finishedAt: '2026-12-10T05:20:00Z'
    });
    const current = Temporal.PlainYearMonth.from('2026-12');
    const range = checkRangeOf(current, { checkFrom: '2023-12', checkTo: '2026-11' });
    const asked: unknown[] = [];
    const check = await loadFirmCheck(
      input({
        range,
        listTargets: async () => ({ targets: [done] }),
        readScore: async (_id, wanted) => {
          asked.push(wanted);
          return scored('beats', [
            month('2025-12', replay(1, '100.00', '1.000000'), replay(1, '100.00', '1.000000'))
          ]);
        }
      })
    );
    expect(asked).toEqual([{ from: '2023-12', to: '2026-11' }]);
    expect(check).toEqual({ kind: 'gap', targetId: '31', businessNumber: NUMBER, period: 36 });
  });

  test('범위 주소는 형식이 틀리거나 3년 밖이면 지난 1년이고, 고른 범위의 첫 달까지 담는 가장 짧은 기간을 낸다', () => {
    const current = Temporal.PlainYearMonth.from('2026-12');
    expect(checkRangeOf(current, {})).toEqual({ from: '2025-12', to: '2026-11', isDefault: true });
    expect(checkRangeOf(current, { checkFrom: '2022-01', checkTo: '2026-11' }).isDefault).toBe(
      true
    );
    expect(checkRangeOf(current, { checkFrom: '2026-11', checkTo: '2026-01' }).isDefault).toBe(
      true
    );
    expect(checkRangeOf(current, { checkFrom: '2024-12', checkTo: '2026-11' })).toEqual({
      from: '2024-12',
      to: '2026-11',
      isDefault: false
    });
    expect(
      neededPeriod(current, checkRangeOf(current, { checkFrom: '2024-12', checkTo: '2025-03' }))
    ).toBe(24);
    expect(
      neededPeriod(current, checkRangeOf(current, { checkFrom: '2024-11', checkTo: '2025-03' }))
    ).toBe(36);
  });
});
