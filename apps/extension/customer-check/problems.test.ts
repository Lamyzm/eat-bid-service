import { expect, test } from 'bun:test';

import { findProblems } from './problems.mjs';
import { renderReport } from './report.mjs';

const lists = {
  first: { total: 3, valued: 2, reasons: [['floor-rate-excluded', 1]] },
  seat: { total: 2, valued: 1, reasons: [['floor-rate-excluded', 1]] },
  missingFromFirst: [], afterFirst: 0, valuedOutsideSeat: [], mainItem: 2, items: [['농산물', 2], ['축산물', 1]],
};
const values = { count: 4, lowest: 880_000, middle: 890_000, highest: 903_000, different: 4, mostCommon: { rate: 880_000, count: 1 }, methods: [['가', 4]], comparedNotices: 2, sameAmountNotices: [], closestGap: 4 };
const screen = { name: '홈', address: '/home', landedOn: '/home', file: '01-home.png', status: 200, models: [], paint: 900, overflow: 0, slowest: [{ path: '/api/v1/me/home', milliseconds: 120 }], failures: [], refusedWrites: [], pageErrors: [] };
const fine = {
  lists, values, screens: [screen],
  pairs: [{ label: '예시중학교, 예시푸드', same: true, complete: true, answers: { list: '900원', detail: '900원', panel: '900원' } }],
  fill: { won: '3,503,135', result: 'filled', amount: '3,503,135', bidRate: '88.463', bidButtonPresses: 0 },
  outsideRequests: ['https://static.cloudflareinsights.com/beacon.min.js'],
};
const only = (change: object) => findProblems({ ...fine, ...change });

test('하한율 88% 공고와 막아 둔 방문 집계는 정상이다', () => expect(findProblems(fine)).toEqual([]));

test('값이 나와야 하는 공고에 값이 없으면 까닭과 함께 적는다', () => {
  expect(only({ lists: { ...lists, seat: { total: 2, valued: 0, reasons: [['not-computed', 2]] } } })).toEqual(['자리 지역의 공고 2건에 값이 없습니다(계산 전).']);
});

test('세 곳의 답이 다르거나 확장으로 확인하지 못한 공고를 적는다', () => {
  const problems = only({ pairs: [{ label: '예시중학교, 예시푸드', same: false, complete: true, answers: { list: '3503135원', detail: '3503135원', panel: 'value.not-yet' } }, { label: '예시고등학교, 예시푸드', skipped: '기초금액을 모릅니다' }] });
  expect(problems.length).toBe(2);
  expect(problems[0]).toMatch(/목록 3,503,135원, 상세 3,503,135원, 확장 계산 전/u);
  expect(problems[1]).toMatch(/확인하지 못했습니다/u);
});

test('패널에 끝내 채워지지 않은 칸이 있으면 적는다', () => {
  expect(only({ pairs: [{ ...fine.pairs[0], complete: false }] })).toEqual(['예시중학교, 예시푸드: 확장 패널에 기다려도 채워지지 않은 칸이 있습니다.']);
});

test('넣은 금액이 추천과 다르거나 입찰 단추가 눌리면 적는다', () => {
  expect(only({ fill: { ...fine.fill, amount: '3,503,136' } }).length).toBe(1);
  expect(only({ fill: { ...fine.fill, bidButtonPresses: 1 } })).toEqual(['확장이 입찰 단추를 눌렀습니다.']);
});

test('화면의 오류, 옮겨진 주소, 방식 이름, 느린 화면, 가로 넘침을 저마다 적는다', () => {
  const broken = { ...screen, status: 500, landedOn: '/login', models: ['K2'], paint: 2_600, overflow: 12, failures: ['GET /api/v1/me/home 500'], pageErrors: ['같은 오류', '같은 오류'] };
  expect(only({ screens: [broken] }).length).toBe(7);
});

test('여러 화면에서 되풀이된 실패는 한 번만 적고 화면 이름을 모은다', () => {
  const failures = ['GET /api/v1/me/home 500', 'GET /api/v1/me/home 500'];
  expect(only({ screens: [{ ...screen, failures }, { ...screen, name: '결과', failures }] })).toEqual(['요청이 실패했습니다: GET /api/v1/me/home 500 (홈, 결과)']);
});

test('eatbid가 아닌 곳으로 가려던 요청을 막았으면 그 주소를 적는다', () => {
  expect(only({ outsideRequests: ['https://example.com/a', 'https://example.com/b'] })).toEqual(['eatbid가 아닌 곳으로 보내려던 요청을 막았습니다(example.com).']);
});

test('보고서는 확인할 것의 수를 맨 위에 적고, 값이 없어도 만들어진다', () => {
  const report = renderReport({ startedAt: '2027-01-05 09:00:00', seatName: '가상도 예시시 농산물', businessCount: 2, lists, values: null, pairs: fine.pairs, screens: [screen], problems: ['확인할 것 하나'] });
  expect(report.split('\n')[2]).toMatch(/확인할 것이 1가지/u);
  expect(report).toMatch(/값이 나온 공고가 없습니다/u);
  expect(report).toMatch(/3건 가운데 2건\(67%\)/u);
});
