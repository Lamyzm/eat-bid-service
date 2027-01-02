/** @module 책임: 지금 통화 대본을 A4 앞뒤 두 쪽으로 그린다. 업체마다 다른 말은 빈칸으로 두고, 종이에 적어 올 통화 결과의 이름도 함께 싣는다(#1693). */
import type { CSSProperties } from 'react';

import type { OperatorCallScript, OperatorCallScriptRevision } from '@/api/operator-calls';
import { CALL_RESULT_TEXT } from '@/app/(admin)/admin/firms/_call-firm/utils/contact-text';
import {
  DIFFICULTIES,
  DIFFICULTY_TEXT
} from '@/app/(admin)/admin/firms/_call-firm/utils/difficulty-text';
import { scriptBlanks } from '@/app/(admin)/admin/firms/_script/utils/fill-script';
import { dateText, kstDayOf } from '@/shared/lib/kst-text';

import { replySize, stepSize } from '../utils/paper-fit';
import { Paper, Papers } from './paper';

/** 한 쪽에 들어가게 고른 글자 크기를 종이에 넘긴다. 간격도 이 크기를 따라 준다. */
const sized = (size: number) => ({ '--size': size }) as CSSProperties;

const AFTER_CALL = [
  { label: '통화 결과', choices: Object.values(CALL_RESULT_TEXT) },
  { label: '어려워하는 점', choices: DIFFICULTIES.map((each) => DIFFICULTY_TEXT[each]) },
  { label: '다시 연락할 날', choices: [] }
] as const;

export function ScriptSheets({ revision }: { readonly revision: OperatorCallScriptRevision }) {
  const { steps, replies } = revision.script;
  const day = kstDayOf(revision.changedAt);
  const edition = `${day.slice(0, 4)}년 ${dateText(day)}`;
  return (
    <Papers>
      <Paper>
        <PaperHead title='통화 순서' note={`${edition} · 앞면`} />
        <Steps steps={steps} />
        <AfterCall />
      </Paper>
      {replies.length === 0 ? null : (
        <Paper>
          <PaperHead title='상대가 이렇게 말하면' note={`${edition} · 뒷면`} />
          <Replies replies={replies} />
        </Paper>
      )}
    </Papers>
  );
}

/** 어느 날 저장한 대본인지 적는다. 예전에 인쇄한 종이와 섞이지 않는다. */
function PaperHead({ title, note }: { readonly title: string; readonly note: string }) {
  return (
    <header>
      <h2>{title}</h2>
      <p>{note}</p>
    </header>
  );
}

function Steps({ steps }: Pick<OperatorCallScript, 'steps'>) {
  return (
    <ol data-part='steps' style={sized(stepSize(steps))}>
      {steps.map((step, index) => (
        <li key={index}>
          <h3>
            {index + 1}. {step.title}
          </h3>
          <p data-part='say'>
            <Spoken text={step.text} />
          </p>
          <p data-part='rewrite'>
            <span>바꿔 말하고 싶은 문장</span>
          </p>
        </li>
      ))}
    </ol>
  );
}

function AfterCall() {
  return (
    <section data-part='after-call'>
      <h3>통화가 끝나면 적을 것</h3>
      <dl>
        {AFTER_CALL.map(({ label, choices }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{choices.join(', ')}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Replies({ replies }: Pick<OperatorCallScript, 'replies'>) {
  return (
    <dl data-part='replies' style={sized(replySize(replies))}>
      {replies.map((reply, index) => (
        <div key={index}>
          <dt>{reply.heard}</dt>
          <dd>
            <Spoken text={reply.text} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Spoken({ text }: { readonly text: string }) {
  return scriptBlanks(text).map((part, index) =>
    part.kind === 'blank' ? (
      <span key={index} data-part='blank'>
        {part.text}
      </span>
    ) : (
      part.text
    )
  );
}
