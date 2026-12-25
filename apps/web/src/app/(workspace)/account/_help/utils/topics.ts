/** @module 책임: 내 계정에서 바로 답하는 도움말 주제와 차례를 정한다. 답의 글은 `help-answer.tsx`가, 온 도움말은 공개 `/help`가 갖는다. */
export const HELP_TOPICS = [
  { id: 'add', title: '확장 추가하기' },
  { id: 'open', title: '확장 열기' },
  { id: 'extend', title: '이용권 연장' },
  { id: 'unobserved', title: '사업장이 확인 중이에요' },
  { id: 'other-account', title: '다른 구글 계정으로 들어왔어요' }
] as const;

export type HelpTopic = (typeof HELP_TOPICS)[number];
