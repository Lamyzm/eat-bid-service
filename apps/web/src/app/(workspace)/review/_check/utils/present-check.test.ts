import { describe, expect, test } from 'bun:test';

import type {
  ValueCheckScoreMonth,
  ValueCheckScoreV1Response,
  ValueCheckTarget
} from '@eatbid/contracts/api/v1/operator';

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

function scored(
  mark: 'beats' | 'similar' | 'falls-short' | 'not-yet',
  months: readonly ValueCheckScoreMonth[]
): ValueCheckScoreV1Response {
  return {
    valueCheckTargetId: '31',
    asOf: '2026-12-10T02:00:00Z',
    score: {
      kind: 'scored',
      buildId: '9',
      calculationVersion: 'value-check-replay-1',
      computedAt: '2026-12-10T05:20:00Z',
      verdict: { mark, months: months.length, auctions: 30 * months.length },
      salesReadiness: { readiness: 'not-working', multiplier: '1.03' },
      months: [...months]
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

  test('두 줄은 eatbid 값이 선 달만 더하고, 표지는 서버 판정을 옮기며 배수 문장은 평균에서 낸다', async () => {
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
              replay(2, '20000000.00', '1.300000'),
              'learned'
            ),
            month('2026-01', replay(0, '0.00', '0.500000'), replay(1, '5474000.00', '0.700000')),
            // eatbid 값이 없는 달의 내 낙찰은 두 줄에 넣지 않는다.
            month('2026-02', replay(3, '29324500.00', '2.000000'), null)
          ])
      })
    );
    if (check.kind !== 'scored') throw new Error(`성적이어야 하는데 ${check.kind}이다.`);
    const { card } = check;
    expect(card.verdict).toEqual({ kind: 'eatbid-better' });
    expect(card.headline).toBe('평균으로 보면 eatbid 값이 내 값보다 1.3배 많이 따요');
    expect(card.periodText).toBe('2025년 12월~2026년 2월');
    expect([card.auctions, card.countedMonths]).toEqual([60, 2]);
    expect(card.ours).toEqual({
      wins: 3,
      amountText: '2,547만 원',
      averageText: '2.0',
      emptyMonths: 0
    });
    expect(card.mine).toEqual({
      wins: 1,
      amountText: '811만 원',
      averageText: '1.5',
      emptyMonths: 1
    });
    expect(card.months.map((row) => [row.label, row.mine.wins, row.ours?.wins ?? null])).toEqual([
      ['2025년 12월', 1, 2],
      ['2026년 1월', 0, 1],
      ['2월', 3, null]
    ]);
    expect(card.facts).toEqual({
      learnedMonths: 1,
      formulaMonths: 1,
      computedText: '12월 10일 14:20',
      calculationVersion: 'value-check-replay-1',
      salesText: '안 먹힘',
      multiplierText: '1.03배'
    });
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

  test('계산은 끝났는데 공고는 있고 eatbid 값이 선 달이 없으면 값을 내지 못한 빈 칸이다', async () => {
    const done = target({
      kind: 'done',
      startedAt: '2026-12-10T05:07:00Z',
      finishedAt: '2026-12-10T05:20:00Z'
    });
    const check = await loadFirmCheck(
      input({
        listTargets: async () => ({ targets: [done] }),
        readScore: async () =>
          scored('not-yet', [month('2026-01', replay(0, '0.00', '0.100000'), null)])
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
    const notYet = scored('not-yet', months);
    if (notYet.score.kind !== 'scored') throw new Error('성적이어야 한다.');
    const fewMonths = await read({
      ...notYet,
      score: { ...notYet.score, verdict: { mark: 'not-yet', months: 2, auctions: 90 } }
    });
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
});
