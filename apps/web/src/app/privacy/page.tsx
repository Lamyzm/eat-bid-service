/**
 * @module 책임: 크롬 웹 스토어가 요구하는 eatbid 확장의 개인정보처리방침을 로그인 없이 읽히는 공개 화면으로 낸다(ADR 0079 결정 6).
 *
 * 문장은 확장이 실제로 읽고 보내는 값과 한 줄씩 맞아야 한다(`apps/extension/README.md`의 #270·#272 절, ADR 0077). 확장이 읽거나
 * 보내는 값을 바꾸는 변경은 이 화면과 `apps/extension/STORE.md`의 데이터 사용 공개를 같이 고친다. 세션·제품 데이터를 읽지 않는
 * 정적 화면이라 업무 셸(탐색·계정 칸) 밖에 두고, 로그인 게이트는 `proxy.ts`의 열린 화면 목록이 연다.
 */
import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { PageFrame, PageHeader } from '@/shared/ui/page-frame';

export const metadata: Metadata = {
  title: '개인정보처리방침',
  description: 'eatbid 크롬 확장이 읽는 값, eatbid 서버로 보내는 값, 남기는 값'
};

/** 방침을 고친 날이다. 내용을 바꾸면 함께 바꾼다. */
const EFFECTIVE_DATE = '2026년 12월 8일';

function Section({
  id,
  title,
  children
}: {
  readonly id: string;
  readonly title: string;
  readonly children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className='grid gap-3'>
      <h2 id={id} className='text-body font-bold'>
        {title}
      </h2>
      {children}
    </section>
  );
}

function Items({ children }: { readonly children: ReactNode }) {
  return <ul className='grid list-disc gap-1.5 pl-6'>{children}</ul>;
}

export default function PrivacyPage() {
  return (
    <PageFrame labelledBy='privacy-title' slot='privacy'>
      <PageHeader id='privacy-title' title='개인정보처리방침' aside={`시행 ${EFFECTIVE_DATE}`} />

      <div className='grid gap-8 text-body text-ink-2'>
        <p>
          이 방침은 eatbid 크롬 확장 프로그램(이하 확장)과 확장이 부르는 eatbid 사이트(eatbid.net)에
          적용됩니다. 확장은 eaT 공고 화면 옆 사이드 패널에 eatbid 값을 띄우고, 사용자가 누를 때 eaT
          입찰금액 칸에 그 값을 넣습니다.
        </p>

        <Section id='privacy-read' title='확장이 eaT 화면에서 읽는 값'>
          <p>
            eaT가 공고 화면을 열 때 이미 불러 둔 값만 읽습니다. 값을 읽으려고 eaT에 요청을 더 보내지
            않습니다.
          </p>
          <Items>
            <li>공고번호와 차수</li>
            <li>eaT에 로그인한 업체의 이름과 사업자번호</li>
            <li>eaT가 알려 주는 넣을 수 있는지와 그 사유</li>
            <li>공고의 기초가격</li>
            <li>입찰금액 칸의 값과 그 옆 투찰률 표시</li>
            <li>그 업체가 eaT에 이미 넣은 입찰금액</li>
          </Items>
        </Section>

        <Section id='privacy-send' title='eatbid 서버로 보내는 값'>
          <Items>
            <li>
              eatbid 사이트 로그인 쿠키. 브라우저가 eatbid.net으로 가는 요청에 싣습니다. 확장은
              쿠키를 읽거나 따로 저장하지 않습니다.
            </li>
            <li>eatbid 값을 받을 때: 공고번호와 eatbid에 등록한 사업장의 번호</li>
            <li>
              eaT 화면을 읽은 뒤 한 번: 공고번호, eaT가 알려 준 넣을 수 있는지와 그 사유, eaT에 이미
              넣은 입찰금액(안 넣었으면 없음)
            </li>
          </Items>
        </Section>

        <Section id='privacy-not-send' title='보내지 않는 값'>
          <Items>
            <li>
              사업자번호와 업체 이름. 확장 안에서 eatbid에 등록한 사업장과 맞추는 데만 씁니다.
            </li>
            <li>eaT 응답 원문, 서명과 보증서 칸</li>
            <li>입찰금액 칸에 치고 있는, 아직 eaT에 내지 않은 값</li>
            <li>eaT 로그인 정보와 eaT 쿠키</li>
          </Items>
        </Section>

        <Section id='privacy-keep' title='eatbid 서버에 남는 값과 쓰는 곳'>
          <Items>
            <li>사이드 패널에 띄운 eatbid 값(사업장과 공고별)</li>
            <li>eaT에서 읽어 보낸 넣을 수 있는지, 그 사유, 넣은 입찰금액(사업장과 공고별)</li>
          </Items>
          <p>
            남은 값은 그 사업장이 넣은 금액과 eatbid 값을 견주는 사이트 화면과 eatbid 값을 고치는 데
            씁니다. 그 사업장을 등록한 계정과 eatbid 운영자만 봅니다. 팔거나 광고에 쓰지 않습니다.
          </p>
        </Section>

        <Section id='privacy-eat' title='eaT에서 하는 일'>
          <p>
            사용자가 사이드 패널의 금액 칸에 넣기를 누를 때만 eaT 입찰금액 칸 하나에 값을 넣습니다.
            입찰서를 내거나 서명하지 않고 eaT 저장 주소를 부르지 않습니다. 입찰서 제출과 서명은
            사용자가 eaT에서 합니다.
          </p>
        </Section>

        <Section id='privacy-browser' title='브라우저에 남는 값'>
          <p>
            확장은 브라우저 저장소에 값을 두지 않습니다. 복사를 누르면 eatbid 값(원 금액)을
            클립보드에 넣습니다.
          </p>
        </Section>

        <Section id='privacy-permissions' title='확장이 쓰는 권한'>
          <Items>
            <li>사이드 패널: eaT 화면 옆에 패널을 엽니다.</li>
            <li>메뉴: 확장 단추의 오른쪽 클릭 메뉴에 연습 화면을 둡니다.</li>
            <li>eatbid.net 접근: 로그인한 계정으로 eatbid 값을 받고 위의 값을 남깁니다.</li>
            <li>
              ns.eat.co.kr 화면 읽기: eaT 공고 화면에서 위의 값을 읽고, 누를 때 입찰금액 칸에
              넣습니다.
            </li>
          </Items>
        </Section>

        <Section id='privacy-cws' title='크롬 웹 스토어 사용자 데이터 정책'>
          <p>
            확장이 받은 정보의 사용은 제한적 사용 요건을 포함한 크롬 웹 스토어 사용자 데이터 정책을
            따릅니다. 위에 적은 목적 밖으로 쓰거나 남에게 넘기지 않습니다.
          </p>
        </Section>

        <Section id='privacy-delete' title='지우기와 문의'>
          <p>
            남은 값을 지우려면 계약 때 안내받은 연락처로 사업장 이름을 알려 주세요. 그 사업장의 값을
            지웁니다. 방침을 바꾸면 이 화면의 시행일을 고칩니다.
          </p>
        </Section>
      </div>
    </PageFrame>
  );
}
