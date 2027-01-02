import { expect, test } from "bun:test";

import { maskedBusinessNumber } from "./masked-business-number";

test("사업자번호는 가운데 세 자리를 가리고, 열 자리로 읽히지 않는 값은 적지 않는다", () => {
  expect(maskedBusinessNumber("9000012316")).toBe("900-00-***16");
  expect(maskedBusinessNumber("900-00-12316")).toBe("900-00-***16");
  for (const unreadable of ["", "90000123", "900001231６", "90000123167"]) expect(maskedBusinessNumber(unreadable)).toBeNull();
});
