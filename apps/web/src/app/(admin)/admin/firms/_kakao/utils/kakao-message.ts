/** @module 책임: 카톡으로 보낼 글을 고른 것에 맞춰 짓는다. 화면에 보이는 글과 복사하는 글이 여기서 함께 나온다(#1737). */
import { firmRecordRoute } from '@/routing/firm-record';
import { HELP_PATH } from '@/routing/help';

export interface KakaoPicks {
  readonly record: boolean;
  readonly manual: boolean;
}

export interface KakaoMessage {
  readonly greeting: string;
  readonly intro: string;
  readonly links: readonly { readonly name: string; readonly address: string }[];
}

interface KakaoMessageInput {
  /** eaT에 적힌 상호 그대로다. 모르면 null이고 이름 없이 인사한다. */
  readonly firmLabel: string | null;
  readonly picks: KakaoPicks;
  readonly origin: string;
  /** 아직 링크를 만들지 않았으면 null이고, 주소 끝을 비워 보인다. */
  readonly recordToken: string | null;
}

/** 고른 것마다 둘째 줄이다. */
const INTRO = {
  both: '투찰 기록과 사용 설명서를 보내드려요.',
  record: '투찰 기록을 보내드려요.',
  manual: '사용 설명서를 보내드려요.'
} as const;

const addressOf = (path: string, origin: string) => new URL(path, origin).href;

/** 보낼 것을 하나도 고르지 않았으면 null이다. */
export function kakaoMessage({
  firmLabel,
  picks,
  origin,
  recordToken
}: KakaoMessageInput): KakaoMessage | null {
  if (!picks.record && !picks.manual) return null;
  const record = {
    name: '투찰 기록',
    address:
      recordToken === null
        ? `${addressOf(firmRecordRoute(''), origin)}…`
        : addressOf(firmRecordRoute(recordToken), origin)
  };
  const manual = { name: '사용 설명서', address: addressOf(HELP_PATH, origin) };
  return {
    greeting: `${firmLabel === null ? '' : `${firmLabel} `}대표님, 안녕하세요. eatbid입니다.`,
    intro: INTRO[picks.record && picks.manual ? 'both' : picks.record ? 'record' : 'manual'],
    links: [...(picks.record ? [record] : []), ...(picks.manual ? [manual] : [])]
  };
}

export function messageText({ greeting, intro, links }: KakaoMessage): string {
  return [greeting, intro, ...links.map(({ name, address }) => `${name} ${address}`)].join('\n');
}
