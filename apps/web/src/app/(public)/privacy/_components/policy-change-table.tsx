/**
 * @module 책임: 방침 하나가 바로 앞 방침과 달라진 문장을 변경 전·후 표로 그린다. 시행 전 안내와 시행 뒤 변경 기록이 같은 표를 쓴다.
 *
 * 절 이름은 칸이 아니라 두 칸을 덮는 머리 행이다. 세 칸으로 나누면 휴대폰 폭에서 문장 칸이 85px까지 줄어 표 하나가 화면보다 길어진다.
 */
import type { PolicyEdition } from '../_utils/policy-editions';
import { policyChanges } from '../_utils/present-policy';

export function PolicyChangeTable({ edition }: { readonly edition: PolicyEdition }) {
  return (
    <div className='rounded-control border border-line'>
      <table className='w-full table-fixed border-collapse text-left text-label break-words break-keep'>
        <caption className='sr-only'>변경 전과 변경 후</caption>
        <thead className='text-ink-3'>
          <tr>
            <th scope='col' className='px-3 py-2 font-semibold'>
              변경 전
            </th>
            <th scope='col' className='px-3 py-2 font-semibold'>
              변경 후
            </th>
          </tr>
        </thead>
        {policyChanges(edition).map(({ section, before, after }) => (
          <tbody key={section} className='border-t border-line'>
            <tr>
              <th scope='rowgroup' colSpan={2} className='px-3 pt-2 font-semibold text-ink-1'>
                {section}
              </th>
            </tr>
            <tr>
              <td className='px-3 pt-1 pb-2 align-top'>
                <Sentences sentences={before} />
              </td>
              <td className='px-3 pt-1 pb-2 align-top'>
                <Sentences sentences={after} />
              </td>
            </tr>
          </tbody>
        ))}
      </table>
    </div>
  );
}

/** 문장이 하나면 목록으로 묶지 않는다. 낭독기가 칸마다 "목록, 항목 1개"를 덧붙여 읽는다. */
function Sentences({ sentences }: { readonly sentences: readonly string[] }) {
  if (sentences.length === 1) return sentences[0];
  return (
    <ul className='grid gap-1.5'>
      {sentences.map((sentence) => (
        <li key={sentence}>{sentence}</li>
      ))}
    </ul>
  );
}
