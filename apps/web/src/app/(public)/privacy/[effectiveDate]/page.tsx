/**
 * @module 책임: 시행일로 고른 개인정보처리방침 하나를 연다. 시행 전에는 새 방침을 미리 읽는 자리이고, 시행 뒤에는 이전 방침을 읽는 자리다(#1469).
 *
 * 날짜를 읽지 않는 정적 화면이라 지금 시행 중인지 말하지 않고 적용 기간과 현재 방침 링크를 보인다. 검색에는 `/privacy`만 나온다.
 *
 * `params`는 Suspense 밖에서 기다린다. 목록에 있는 날짜는 빌드 때 이미 그려 두어 기다릴 것이 없고, 목록에 없는 날짜는 응답이 나가기 전에
 * 판정해야 200이 아니라 404로 답한다.
 */
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { PageFrame } from '@/shared/ui/page-frame';
import { constructMetadata } from '@/shell/site/metadata';

import { PolicyDocument } from '../_components/policy-document';
import { POLICY_HEADING_ID, PolicyHeading } from '../_components/policy-heading';
import { PolicyLink } from '../_components/policy-link';
import { POLICY_EDITIONS, policyEdition } from '../_utils/policy-editions';
import { policyTermText, policyTitle } from '../_utils/present-policy';

type Props = PageProps<'/privacy/[effectiveDate]'>;

export function generateStaticParams() {
  return POLICY_EDITIONS.map(({ effectiveDate }) => ({ effectiveDate }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const edition = policyEdition((await params).effectiveDate);
  return constructMetadata({
    title: edition === undefined ? '개인정보처리방침' : policyTitle(edition)
  });
}

export default async function PolicyEditionPage({ params }: Props) {
  const edition = policyEdition((await params).effectiveDate);
  if (edition === undefined) notFound();
  return (
    <PageFrame width='narrow' labelledBy={POLICY_HEADING_ID} slot='privacy-edition'>
      <PolicyHeading title={policyTitle(edition)} dates={policyTermText(edition)} />
      <p className='text-body'>
        <PolicyLink href='/privacy'>현재 방침 보기</PolicyLink>
      </p>
      <PolicyDocument edition={edition} />
    </PageFrame>
  );
}
