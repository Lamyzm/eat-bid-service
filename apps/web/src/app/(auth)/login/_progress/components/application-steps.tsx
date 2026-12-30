/** @module 책임: 이용 신청이 어디까지 왔는지(신청 · 확인 · 이용권)를 로고 네모 셋으로 그린다. 신청이 끝난 상태 하나만 그린다. */
import './application-steps.css';

const STEPS = [
  { name: '신청', x: 16 },
  { name: '확인', x: 75 },
  { name: '이용권', x: 134 }
] as const;

export function ApplicationSteps() {
  return (
    <svg
      role='img'
      aria-label='이용 신청을 마쳤고 담당자 확인과 이용권이 남았어요.'
      viewBox='0 0 200 200'
      className='login-figure'
    >
      {STEPS.map(({ name, x }, index) => (
        <g key={name}>
          <rect
            className={index === 0 ? 'login-step-done' : 'login-step'}
            x={x}
            y={62}
            width={50}
            height={50}
            rx={15.6}
          />
          <text
            className={index === 0 ? 'login-step-name login-step-name-done' : 'login-step-name'}
            x={x + 25}
            y={138}
          >
            {name}
          </text>
        </g>
      ))}
      <path className='login-step-check' d='M30 88l8 8 15-17' />
    </svg>
  );
}
