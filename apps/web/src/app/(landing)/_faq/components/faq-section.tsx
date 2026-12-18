/**
 * @module 책임: 랜딩 '자주 묻는 질문' — 시안 L1의 묶음 탭(왼쪽 묶음 이름, 오른쪽 접는 목록)으로 묶음 넷을 보인다. 화면 글은 묻지 않으므로
 * (copy:lint) 줄 머리는 질문 대신 답을 한 문장으로 말한다. 요금 질문은 요금 방식이 정해지기 전이라 두지 않는다(사장님 2026-12-18).
 */
import { FaqTabs, type FaqGroup } from './faq-tabs';

const GROUPS: readonly FaqGroup[] = [
  {
    id: 'value',
    name: 'AI 추천 값',
    items: [
      {
        q: '공고마다, 사업장마다 하나씩 추천해요',
        a: '기초금액의 몇 %로 넣을지 하나씩 알려드려요.'
      },
      {
        q: '추천 값은 마감 전까지 준비돼요',
        a: '공고가 올라오면 사업장마다 따로 계산해 둬요.'
      },
      {
        q: '처음 넣는 품목도 추천받을 수 있어요',
        a: '입찰 이력이 없는 사업장과 품목도 첫 공고부터 추천받을 수 있어요.'
      },
      {
        q: '추천 값은 바꿔 넣어도 돼요',
        a: '원하는 대로 바꿔 넣어도 돼요. 최종 금액과 제출은 사장님이 직접 정해요.'
      }
    ]
  },
  {
    id: 'extension',
    name: '확장 · eaT',
    items: [
      {
        q: '크롬 확장은 eatbid 도우미예요',
        a: '크롬에 설치하는 eatbid 도우미예요. eaT 화면 옆에 AI 추천 값을 보여주고, 버튼을 누르면 입찰금액 칸을 채워요.'
      },
      { q: 'PC 크롬에서 써요', a: '확장 프로그램은 PC 크롬에 설치해요.' },
      {
        q: 'eaT 화면이 바뀌면 확장을 업데이트해 드려요',
        a: '그동안에도 eatbid 웹에서 추천 값을 볼 수 있어요.'
      }
    ]
  },
  {
    id: 'account',
    name: '사업장 · 계정',
    items: [
      {
        q: '사업장은 몇 곳이든 등록할 수 있어요',
        a: '몇 곳이든 이용권 하나로 모두 등록할 수 있어요.'
      },
      { q: '사업장마다 값이 달라요', a: '사업장마다 지역과 입찰 이력이 달라서 추천 값도 달라요.' }
    ]
  },
  {
    id: 'signup',
    name: '가입',
    items: [
      {
        q: '신청하면 담당자가 확인하고 이용권을 열어 드려요',
        a: 'Google 계정으로 로그인하고 사업자등록번호를 입력하면 신청이 끝나요.'
      },
      { q: '낙찰을 약속하지 않아요', a: '낙찰 결과는 공고마다 참가 업체와 금액에 따라 달라져요.' }
    ]
  }
];

export function FaqSection() {
  return (
    <section className='pad' id='s-faq' data-rail='9' aria-labelledby='faq-title'>
      <div className='wrap'>
        <h2 className='t' id='faq-title'>
          자주 묻는 질문
        </h2>
        <FaqTabs groups={GROUPS} />
      </div>
    </section>
  );
}
