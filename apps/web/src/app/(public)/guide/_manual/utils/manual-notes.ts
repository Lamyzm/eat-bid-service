/** @module 책임: 설명서 끝에 두는 `알아 둘 점`과, 화면에 뜬 글에서 도움말 글로 가는 목록을 소유한다(#1633). 뜬 글은 상태 사전에서 그대로 읽는다. */
import { CUSTOMER_STATES } from '@eatbid/state-words';

export interface ManualNote {
  readonly fact: string;
  readonly more?: string;
}

export const MANUAL_NOTES: readonly ManualNote[] = [
  { fact: '지역과 품목마다 한 계정만 이용할 수 있어요', more: '값은 그 지역 공고에만 나와요.' },
  { fact: 'eatbid 값은 다른 업체가 넣은 값과 같을 수 있어요' },
  { fact: '입찰은 직접 해요', more: 'eatbid는 입찰금액 칸까지만 채워요.' }
];

/** 처음 쓰는 날 만나는 차례로 적는다. */
const STUCK_STATES = [
  'eatbid.sign-in',
  'eat.sign-in',
  'eat.open-detail',
  'business.unregistered',
  'value.pass-waiting',
  'value.not-yet',
  'value.not-offered'
] as const;

/** 제목이 사실에 따라 바뀌거나 도움말 글이 없는 상태는 목록에 적을 수 없다. 사전이 바뀌면 시험에서 드러난다. */
export const MANUAL_STUCK = STUCK_STATES.map((code) => {
  const state = CUSTOMER_STATES[code];
  const title = state.title;
  if (typeof title !== 'string' || state.help === undefined) {
    throw new Error(`상태 사전 ${code}에 고정 제목과 도움말 글이 없다`);
  }
  return { title, help: state.help };
});
