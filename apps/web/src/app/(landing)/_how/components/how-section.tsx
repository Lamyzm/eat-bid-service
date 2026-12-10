/**
 * @module 책임: 랜딩 '사용 방법' — 투찰하는 순서(공고 고르기 → 값 확인 → 금액 칸에 넣기 → 직접 입찰)를 네 단계로 세우고 단계마다 그
 * 순간의 eaT 화면 한 장을 옆에 둔다. 마지막 단계는 입찰을 사장님이 직접 한다는 제품 경계(AGENTS 8)를 그대로 보인다.
 */
import { EatScene } from '@/app/(landing)/_components/eat-scene';
import type { EatView } from '@/app/(landing)/_components/eat-screen';
import type { PanelState } from '@/app/(landing)/_components/extension-panel';
import { LandingBand, LandingTitle } from '@/app/(landing)/_components/landing-band';
import { PanelExample } from '@/app/(landing)/_components/panel-example';
import { LANDING_SECTION } from '@/app/(landing)/_components/landing-header';
import { EXAMPLE_FIRM, OPEN_AUCTION } from '@/app/(landing)/_utils/landing-example';

type Step = {
  readonly title: readonly [string, string];
  readonly description: string;
  readonly view: EatView;
  readonly panel: PanelState;
  /** 그림이 보여 주는 장면 문장이다. 낭독기는 그림 대신 이 문장을 읽는다. */
  readonly label: string;
  /** 좁은 창에서 확장 창만 보일 때의 장면 문장이다. null이면 좁은 창에서는 그림을 두지 않는다(창만으로는 그 단계가 안 보인다). */
  readonly panelLabel: string | null;
};

const FILLED_PANEL_LABEL =
  'eatbid 창 예시. ‘금액 칸에 들어갔어요’와 ‘eatbid 값과 같게 넣음’이 나와요.';

const STEPS: readonly Step[] = [
  {
    title: ['eaT에서', '넣을 공고를 골라요'],
    description: '지금처럼 공고를 찾아요.',
    view: 'list',
    panel: 'waiting',
    label: 'eaT 공고 목록 화면 예시. 오른쪽 eatbid 창에 ‘eaT 공고 상세를 열어 주세요’라고 나와요.',
    panelLabel: 'eatbid 창 예시. ‘eaT 공고 상세를 열어 주세요’라고 나와요.'
  },
  {
    title: ['공고를 열면', '옆에 eatbid 값이 떠요'],
    description: 'eatbid 값이 기초금액 대비 %와 원으로 함께 나와요.',
    view: 'detail',
    panel: 'value',
    label: `eaT 공고 상세 화면 예시. 오른쪽 eatbid 창에 ${EXAMPLE_FIRM}의 eatbid 값 ${OPEN_AUCTION.valuePercent}, ${OPEN_AUCTION.valueWon}과 금액 칸에 넣기 버튼이 보여요.`,
    panelLabel: `eatbid 창 예시. ${EXAMPLE_FIRM}의 eatbid 값 ${OPEN_AUCTION.valuePercent}, ${OPEN_AUCTION.valueWon}과 금액 칸에 넣기 버튼이 보여요.`
  },
  {
    title: ['‘금액 칸에 넣기’를 누르면', 'eaT 금액 칸에 들어가요'],
    description: '들어간 금액이 eatbid 값과 같은지 확인해 드려요.',
    view: 'filled',
    panel: 'filled',
    label: `eaT 입찰금액 칸에 ${OPEN_AUCTION.valueWon}이 들어간 화면 예시. eatbid 창에 ‘금액 칸에 들어갔어요’와 ‘eatbid 값과 같게 넣음’이 나와요.`,
    panelLabel: FILLED_PANEL_LABEL
  },
  {
    title: ['입찰은 지금처럼', '사장님이 직접 해요'],
    description: '추첨 번호를 고르고 동의 항목에 표시한 뒤, 입찰 버튼을 직접 누르세요.',
    view: 'bid',
    panel: 'filled',
    label: 'eaT 공고 상세 화면 예시. 입찰금액 칸이 채워져 있고, 입찰 버튼은 사장님이 직접 눌러요.',
    panelLabel: null
  }
];

export function HowSection() {
  return (
    <LandingBand id={LANDING_SECTION.how} labelledBy='how-title'>
      <LandingTitle id='how-title'>
        eaT 옆에서
        <br />
        이렇게 써요
      </LandingTitle>
      <ol className='grid gap-16 md:gap-24'>
        {STEPS.map((step, index) => (
          <li
            key={step.view}
            className='grid items-center gap-8 nav:grid-cols-[minmax(0,1fr)_auto] nav:gap-14'
          >
            <div>
              <p aria-hidden className='text-label font-bold text-brand-strong tabular-nums'>
                {index + 1} / {STEPS.length}
              </p>
              <h3 className='mt-3 text-title font-bold tracking-tight lg:text-value'>
                {step.title[0]}
                <br />
                {step.title[1]}
              </h3>
              <p className='mt-4 text-body text-ink-2 text-pretty'>{step.description}</p>
            </div>
            <EatScene
              label={step.label}
              view={step.view}
              panel={step.panel}
              frame='step'
              animateDrop={index === 2}
              className='hidden md:block'
            />
            {step.panelLabel === null ? null : (
              <PanelExample label={step.panelLabel} state={step.panel} />
            )}
          </li>
        ))}
      </ol>
    </LandingBand>
  );
}
