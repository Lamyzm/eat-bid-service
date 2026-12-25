/**
 * @module 책임: eatbid 이용약관을 로그인 없이 읽히는 공개 화면으로 낸다(#486).
 *
 * 조 순서는 공정거래위원회 전자상거래(인터넷사이버몰) 표준약관(제10023호)의 뼈대를 기업 대상 이용권 서비스에 맞게 줄인 것이다.
 * 초안이며 법적 확정은 사장님 몫이다 — 판단이 필요한 조(요금·환불·책임 제한)는 #486 댓글에 질문으로 모았다. 자동 투찰을 하지
 * 않는다는 제품 경계(AGENTS 8, ADR 0077)를 바꾸면 제5조를 같이 고친다.
 */
import { currentTermsEffectiveDate } from '@eatbid/contracts/api/v1/me';
import { Temporal } from '@eatbid/domain';

import { LegalList, LegalOrderedList, LegalSection } from '@/shared/ui/legal-document';
import { PageFrame, PageHeader } from '@/shared/ui/page-frame';
import { businessInfo } from '@/shell/site/business-info';
import { constructMetadata } from '@/shell/site/metadata';

export const metadata = constructMetadata({
  title: '이용약관',
  description: 'eatbid 서비스 이용 조건과 회원·회사의 권리와 의무',
  path: '/terms'
});

/**
 * 제1조의 운영 주체다. 상호가 정해지기 전에는 "eatbid를 운영하는 사업자"로 부르고 자리 글을 손님에게 보이지 않는다(#709).
 * 자리 글을 운영 주체 설명으로 바꾼 것은 회원의 권리·의무를 바꾸지 않아 개정으로 보지 않고 `EFFECTIVE_DATE`를 그대로 둔다(#709).
 * 상호를 채우면 계약 주체가 개인인지 법인인지 정해지므로 개정 여부는 그때(#685) 따로 정한다. 조의 내용을 바꾸는 개정(#680)은
 * 시행일을 바꾸고 제3조대로 알린다.
 */
const OPERATOR_CLAUSE =
  businessInfo.companyName === null
    ? 'eatbid를 운영하는 사업자(이하 회사)가 제공하는'
    : `${businessInfo.companyName}(이하 회사)가 운영하는`;

const termsDate = Temporal.PlainDate.from(currentTermsEffectiveDate);
/** 가입할 때 동의 기록에 남는 시행일과 같은 값이다. 약관을 바꾸면 계약의 `currentTermsEffectiveDate`를 바꾼다. */
const EFFECTIVE_DATE = `${termsDate.year}년 ${termsDate.month}월 ${termsDate.day}일`;

export default function TermsPage() {
  return (
    <PageFrame width='narrow' labelledBy='terms-title' slot='terms'>
      <PageHeader id='terms-title' title='이용약관' aside={`시행 ${EFFECTIVE_DATE}`} />

      <div className='grid gap-8 text-body text-ink-2'>
        <LegalSection id='terms-1' title='제1조 목적'>
          <p>
            이 약관은 {OPERATOR_CLAUSE} eatbid 사이트와 크롬 확장 프로그램(이하 서비스)의 이용 조건,
            회사와 회원의 권리와 의무를 정합니다.
          </p>
        </LegalSection>

        <LegalSection id='terms-2' title='제2조 정의'>
          <LegalOrderedList>
            <li>
              회원: 이 약관에 동의하고 Google 계정으로 가입해 서비스를 쓰는 사업자와 그 담당자
            </li>
            <li>사업장: 회원이 서비스에 등록한 사업자등록번호 하나</li>
            <li>
              eatbid 값: 회사가 공개된 입찰 자료로 계산해 사업장별로 보여 주는 입찰금액(기초금액
              대비 %)
            </li>
            <li>이용권: 회원이 계약으로 얻는, 정해진 기간 동안 사업장별 eatbid 값을 받을 권리</li>
          </LegalOrderedList>
        </LegalSection>

        <LegalSection id='terms-3' title='제3조 약관의 게시와 변경'>
          <LegalOrderedList>
            <li>회사는 이 약관을 서비스의 모든 화면 아래 링크로 게시합니다.</li>
            <li>
              회사는 관련 법령을 어기지 않는 범위에서 약관을 바꿀 수 있습니다. 바꿀 때는 시행 7일
              전부터, 회원에게 불리한 변경은 30일 전부터 사이트에 알리고 회원 메일로도 알립니다.
            </li>
            <li>바뀐 약관에 동의하지 않는 회원은 시행일 전에 탈퇴할 수 있습니다.</li>
          </LegalOrderedList>
        </LegalSection>

        <LegalSection id='terms-4' title='제4조 회원 가입과 탈퇴'>
          <LegalOrderedList>
            <li>Google 계정으로 로그인하고 이 약관과 개인정보처리방침에 동의하면 가입합니다.</li>
            <li>
              남의 사업자등록번호를 허락 없이 등록하거나 가입 정보를 거짓으로 적으면 회사는 가입을
              거절하거나 이용을 멈출 수 있습니다.
            </li>
            <li>회원은 언제든 문의 메일로 탈퇴를 요청할 수 있고 회사는 지체 없이 처리합니다.</li>
          </LegalOrderedList>
        </LegalSection>

        <LegalSection id='terms-5' title='제5조 서비스 내용'>
          <LegalOrderedList>
            <li>
              회사는 eaT(학교급식 전자조달시스템)에 공개된 공고와 개찰 결과를 모아 사업장별 eatbid
              값, 지난 결과, 성적을 보여 줍니다.
            </li>
            <li>
              크롬 확장은 회원이 누를 때만 eaT 입찰금액 칸 하나에 eatbid 값을 넣습니다. 입찰서 제출,
              서명과 최종 입찰 결정은 회원이 eaT에서 합니다.
            </li>
            <li>
              eatbid 값은 입찰 판단을 돕는 자료입니다. 낙찰 여부는 복수예비가격 추첨과 다른 업체의
              입찰에 따라 정해지므로 회사는 특정 입찰의 낙찰과 그 손익을 약속하지 않습니다.
            </li>
          </LegalOrderedList>
        </LegalSection>

        <LegalSection id='terms-6' title='제6조 이용권과 요금'>
          <LegalOrderedList>
            <li>이용권의 기간, 사업장 수와 요금은 회사와 회원이 맺는 이용 계약에서 정합니다.</li>
            <li>회원이 요금을 내지 않으면 회사는 그 이용권의 eatbid 값 제공을 멈출 수 있습니다.</li>
            <li>
              환불은 이용 계약과 전자상거래 등에서의 소비자보호에 관한 법률 등 관련 법령에 따릅니다.
            </li>
          </LegalOrderedList>
        </LegalSection>

        <LegalSection id='terms-7' title='제7조 서비스의 변경과 중단'>
          <LegalOrderedList>
            <li>
              회사는 설비 점검과 교체, 고장, 통신 두절, eaT 자료 제공 중단 같은 사유가 있으면
              서비스를 잠시 멈출 수 있습니다.
            </li>
            <li>미리 알 수 있는 중단은 사이트에 먼저 알립니다.</li>
          </LegalOrderedList>
        </LegalSection>

        <LegalSection id='terms-8' title='제8조 회원의 의무'>
          <p>회원은 다음 행위를 하지 않습니다.</p>
          <LegalList>
            <li>계정이나 eatbid 값을 계약하지 않은 다른 사업자에게 넘기거나 함께 쓰는 행위</li>
            <li>서비스의 자료를 자동화 도구로 대량으로 내려받거나 다시 파는 행위</li>
            <li>서비스나 eaT의 정상 운영을 방해하는 행위</li>
            <li>관련 법령이나 eaT 이용 규칙을 어기는 입찰</li>
          </LegalList>
        </LegalSection>

        <LegalSection id='terms-9' title='제9조 회사의 의무'>
          <LegalOrderedList>
            <li>회사는 서비스를 계속해서 안정적으로 제공하려고 노력합니다.</li>
            <li>
              회사는 개인정보처리방침에 따라 회원의 개인정보를 보호하고 회원의 eatbid 값과 입찰
              기록을 다른 회원에게 보이지 않습니다.
            </li>
            <li>회원의 문의와 불만은 문의 메일로 받아 지체 없이 처리합니다.</li>
          </LegalOrderedList>
        </LegalSection>

        <LegalSection id='terms-10' title='제10조 권리의 귀속'>
          <p>
            서비스와 eatbid 값의 계산 방법에 관한 권리는 회사에 있습니다. 회원은 계약한 사업장의
            입찰 판단에만 eatbid 값을 씁니다.
          </p>
        </LegalSection>

        <LegalSection id='terms-11' title='제11조 책임의 제한'>
          <LegalOrderedList>
            <li>
              회사는 천재지변, eaT 장애처럼 회사가 막을 수 없는 사유로 서비스를 제공하지 못하면
              책임을 지지 않습니다.
            </li>
            <li>회원이 eatbid 값을 보고 내린 입찰 결정의 결과는 회원이 책임집니다.</li>
            <li>회사의 고의나 중대한 과실로 회원에게 손해가 생기면 회사가 배상합니다.</li>
          </LegalOrderedList>
        </LegalSection>

        <LegalSection id='terms-12' title='제12조 분쟁 해결과 관할'>
          <p>
            서비스 이용으로 생긴 분쟁은 서로 협의해 해결합니다. 소송이 필요하면 민사소송법이 정한
            관할 법원에 냅니다.
          </p>
        </LegalSection>

        <LegalSection id='terms-addendum' title='부칙'>
          <p>이 약관은 {EFFECTIVE_DATE}부터 시행합니다.</p>
        </LegalSection>
      </div>
    </PageFrame>
  );
}
