/** @module 책임: 이용권 응답을 칸이 크게 말할 것(남은 날·없음·만료)과 한 줄 설명으로 바꾼다. */
import type { MyReadinessPass } from '@/api/account';
import { kstDateDays } from '@/shared/lib/instant-clock';

export type PassView =
  | { readonly kind: 'days'; readonly daysLeft: number; readonly caption: string }
  | { readonly kind: 'word'; readonly word: '없음' | '만료'; readonly caption: string };

/** `today`는 서버가 요청 때 정한 KST 날짜다. */
export function passView(pass: MyReadinessPass, today: string): PassView {
  switch (pass.state) {
    case 'none':
      return { kind: 'word', word: '없음', caption: '이용권이 생기면 eaT 화면에 값이 나와요' };
    case 'ended':
      return { kind: 'word', word: '만료', caption: `만료일 ${pass.expiresOn}` };
    case 'active': {
      // 서버가 이용 중이라 했으면 만료일 당일까지 쓴다. 날짜가 막 바뀐 순간에도 음수를 보이지 않는다.
      const daysLeft = Math.max(0, kstDateDays(pass.expiresOn) - kstDateDays(today));
      return {
        kind: 'days',
        daysLeft,
        caption:
          daysLeft === 0
            ? `오늘까지 쓸 수 있어요. 만료일 ${pass.expiresOn}`
            : `남았어요. 만료일 ${pass.expiresOn}`
      };
    }
  }
}
