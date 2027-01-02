/** @module 책임: 시험 크롬 안에서 고객과 같은 쿠키로 공개 API를 읽고 계약 schema로 확인한다. 경로는 계약의 operation에서만 만든다(AGENTS 19). */
export async function openSiteReader(context, siteOrigin) {
  const page = await context.newPage();
  // API와 같은 origin의 가벼운 화면이다. 여기서 부르면 점검의 모든 요청이 시험 크롬의 막는 자리를 지난다.
  await page.goto(`${siteOrigin}/help`);

  async function read(operation, { path, query } = {}) {
    const answer = await page.evaluate(async (address) => {
      const response = await fetch(address, { cache: "no-store" });
      return { status: response.status, text: await response.text() };
    }, operation.buildPath({ path, query }));
    const success = operation.successResponses[answer.status];
    if (success === undefined) throw new Error(`${operation.operationId}이(가) ${answer.status}로 답했습니다`);
    const parsed = success.schema.safeParse(JSON.parse(answer.text));
    if (!parsed.success) throw new Error(`${operation.operationId}의 답이 이 저장소의 계약과 다릅니다. 운영 버전과 같은 main을 받은 뒤 다시 실행하세요`);
    return parsed.data;
  }

  return { read, close: () => page.close() };
}
