/** @module 책임: 도움말 주제 하나의 답을 그린다. 크롬이 화면에 보이는 단추 이름은 그대로 옮긴다. */
import type { ReactNode } from 'react';

import { EXTENSION_STORE_URL } from '@/shared/lib/external-urls';

import type { InquiryRoute } from '@/app/(workspace)/account/_utils/inquiry-route';
import type { HelpTopic } from '../utils/topics';

const EXTEND_GUIDE: Readonly<Record<InquiryRoute, string>> = {
  'call-us': '이용권은 전화로 문의해 주세요.',
  'leave-number': '로그인과 연락처 칸에 번호를 남겨 주시면 입금 방법을 전화로 알려 드릴게요.',
  'we-call': '입금 방법은 남겨 주신 번호로 알려 드릴게요.'
};

export function HelpAnswer({
  id,
  inquiry
}: {
  readonly id: HelpTopic['id'];
  /** 이용권을 어떻게 물을지다. 아직 모르면 null이고, 그때는 전화 이야기를 하지 않는다. */
  readonly inquiry: InquiryRoute | null;
}) {
  switch (id) {
    case 'add':
      return (
        <Steps>
          <li>
            투찰하는 PC에서 평소 쓰는 크롬 프로필로 <StoreLink />를 열어요.
          </li>
          <li>엣지에서는 먼저 화면 위 알림에서 다른 스토어의 확장을 허용해요.</li>
          <li>
            <b className='whitespace-nowrap'>Chrome에 추가</b>를 누르고 확인 창에서{' '}
            <b className='whitespace-nowrap'>확장 프로그램 추가</b>를 눌러요.
          </li>
          <li>
            주소창 옆에 파란 e 단추가 없으면 <b className='whitespace-nowrap'>확장 프로그램</b>{' '}
            아이콘(퍼즐 모양)을 누르고 eatbid 옆 압정을 눌러요. 압정이 없으면 점 세 개를 누른 다음{' '}
            <b className='whitespace-nowrap'>툴바에 고정</b>을 눌러요.
          </li>
        </Steps>
      );
    case 'open':
      return (
        <Steps>
          <li>
            eatbid 아이콘이 주소창 옆에 없으면 <b className='whitespace-nowrap'>확장 프로그램</b>{' '}
            아이콘(퍼즐 모양)에서 eatbid 옆 압정을 눌러요. 압정이 없으면 점 세 개를 누른 다음{' '}
            <b className='whitespace-nowrap'>툴바에 고정</b>을 눌러요.
          </li>
          <li>eaT에 로그인하고 투찰할 공고의 상세 화면을 열어요.</li>
          <li>주소창 옆 eatbid 단추를 누르면 패널이 열려요.</li>
        </Steps>
      );
    case 'extend':
      return <p>입금이 확인되면 연장돼요. {inquiry === null ? null : EXTEND_GUIDE[inquiry]}</p>;
    case 'unobserved':
      return (
        <p>
          eaT 개찰 명단에서 이 사업자번호를 아직 찾지 못했어요. 이 번호로 넣은 공고가 개찰되면
          성적이 나와요.
        </p>
      );
    case 'other-account':
      return (
        <p>
          계정 단추를 눌러 메일 주소를 확인해요. 다르면 로그아웃하고 등록한 계정으로 다시
          로그인해요.
        </p>
      );
  }
}

function Steps({ children }: { readonly children: ReactNode }) {
  return <ol className='grid list-decimal gap-3 pl-6'>{children}</ol>;
}

function StoreLink() {
  if (EXTENSION_STORE_URL === null) return <>크롬 웹 스토어의 eatbid</>;
  return (
    <a
      href={EXTENSION_STORE_URL}
      target='_blank'
      rel='noopener noreferrer'
      className='rounded-focus font-bold text-brand-strong underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-brand focus-visible:outline-solid'
    >
      크롬 웹 스토어의 eatbid
      <span className='sr-only'> (새 탭)</span>
    </a>
  );
}
