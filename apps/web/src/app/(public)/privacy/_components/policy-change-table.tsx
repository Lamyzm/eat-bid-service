/**
 * @module 책임: 방침 하나가 바로 앞 방침과 달라진 문장을 변경 전·후 표로 그린다. 시행 전 안내와 시행 뒤 변경 기록이 같은 표를 쓴다.
 *
 * 변경 전과 변경 후는 두 칸으로 나란히 두지 않고 줄 머리로 세워 위아래로 둔다. 나란히 두면 추가된 절의 `변경 전` 칸이 비고, 휴대폰
 * 폭에서는 긴 문장이 반쪽 칸에 몰려 표가 훨씬 길어진다.
 */
import type { PolicyEdition } from '../_utils/policy-editions';
import { policyChanges } from '../_utils/present-policy';

export function PolicyChangeTable({ edition }: { readonly edition: PolicyEdition }) {
  return (
    <div className='rounded-control border border-line'>
      <table className='w-full border-collapse text-left text-label break-words break-keep'>
        <caption className='sr-only'>절별 변경 내용</caption>
        {policyChanges(edition).map(({ section, rows }) => (
          <tbody key={section} className='border-t border-line first-of-type:border-t-0'>
            <tr>
              <th scope='rowgroup' colSpan={2} className='px-3 pt-2 font-semibold text-ink-1'>
                {section}
              </th>
            </tr>
            {rows.map(({ label, sentences }) => (
              <tr key={label} className='last:*:pb-2'>
                <th
                  scope='row'
                  className='py-1 pl-3 align-top font-semibold whitespace-nowrap text-ink-3'
                >
                  {label}
                </th>
                <td className='w-full px-3 py-1 align-top'>
                  <Sentences sentences={sentences} />
                </td>
              </tr>
            ))}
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
