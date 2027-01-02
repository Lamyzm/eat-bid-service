/** @module 책임: 설명서 본문을 두 묶음(처음 하는 날, 매일 보는 화면)과 색 칸으로 나눠 놓는다(#1633). */
import type { ManualPart, ManualSection } from '../utils/manual-steps';
import { ManualStep } from './manual-step';

import './manual-parts.css';

function Section({ section }: { readonly section: ManualSection }) {
  const { steps } = section;
  return (
    <section
      data-slot='manual-section'
      data-tone={section.tone}
      data-single={steps.length === 1 ? '' : undefined}
    >
      <h3>{section.name}</h3>
      <div data-slot='manual-steps'>
        {steps.map((step, index) => (
          <ManualStep
            key={step.no}
            step={step}
            wide={steps.length > 1 && steps.length % 2 === 1 && index === steps.length - 1}
          />
        ))}
      </div>
    </section>
  );
}

export function ManualParts({ parts }: { readonly parts: readonly ManualPart[] }) {
  return parts.map((part) => (
    <div key={part.name} data-slot='manual-part'>
      <h2>
        {part.name}
        <small>{part.note}</small>
      </h2>
      <div data-slot='manual-sections'>
        {part.sections.map((section) => (
          <Section key={section.name} section={section} />
        ))}
      </div>
    </div>
  ));
}
