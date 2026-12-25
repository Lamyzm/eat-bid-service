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
}

export function extensionView(businesses: readonly MyReadinessBusiness[]): ExtensionView {
  const connected = businesses.filter((business) => business.firstEatObservedAt !== null).length;
  if (connected === 0)
    return {
      isConnected: false,
      name: '연결 전',
      caption: '추가하면 eaT 공고 옆에 eatbid 값이 나와요'
    };
  if (connected < businesses.length)
    return {
      isConnected: true,
      name: '일부 연결',
      caption: `사업장 ${businesses.length}곳 중 ${connected}곳 연결`
    };
  return {
    isConnected: true,
    name: '연결됨',
    caption: `사업장 ${businesses.length}곳 모두 연결됐어요`
  };
}
