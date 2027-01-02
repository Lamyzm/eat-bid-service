/**
 * @module 책임: 로그인 없이 열리는 사용 설명서 `/guide`를 조립한다(#1633, PDR-0052). 1~7번은 새 도움말 글로 옮겼고, 8~13번을 찾아온 사람만 이 화면을 본다(#1713).
 *
 * 처음 쓰는 사람에게 카카오톡으로 주소 하나를 보내고 전화로 "5번 보세요"라고 안내하는 화면이라 세션도 API도 읽지 않는 정적 화면이다. 로그인 앞이라
 * 분석 숫자와 값을 만드는 방법은 싣지 않는다.
 */
import { GuideScreen } from '@/entities/extension-support/components/guide-screen';
import { constructMetadata } from '@/shell/site/metadata';

import { ManualFrame } from './_manual/components/manual-frame';
import { ManualParts } from './_manual/components/manual-parts';
import { ManualTail } from './_manual/components/manual-tail';
import { ManualWords } from './_manual/components/manual-words';
import { PhotoViewer, type ViewerPhoto } from './_manual/components/photo-viewer';
import { SceneTurns } from './_manual/components/scene-turns';
import { MANUAL_PHOTOS } from './_manual/utils/manual-photos';
import { MANUAL_INDEX, MANUAL_PARTS } from './_manual/utils/manual-steps';
import { MovedGuide } from './_moved/components/moved-guide';

export const metadata = constructMetadata({
  title: '사용 설명서',
  description: '사진을 보면서 차례로 따라 해요',
  path: '/guide',
  image: { url: '/share/guide.png', alt: 'eatbid 사용 설명서' }
});

const TITLE_ID = 'guide-title';

const PHOTOS: readonly ViewerPhoto[] = MANUAL_PARTS.flatMap(({ sections }) =>
  sections.flatMap(({ steps }) =>
    steps.flatMap((step) =>
      'photo' in step
        ? [
            {
              no: step.no,
              title: <ManualWords text={step.title} />,
              alt: step.alt,
              photo: MANUAL_PHOTOS[step.photo]
            }
          ]
        : []
    )
  )
);

export default function GuidePage() {
  return (
    <MovedGuide>
      <GuideScreen labelledBy={TITLE_ID} slot='guide'>
        <SceneTurns>
          <PhotoViewer photos={PHOTOS}>
            <ManualFrame titleId={TITLE_ID} parts={MANUAL_INDEX}>
              <ManualParts parts={MANUAL_PARTS} />
              <ManualTail />
            </ManualFrame>
          </PhotoViewer>
        </SceneTurns>
      </GuideScreen>
    </MovedGuide>
  );
}
