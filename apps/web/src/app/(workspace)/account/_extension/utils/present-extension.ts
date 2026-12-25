/**
 * @module 책임: 사업장별 연결에서 크롬 확장 칸이 말할 상태와 한 줄 설명을 정한다. 일부만 연결됐으면 준비 단계와 계정 단추의 점처럼 남은 일이 있다고
 * 말한다(PDR-0017 결정 3, #1250).
 */
import type { MyReadinessBusiness } from '@/api/account';

export interface ExtensionView {
  /** 한 곳이라도 연결됐다. 확장이 깔려 있으므로 추가 단추가 필요 없다. */
  readonly isConnected: boolean;
  readonly name: '연결 전' | '일부 연결' | '연결됨';
  readonly caption: string;
  /** 펼친 칸이 말하는, 지금 할 일이나 되는 일 한 문장이다. */
  readonly guide: string;
}

export function extensionView(businesses: readonly MyReadinessBusiness[]): ExtensionView {
  const connected = businesses.filter((business) => business.firstEatObservedAt !== null).length;
  if (connected === 0)
    return {
      isConnected: false,
      name: '연결 전',
      caption: '추가하면 eaT 공고 옆에 eatbid 값이 나와요',
      guide: 'eaT 공고 옆에 eatbid 값이 나와요'
    };
  if (connected < businesses.length)
    return {
      isConnected: true,
      name: '일부 연결',
      caption: `사업장 ${businesses.length}곳 중 ${connected}곳 연결`,
      guide: '연결할 사업장의 계정으로 eaT에 로그인한 뒤, 공고에서 eatbid 패널을 열면 연결돼요'
    };
  return {
    isConnected: true,
    name: '연결됨',
    caption:
      connected === 1 ? '사업장 1곳이 연결됐어요' : `사업장 ${businesses.length}곳 모두 연결됐어요`,
    guide: 'eaT 공고를 열면 옆에 eatbid 패널이 나와요'
  };
}
