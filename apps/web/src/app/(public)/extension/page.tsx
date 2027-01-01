/**
 * @module 책임: 로그인 없이 열리는 `확장 설치` 화면을 조립한다 — 맨 위의 `크롬에 추가`와 확장이 지키는 일, 단계 이름 목록, 사진 여섯
 * 단계(#1595, PDR-0038 결정 6).
 *
 * 설치를 돕는 사람이 전화로 "확장 설치를 눌러 보세요" 한마디로 안내할 수 있어야 해서 세션도 API도 읽지 않는 정적 화면이다.
 */
import { ExtensionActions } from '@/entities/extension-support/components/extension-actions';
import { InstallGuide, installStepId } from '@/entities/extension-support/components/install-guide';
import { EXTENSION_PROMISES, INSTALL_STEPS } from '@/entities/extension-support/utils/install-steps';
import { EXTENSION_STORE_URL } from '@/shared/lib/external-urls';
import { PageFrame, PageHeader } from '@/shared/ui/page-frame';
import { constructMetadata } from '@/shell/site/metadata';

import { StepList } from './_components/step-list';

export const metadata = constructMetadata({
  title: '확장 설치',
  description: 'eatbid 크롬 확장을 사진을 보면서 설치해요',
  path: '/extension'
});

const STEP_NAMES = INSTALL_STEPS.map((step, index) => ({
  id: installStepId(index),
  title: step.title
}));

export default function ExtensionPage() {
  return (
    <PageFrame width='flow' labelledBy='extension-title' slot='extension'>
      <div className='grid gap-3'>
        <PageHeader id='extension-title' title='확장 설치' />
        <p className='text-body text-ink-2'>PC의 크롬과 엣지에서 쓸 수 있어요</p>
        {/* 브라우저를 알기 전의 뼈대와 단추·안내가 같은 높이를 차지해 아래 단계가 밀리지 않는다. */}
        <div className='flex min-h-12 items-center'>
          <ExtensionActions storeUrl={EXTENSION_STORE_URL} primary chromeLinkOnPhone />
        </div>
        <ul aria-label='확장이 지키는 일' className='flex flex-wrap gap-x-5 gap-y-1'>
          {EXTENSION_PROMISES.map((promise) => (
            <li key={promise} className='text-label font-semibold text-ink-2'>
              {promise}
            </li>
          ))}
        </ul>
      </div>
      <div className='grid items-start gap-6 lg:grid-cols-[18rem_minmax(0,1fr)]'>
        <StepList steps={STEP_NAMES} />
        <InstallGuide steps={INSTALL_STEPS} />
      </div>
    </PageFrame>
  );
}
