/**
 * @module 책임: eatbid 사이트와 크롬 확장의 개인정보처리방침을 로그인 없이 읽히는 공개 화면 하나로 조립한다(ADR 0079 결정 6, #486).
 *
 * 사이트 전체 절(`_site`)과 확장 절(`_extension`)은 바뀌는 까닭이 달라 나눠 두었다 — 앞의 것은 `app` 스키마와 위탁처가, 뒤의 것은
 * 확장이 읽고 보내는 값이 바꾼다. 세션·제품 데이터를 읽지 않는 정적 화면이며 로그인 게이트는 `proxy.ts`의 열린 화면 목록이 연다.
 */
import { LegalSection } from '@/shared/ui/legal-document';
import { PageFrame, PageHeader } from '@/shared/ui/page-frame';
import { constructMetadata } from '@/shell/site/metadata';

import { ExtensionPolicy } from './_extension/components/extension-policy';
import { SitePolicy } from './_site/components/site-policy';

export const metadata = constructMetadata({
  title: '개인정보처리방침',
  description: 'eatbid 사이트와 크롬 확장이 처리하는 개인정보, 보유 기간, 위탁과 국외 이전',
  path: '/privacy'
});

/** 방침을 고친 날이다. 내용을 바꾸면 함께 바꾼다. */
// 10절에서 빈 칸(입력 필요)을 뺀 것은 처리 내용을 바꾸지 않아 개정으로 보지 않고 시행일을 그대로 둔다(#709).
// 12절에 `eaT에서 열기`를 적은 것도 같다. 모으고 보내고 남기는 개인정보가 늘지 않는다(#1438).
const EFFECTIVE_DATE = '2026년 12월 10일';

export default function PrivacyPage() {
  return (
    <PageFrame width='narrow' labelledBy='privacy-title' slot='privacy'>
      <PageHeader id='privacy-title' title='개인정보처리방침' aside={`시행 ${EFFECTIVE_DATE}`} />

      <div className='grid gap-8 text-body text-ink-2'>
        <p className='max-w-prose break-keep text-pretty'>
          eatbid(이하 회사)는 개인정보 보호법에 따라 회원의 개인정보를 보호하고 관련 고충을 신속하게
          처리하기 위해 이 방침을 둡니다. 이 방침은 eatbid 사이트(eatbid.net)와 eatbid 크롬 확장
          프로그램에 적용됩니다.
        </p>

        <SitePolicy />
        <ExtensionPolicy />

        <LegalSection id='privacy-change' title='13. 방침 변경'>
          <p>
            방침을 바꾸면 시행 7일 전부터 이 화면에 알립니다. 회원 권리에 중요한 변경은 30일 전부터
            알립니다. 이전 방침은 10절의 개인정보 보호책임자에게 요청하면 보내 드립니다.
          </p>
        </LegalSection>
      </div>
    </PageFrame>
  );
}
