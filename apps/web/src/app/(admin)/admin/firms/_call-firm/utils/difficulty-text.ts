/** @module 책임: 통화에서 들은 어려워하는 점의 화면 이름과 고르는 차례를 정한다. 결과를 적는 칸, 지난 연락, 인쇄한 대본이 같은 말을 쓴다(#1693). */
import type { OperatorCallDifficulty } from '@/api/operator-calls';

export const DIFFICULTY_TEXT: Readonly<Record<OperatorCallDifficulty, string>> = {
  'choosing-value': '넣을 값 정하기',
  time: '투찰에 드는 시간',
  'few-awards': '낙찰이 적은 것',
  'below-floor': '하한미달',
  'checking-results': '개찰 결과 확인'
};

/** 적힌 차례가 곧 보이는 차례다. */
export const DIFFICULTIES = Object.keys(DIFFICULTY_TEXT) as readonly OperatorCallDifficulty[];
