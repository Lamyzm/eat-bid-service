/** @module 책임: 공고가 지나는 단계를 가로로 잇고 지금 단계를 크게 보인다. 접힌 칸과 펼친 칸이 같은 줄을 쓴다. */
import type { ProgressStep } from '../utils/progress';
import './progress-steps.css';

export function ProgressSteps({
  steps,
  failed
}: {
  readonly steps: readonly ProgressStep[];
  readonly failed: boolean;
}) {
  return (
    <ol data-slot='progress-steps' data-failed={failed || undefined}>
      {steps.map(({ name, note, state }) => (
        <li key={name} data-state={state} aria-current={state === 'now' ? 'step' : undefined}>
          <i aria-hidden />
          <b>{name}</b>
          {note === null ? null : <span>{note}</span>}
        </li>
      ))}
    </ol>
  );
}
