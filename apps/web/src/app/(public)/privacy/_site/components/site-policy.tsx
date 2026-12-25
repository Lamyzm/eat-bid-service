/**
 * @module 책임: eatbid 사이트 전체의 개인정보처리방침 본문(개인정보 보호법 제30조 기재 사항)을 절 순서대로 소유한다.
 *
 * 절 순서와 기재 항목은 개인정보보호위원회 「개인정보 처리방침 작성지침」(2025) 일반 편을 따른다. 항목은 `packages/db`의 `app`
 * 스키마(`auth_user`·`auth_session`·`registered_business` …)가 실제로 남기는 열과 맞아야 하며, 열을 더하거나 위탁처를 바꾸는
 * 변경은 이 화면을 같이 고친다. 법적 확정은 사장님 몫이라 판단이 필요한 자리는 #486 댓글에 질문으로 모았다.
 *
 * 시행일마다 다른 문장은 `_utils/policy-editions`에서 받는다. 여기 있는 문장은 모든 방침이 같다 — 고치면 이미 시행한 방침의 글도 바뀌므로,
 * 바꿀 문장은 먼저 그 목록으로 옮기고 새 방침에서 바꾼다. 10절의 연락처는 `businessInfo`의 지금 값을 모든 방침이 함께 보인다.
 * 방침마다 다르게 보여야 하면 그 목록으로 옮긴다.
 */
import type { PolicyEdition } from '@/app/(public)/privacy/_utils/policy-editions';
import { LegalList, LegalSection, LegalTable } from '@/shared/ui/legal-document';
import { businessInfo } from '@/shell/site/business-info';
import { MailLink } from '@/shell/site/mail-link';
import type { ReactNode } from 'react';

/** 채운 칸만 표에 남긴다. 손님에게 자리 글을 보이지 않는다(#709). */
function filledRows(
  rows: readonly (readonly [string, ReactNode | null])[]
): (readonly [string, ReactNode])[] {
  return rows.flatMap(([label, value]) => (value === null ? [] : [[label, value] as const]));
}

const OFFICER_ROWS = filledRows([
  ['책임자', businessInfo.privacyOfficer],
  [
    '메일',
    businessInfo.contactEmail === null ? null : (
      <MailLink key='mail' email={businessInfo.contactEmail} />
    )
  ],
  ['전화', businessInfo.contactPhone]
]);

export function SitePolicy({ edition }: { readonly edition: PolicyEdition }) {
  return (
    <>
      <LegalSection id='privacy-purpose' title='1. 개인정보를 처리하는 목적'>
        <LegalList>
          <li>{edition.signupPurposes.join(', ')}</li>
          <li>등록한 사업장별 eatbid 값과 입찰 결과를 보여 주는 서비스 제공</li>
          <li>이용권 계약과 요금 정산, 문의와 불만 처리</li>
          <li>서비스 장애 확인과 보안 사고 대응</li>
        </LegalList>
      </LegalSection>

      <LegalSection id='privacy-items' title='2. 처리하는 개인정보 항목과 수집 방법'>
        <LegalTable
          caption='처리하는 개인정보 항목'
          head={['구분', '항목', '수집 방법']}
          rows={[
            [
              '회원 가입·로그인',
              '이름, 이메일, 프로필 사진 주소, Google 계정 식별자',
              'Google 로그인 때 회원이 동의한 범위에서 Google로부터 받음'
            ],
            ...edition.signupItems,
            ['사업장 등록', '사업자등록번호, 상호, 사업장 주소', '회원이 사이트에 직접 입력'],
            [
              '도입 문의',
              '상호, 전화번호, 주로 넣는 지역(필수), 사업장 수, 남긴 말(선택)',
              '문의 양식'
            ],
            [
              '서비스 이용 중 자동 생성',
              '접속 IP 주소, 브라우저 정보, 로그인 시각, 사이트에 보인 eatbid 값의 기록',
              '서비스 이용 과정에서 자동 생성'
            ]
          ]}
        />
        <p>크롬 확장이 읽고 보내는 값은 아래 &lsquo;크롬 확장&rsquo; 절에 따로 적습니다.</p>
      </LegalSection>

      <LegalSection id='privacy-retention' title='3. 보유와 이용 기간'>
        <p>
          회원 탈퇴나 이용권 계약 종료 뒤에는 개인정보를 지체 없이 파기합니다. 다만 아래 법령이 정한
          기록은 그 기간 동안 따로 보관합니다.
        </p>
        <LegalTable
          caption='법령에 따라 보관하는 기록'
          head={['기록', '기간', '근거']}
          rows={[
            ['계약 또는 청약철회 기록', '5년', '전자상거래 등에서의 소비자보호에 관한 법률'],
            ['대금 결제와 재화 공급 기록', '5년', '전자상거래 등에서의 소비자보호에 관한 법률'],
            [
              '소비자 불만 또는 분쟁 처리 기록',
              '3년',
              '전자상거래 등에서의 소비자보호에 관한 법률'
            ],
            ['사이트 접속 기록', '3개월', '통신비밀보호법']
          ]}
        />
        <p>도입 문의로 받은 정보는 문의를 처리한 날부터 1년이 지나면 파기합니다.</p>
      </LegalSection>

      <LegalSection id='privacy-third-party' title='4. 제3자 제공'>
        <p>
          회원의 개인정보를 제3자에게 제공하지 않습니다. 법령에 특별한 규정이 있거나 수사기관이
          법령에 정한 절차로 요구하는 때는 예외입니다.
        </p>
      </LegalSection>

      <LegalSection id='privacy-outsourcing' title='5. 처리 위탁과 국외 이전'>
        <p>서비스 제공을 위해 아래와 같이 개인정보 처리 업무를 맡깁니다.</p>
        <LegalTable
          caption='처리 위탁'
          head={['받는 곳', '맡기는 업무']}
          rows={[['Cloudflare, Inc.', '사이트 접속 중계와 보안(도메인·연결 보호), 원본 자료 보관']]}
        />
        <p>위 위탁에 따라 아래 정보가 국외로 이전됩니다.</p>
        <LegalTable
          caption='국외 이전'
          head={['받는 곳', '이전 국가', '이전 항목', '이전 일시와 방법', '보유 기간']}
          rows={[
            [
              'Cloudflare, Inc. (privacyquestions@cloudflare.com)',
              '미국 등 Cloudflare 데이터센터 소재국',
              '접속 IP 주소, 브라우저 정보, 요청 주소',
              '사이트에 접속할 때마다 네트워크로 전송',
              '위탁 계약이 끝날 때까지'
            ]
          ]}
        />
        <p>
          국외 이전을 원하지 않으면 회원 탈퇴로 거부할 수 있습니다. 다만 이 경우 사이트에 접속할 수
          없습니다.
        </p>
      </LegalSection>

      <LegalSection id='privacy-destroy' title='6. 파기 절차와 방법'>
        <p>
          보유 기간이 끝나거나 처리 목적을 이루면 지체 없이 파기합니다. 전자 파일은 되살릴 수 없는
          방법으로 지우고, 종이 문서는 분쇄하거나 소각합니다.
        </p>
      </LegalSection>

      <LegalSection id='privacy-rights' title='7. 정보주체의 권리와 행사 방법'>
        <p>
          회원은 언제든 자기 개인정보의 열람, 정정, 삭제, 처리 정지를 요구하고 동의를 철회할 수
          있습니다. 10절의 개인정보 보호책임자에게 메일로 요구하면 지체 없이 조치합니다. 대리인이
          요구할 수도 있습니다.
        </p>
      </LegalSection>

      <LegalSection id='privacy-safety' title='8. 안전성 확보 조치'>
        <LegalList>
          <li>개인정보에 접근하는 담당자를 최소한으로 두고 권한을 나눕니다.</li>
          <li>사이트와 서버 사이의 통신을 암호화합니다.</li>
          <li>데이터베이스를 주기적으로 백업합니다.</li>
        </LegalList>
      </LegalSection>

      <LegalSection id='privacy-cookie' title='9. 쿠키 사용'>
        <p>
          로그인 상태를 유지하려고 로그인 쿠키를 씁니다. 광고나 방문 분석 쿠키는 쓰지 않습니다.
          브라우저 설정에서 쿠키를 막을 수 있지만 그러면 로그인할 수 없습니다.
        </p>
      </LegalSection>

      <LegalSection id='privacy-officer' title='10. 개인정보 보호책임자'>
        {/* 채운 칸이 없으면 표를 그리지 않는다. 7절이 이 절을 가리키므로 절 자체는 둔다(#709). */}
        {OFFICER_ROWS.length === 0 ? null : (
          <LegalTable caption='개인정보 보호책임자' head={['구분', '내용']} rows={OFFICER_ROWS} />
        )}
      </LegalSection>

      <LegalSection id='privacy-remedy' title='11. 권익 침해 구제'>
        <p>개인정보 침해로 상담이나 구제가 필요하면 아래 기관에 문의할 수 있습니다.</p>
        <LegalList>
          <li>개인정보분쟁조정위원회: 국번 없이 1833-6972 (www.kopico.go.kr)</li>
          <li>개인정보침해신고센터: 국번 없이 118 (privacy.kisa.or.kr)</li>
          <li>대검찰청: 국번 없이 1301 (www.spo.go.kr)</li>
          <li>경찰청: 국번 없이 182 (ecrm.police.go.kr)</li>
        </LegalList>
      </LegalSection>
    </>
  );
}
