/**
 * @module 책임: 개인정보처리방침 하나의 본문을 머리글·사이트 절·확장 절·방침 변경 절 순서로 조립한다. 시행 중인 방침(`/privacy`)과
 * 시행일로 연 방침(`/privacy/<시행일>`)이 같은 본문을 쓴다. 날짜를 읽지 않아 방침 하나의 화면은 정적으로 남는다.
 */
import { buildPrivacyEditionRoute } from '@/routing/privacy';
import { LegalList, LegalSection } from '@/shared/ui/legal-document';

import { ExtensionPolicy } from '../_extension/components/extension-policy';
import { SitePolicy } from '../_site/components/site-policy';
import { earlierPolicies, type PolicyEdition } from '../_utils/policy-editions';
import { policyDateText, policyTermText } from '../_utils/present-policy';

import { PolicyChangeTable } from './policy-change-table';
import { PolicyLink } from './policy-link';

export function PolicyDocument({ edition }: { readonly edition: PolicyEdition }) {
  const earlier = earlierPolicies(edition);
  return (
    <div className='grid gap-8 text-body text-ink-2'>
      <p className='max-w-prose break-keep text-pretty'>
        eatbid(이하 회사)는 개인정보 보호법에 따라 회원의 개인정보를 보호하고 관련 고충을 신속하게
        처리하기 위해 이 방침을 둡니다. 이 방침은 eatbid 사이트(eatbid.net)와 eatbid 크롬 확장
        프로그램에 적용됩니다.
      </p>

      <SitePolicy edition={edition} />
      <ExtensionPolicy edition={edition} />

      <LegalSection id='privacy-change' title='13. 방침 변경'>
        <p>
          방침을 바꾸면 시행 7일 전부터 이 화면에 알립니다. 회원 권리에 중요한 변경은 30일 전부터
          알립니다. {edition.previousPolicies}
        </p>
        {earlier.length === 0 ? null : (
          <>
            <LegalList>
              {earlier.map((policy) => (
                <li key={policy.effectiveDate}>
                  <PolicyLink href={buildPrivacyEditionRoute(policy.effectiveDate)}>
                    이전 방침({policyTermText(policy)})
                  </PolicyLink>
                </li>
              ))}
            </LegalList>
            <div className='pt-3'>
              <LegalSection
                level={3}
                id='privacy-changed'
                title={`${policyDateText(edition.effectiveDate)} 변경 사항`}
              >
                <PolicyChangeTable edition={edition} />
              </LegalSection>
            </div>
          </>
        )}
      </LegalSection>
    </div>
  );
}
