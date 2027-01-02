/**
 * @module 책임: 랜딩 '자주 묻는 질문' — 시안 L1의 묶음 탭(왼쪽 묶음 이름, 오른쪽 접는 목록)으로 묶음 넷과 물음·답을 둔다. 물음은 펼침 머리
 * (`<summary>`)에 사장님이 묻는 말 그대로 둔다(화면 글 검사는 이 자리의 물음을 질문형으로 보지 않는다). 시안의 요금 질문(결제·해지)은 요금
 * 방식이 정해지기 전이라 빼고, 그 묶음은 '가입'으로 둔다(사장님 2026-12-18).
 */
import { FaqTabs } from './faq-tabs';

export function FaqSection() {
  return (
    <section className='pad' id='s-faq' data-rail='9' aria-labelledby='faq-title'>
      <div className='wrap'>
        <h2 className='t' id='faq-title'>
          자주 묻는 질문
        </h2>
        <FaqTabs
          groups={[
            {
              id: 'value',
              name: 'AI 추천값',
              panel: (
                <>
                  <details open>
                    <summary>AI가 무엇을 추천하나요?</summary>
                    <p>공고마다, 사업장마다 기초금액의 몇 %로 넣을지 하나씩 알려드려요.</p>
                  </details>
                  <details>
                    <summary>추천값은 언제 나오나요?</summary>
                    <p>공고가 올라오면 마감 전까지 사업장마다 준비돼요.</p>
                  </details>
                  <details>
                    <summary>처음 넣는 품목도 추천받을 수 있나요?</summary>
                    <p>
                      네. 계약한 지역과 품목이면 입찰 이력이 없어도 첫 공고부터 추천받을 수 있어요.
                    </p>
                  </details>
                  <details>
                    <summary>추천값을 그대로 넣어야 하나요?</summary>
                    <p>
                      아니요. 원하는 대로 바꿔 넣어도 돼요. 최종 금액과 제출은 사장님이 직접 정해요.
                    </p>
                  </details>
                </>
              )
            },
            {
              id: 'extension',
              name: '확장 · eaT',
              panel: (
                <>
                  <details open>
                    <summary>크롬 확장은 무엇인가요?</summary>
                    <p>
                      크롬에 설치하는 eatbid 도우미예요. eaT 화면 옆에 AI 추천값을 보여주고, 버튼을
                      누르면 입찰금액 칸을 채워요.
                    </p>
                  </details>
                  <details>
                    <summary>어떤 브라우저에서 쓰나요?</summary>
                    <p>PC 크롬에서 쓸 수 있어요.</p>
                  </details>
                  <details>
                    <summary>eaT 화면이 바뀌면 어떻게 되나요?</summary>
                    <p>
                      새 화면에 맞게 확장을 업데이트해 드려요. 그동안에도 eatbid 웹에서 추천값을 볼
                      수 있어요.
                    </p>
                  </details>
                </>
              )
            },
            {
              id: 'account',
              name: '사업장 · 계정',
              panel: (
                <>
                  <details open>
                    <summary>사업장은 몇 곳까지 등록할 수 있나요?</summary>
                    <p>몇 곳이든 이용권 하나로 모두 등록할 수 있어요.</p>
                  </details>
                  <details>
                    <summary>사업장마다 값이 다른가요?</summary>
                    <p>네. 사업장마다 지역과 입찰 이력이 달라서 추천값도 달라요.</p>
                  </details>
                </>
              )
            },
            {
              id: 'signup',
              name: '가입',
              panel: (
                <>
                  <details open>
                    <summary>가입은 어떻게 하나요?</summary>
                    <p>
                      Google 계정으로 로그인하고 사업자등록번호를 입력하면 담당자가 확인한 뒤
                      이용권을 드려요.
                    </p>
                  </details>
                  <details>
                    <summary>낙찰을 약속하나요?</summary>
                    <p>아니요. 낙찰 결과는 공고마다 참가 업체와 금액에 따라 달라져요.</p>
                  </details>
                </>
              )
            }
          ]}
        />
      </div>
    </section>
  );
}
