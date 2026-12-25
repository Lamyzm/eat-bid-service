/** @module 책임: 사업장별 연결에서 크롬 확장 칸이 말할 상태와 한 줄 설명을 정한다. 한 곳이라도 연결됐으면 연결된 것이다(#1250). */
import type { MyReadinessBusiness } from '@/api/account';

export interface ExtensionView {
  readonly isConnected: boolean;
  readonly name: '연결 전' | '연결됨';
  readonly caption: string;
}

export function extensionView(businesses: readonly MyReadinessBusiness[]): ExtensionView {
  const connected = businesses.filter((business) => business.firstEatObservedAt !== null).length;
  if (connected === 0)
    return {
      isConnected: false,
      name: '연결 전',
      caption: '추가하면 eaT 공고 옆에 eatbid 값이 나와요'
    };
  return {
    isConnected: true,
    name: '연결됨',
    caption:
      connected < businesses.length
        ? `사업장 ${businesses.length}곳 중 ${connected}곳 연결`
        : `사업장 ${businesses.length}곳 모두 연결됐어요`
  };
}
