/**
 * @module 책임: 폼이 폼 틀(`@/shared/ui/form`의 useAppForm) 하나로만 지어지는지 판정한다 — 날 `<form>`·폼 원본 import, 손으로 그린 입력 칸,
 * 그리고 고름 재료(Checkbox·Select·ChoiceChips …)를 화면 상태로 쥐고 따로 보내는 손 폼(#868·#884). 이름은 import를 따라 풀어서
 * 별칭·네임스페이스 import·다른 모듈을 거친 재수출과 고름 값을 넘기는 감싼 부품도 같은 재료로 본다.
 */
import path from "node:path";
import ts from "typescript";

// ADR 0023은 command draft를 TanStack Form에 맡겼지만 막는 검사가 없어 폼이 모두 손 상태(useState·preventDefault)로 지어졌다(#868).
// 날 <form> 요소와 TanStack Form 원본 import를 폼 틀 하나에 묶으면, 화면은 useAppForm과 그 FormFrame·칸 부품을 거쳐야만 폼을 만든다.
export const FORM_OWNER = "apps/web/src/shared/ui/form.tsx";
// form-core(FormApi 직접)와 Base UI Form·Field(날 form·검증 상태를 따로 가짐)도 같은 틀을 우회하는 길이다.
const FORM_SPECIFIER = /^(?:@tanstack\/(?:react-form|form-core)(?:\/.*)?|@base-ui\/react\/(?:form|field)(?:\/.*)?)$/;
// 재료를 짓는 shared/ui는 묻지 않는다. 입력·고름 primitive와 폼 틀 자신이 여기 산다.
const PRIMITIVE_DIR = "apps/web/src/shared/ui/";
const SOURCE_ROOT = "apps/web/src/";
// 글 칸 재료. 폼이 아닌 검색 칸은 type='search'로 스스로 밝힌다 — 이름 붙인 예외 목록을 두지 않는다.
const INPUT_MODULES = ["apps/web/src/shared/ui/input.tsx", "apps/web/src/shared/ui/textarea.tsx"];
const NATIVE_INPUTS = new Set(["input", "textarea"]);
// 고름 재료. 이 모듈이 내보내는 이름은 모두(Trigger·Item 포함) 고름 칸의 조각이다.
const CHOICE_MODULES = ["checkbox", "switch", "select", "radio-group", "toggle-group", "toggle", "choice-chips"].map((name) => `${PRIMITIVE_DIR}${name}.tsx`);
// 고른 값을 바깥으로 넘기는 감싼 부품(예: OptionSelect)만 고름 재료로 번진다. 표의 줄 고르기처럼 고름 칸을 속에 품기만 한 부품까지 번지면
// 그 표를 쓰는 화면이 모두 손 폼으로 읽힌다.
const CHOICE_VALUE_PROPS = new Set(["onValueChange", "onCheckedChange", "onPressedChange"]);
// 글 칸이 아닌 type은 TextField로 안내하지 않는다. hidden·file은 글 칸 부품이 없고, checkbox·radio는 고름 재료가 따로 있다.
const NON_TEXT_TYPES = new Set(["hidden", "file"]);
const CHOICE_TYPES = new Set(["checkbox", "radio"]);
const FRAME_MEMBERS = new Set(["AppForm", "AppField", "FormFrame", "SubmitButton"]);

const MESSAGES = Object.freeze({
  rawForm: "폼은 @/shared/ui/form의 useAppForm으로 만들고 form.FormFrame·칸 부품으로 그립니다. 날 <form>과 @tanstack/react-form 직접 import는 그 파일만 씁니다(ADR 0023, #868).",
  textInput: (tags) => `입력 칸(${tags})은 폼 틀의 칸 부품(field.TextField·TextareaField)으로 그립니다. 폼이 아닌 검색 칸은 type='search'를 줍니다(#868).`,
  choiceInput: "체크박스·라디오는 날 input이 아니라 shared/ui의 Checkbox·RadioGroup으로 그리고, 값은 폼 틀(useAppForm)이 가집니다(#884).",
  handForm: (tags) => `고름 칸(${tags})을 화면 상태(useState)로 쥐고 따로 보내는(mutate) 손 폼입니다. 값은 useAppForm이 갖고 form.FormFrame·form.SubmitButton으로 보냅니다(#884).`,
});

const tagName = (tag) => (tag.member === null ? tag.root : `${tag.root}.${tag.member}`);
const stringAttribute = (element, name) => {
  const attribute = element.attributes.properties.find((item) => ts.isJsxAttribute(item) && item.name.getText() === name);
  return attribute?.initializer !== undefined && ts.isStringLiteral(attribute.initializer) ? attribute.initializer.text : null;
};

/** 내보낸 함수 부품의 첫 매개변수가 구조 분해로 고름 값 전달 속성을 받는지 본다. */
function passesChoiceValue(fn) {
  const first = fn?.parameters?.[0];
  return first !== undefined && ts.isObjectBindingPattern(first.name) && first.name.elements.some((element) => CHOICE_VALUE_PROPS.has((element.propertyName ?? element.name).getText()));
}

const isExported = (node) => ts.getCombinedModifierFlags(node) & ts.ModifierFlags.Export;

/** 한 파일의 폼 판정 재료를 AST에서 모은다. 모듈 사이 이름 풀기는 `formOwnerFindings`가 한다. */
export function collectFormFacts(sourceFile) {
  const facts = { imports: [], bindings: new Map(), reexports: [], valueComponents: [], tags: [], nativeInputs: [], rawForm: false, usesState: false, usesFrame: false, mutates: [] };
  // 지금 안에 있는 JSX 속성의 주인 태그. mutate가 고름 칸의 바꿈 처리 안에서 바로 불리면(누르면 곧 저장) 손 폼이 아니다.
  const owners = [];
  const visit = (node) => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteralLike(node.moduleSpecifier)) {
      const specifier = node.moduleSpecifier.text;
      facts.imports.push(specifier);
      if (FORM_SPECIFIER.test(specifier)) facts.rawForm = true;
      if (ts.isImportDeclaration(node)) {
        const bindings = node.importClause?.namedBindings;
        if (bindings && ts.isNamespaceImport(bindings)) facts.bindings.set(bindings.name.text, { specifier, imported: "*" });
        if (bindings && ts.isNamedImports(bindings)) for (const element of bindings.elements) facts.bindings.set(element.name.text, { specifier, imported: (element.propertyName ?? element.name).text });
      } else if (node.exportClause && ts.isNamedExports(node.exportClause)) {
        for (const element of node.exportClause.elements) facts.reexports.push({ specifier, imported: (element.propertyName ?? element.name).text, exported: element.name.text });
      } else if (!node.exportClause) facts.reexports.push({ specifier, imported: "*", exported: "*" });
      return;
    }
    // import한 이름을 모듈 지정자 없이 다시 내보내는 꼴(`export { Input }`)도 재수출이다.
    if (ts.isExportDeclaration(node) && !node.moduleSpecifier && node.exportClause && ts.isNamedExports(node.exportClause)) {
      for (const element of node.exportClause.elements) facts.reexports.push({ local: (element.propertyName ?? element.name).text, exported: element.name.text });
    }
    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword && node.arguments[0] && ts.isStringLiteralLike(node.arguments[0])) {
      facts.imports.push(node.arguments[0].text);
      if (FORM_SPECIFIER.test(node.arguments[0].text)) facts.rawForm = true;
    }
    if (ts.isFunctionDeclaration(node) && isExported(node) && node.name && passesChoiceValue(node)) facts.valueComponents.push(node.name.text);
    if (ts.isVariableStatement(node) && isExported(node)) {
      for (const declaration of node.declarationList.declarations) {
        const init = declaration.initializer;
        if (ts.isIdentifier(declaration.name) && init && (ts.isArrowFunction(init) || ts.isFunctionExpression(init)) && passesChoiceValue(init)) facts.valueComponents.push(declaration.name.text);
      }
    }
    if (ts.isCallExpression(node)) {
      const callee = node.expression.getText(sourceFile);
      if (/(?:^|\.)useState$/.test(callee)) facts.usesState = true;
      if (/(?:^|\.)(?:useAppForm|withForm)$/.test(callee)) facts.usesFrame = true;
      if (/\.mutate(?:Async)?$/.test(callee)) facts.mutates.push(owners.at(-1) ?? null);
      if (/(?:^|\.)createElement$/.test(callee) && node.arguments[0] && ts.isStringLiteralLike(node.arguments[0]) && node.arguments[0].text === "form") facts.rawForm = true;
    }
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const name = node.tagName;
      const tag = ts.isIdentifier(name) ? { root: name.text, member: null } : ts.isPropertyAccessExpression(name) && ts.isIdentifier(name.expression) ? { root: name.expression.text, member: name.name.text } : null;
      if (tag !== null) {
        facts.tags.push(tag);
        if (tag.member !== null && FRAME_MEMBERS.has(tag.member)) facts.usesFrame = true;
        if (tag.member === null && tag.root === "form") facts.rawForm = true;
        if (tag.member === null && NATIVE_INPUTS.has(tag.root)) facts.nativeInputs.push({ tag, type: stringAttribute(node, "type") });
        tag.type = stringAttribute(node, "type");
        owners.push(tag);
        node.attributes.properties.forEach(visit);
        owners.pop();
        return;
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return facts;
}

// 재료 씨앗은 파일이 없는 작은 트리(검사기 시험 표본)에서도 이름으로 풀린다.
const knownPaths = (files) => new Set([...files.map((file) => file.displayPath), ...INPUT_MODULES, ...CHOICE_MODULES]);

/** import 지정자를 저장소 기준 파일 경로로 푼다. 바깥 패키지면 null이다. */
function resolveSpecifier(fromPath, specifier, known) {
  const base = specifier.startsWith("@/") ? SOURCE_ROOT + specifier.slice(2) : specifier.startsWith(".") ? path.posix.join(path.posix.dirname(fromPath), specifier) : null;
  if (base === null) return null;
  return [base, `${base}.tsx`, `${base}.ts`, `${base}/index.tsx`, `${base}/index.ts`].find((candidate) => known.has(candidate)) ?? null;
}

/**
 * 재료 이름표를 모듈 사이로 번진다. 씨앗 모듈은 내보내는 이름 모두(`*`)가 재료다. 재수출은 이름을 그대로 옮기고, `spread`가 참이면
 * 재료를 그리면서 고른 값을 넘기는 감싼 부품도 재료가 된다. 바뀜이 없을 때까지 돈다.
 */
function materialMap(files, seeds, spread) {
  const known = knownPaths(files);
  const material = new Map(seeds.map((seed) => [seed, "*"]));
  const has = (modulePath, name) => material.get(modulePath) === "*" || material.get(modulePath)?.has(name) === true;
  const add = (modulePath, name) => {
    if (material.get(modulePath) === "*") return false;
    const names = material.get(modulePath) ?? new Set();
    if (names.has(name)) return false;
    material.set(modulePath, names.add(name));
    return true;
  };
  let changed = true;
  while (changed) {
    changed = false;
    for (const file of files) {
      if (material.get(file.displayPath) === "*") continue;
      const resolveBinding = (local) => {
        const binding = file.facts.bindings.get(local);
        return binding === undefined ? null : { modulePath: resolveSpecifier(file.displayPath, binding.specifier, known), imported: binding.imported };
      };
      for (const item of file.facts.reexports) {
        const source = item.specifier === undefined ? resolveBinding(item.local) : { modulePath: resolveSpecifier(file.displayPath, item.specifier, known), imported: item.imported };
        if (source?.modulePath == null) continue;
        if (source.imported === "*" && item.exported === "*") {
          const names = material.get(source.modulePath);
          if (names === "*") {
            material.set(file.displayPath, "*");
            changed = true;
          } else if (names !== undefined) for (const name of names) changed = add(file.displayPath, name) || changed;
        } else if (has(source.modulePath, source.imported)) changed = add(file.displayPath, item.exported) || changed;
      }
      if (spread && file.facts.valueComponents.length > 0 && rendersMaterial(file, material, known)) {
        for (const name of file.facts.valueComponents) changed = add(file.displayPath, name) || changed;
      }
    }
  }
  return material;
}

/** 이 파일의 JSX 가운데 재료로 풀리는 태그들. 네임스페이스(`UI.Input`)는 멤버 이름으로 본다. */
function materialTags(file, material, known) {
  return file.facts.tags.filter((tag) => {
    const binding = file.facts.bindings.get(tag.root);
    if (binding === undefined) return false;
    const modulePath = resolveSpecifier(file.displayPath, binding.specifier, known);
    if (modulePath === null || !material.has(modulePath)) return false;
    const name = binding.imported === "*" ? tag.member : binding.imported;
    return name !== null && (material.get(modulePath) === "*" || material.get(modulePath).has(name));
  });
}
const rendersMaterial = (file, material, known) => materialTags(file, material, known).length > 0;

/** 파일들(`{ displayPath, facts }`)에서 form-owner 위반을 `{ path, reason }`으로 돌려준다. 시험·fixture는 넘기지 않는다. */
export function formOwnerFindings(files) {
  const known = knownPaths(files);
  const inputs = materialMap(files, INPUT_MODULES, false);
  const choices = materialMap(files, CHOICE_MODULES, true);
  const findings = [];
  for (const file of files) {
    const { displayPath, facts } = file;
    if (displayPath === FORM_OWNER) continue;
    if (facts.rawForm) findings.push({ path: displayPath, reason: MESSAGES.rawForm });
    if (displayPath.startsWith(PRIMITIVE_DIR)) continue;
    const typed = [...materialTags(file, inputs, known), ...facts.nativeInputs.map((item) => ({ ...item.tag, type: item.type }))];
    const text = typed.filter((tag) => tag.type !== "search" && !NON_TEXT_TYPES.has(tag.type) && !CHOICE_TYPES.has(tag.type));
    if (text.length > 0) findings.push({ path: displayPath, reason: MESSAGES.textInput([...new Set(text.map(tagName))].join("·")) });
    if (typed.some((tag) => CHOICE_TYPES.has(tag.type))) findings.push({ path: displayPath, reason: MESSAGES.choiceInput });
    if (facts.usesFrame || !facts.usesState) continue;
    const choiceTags = materialTags(file, choices, known);
    const choiceKeys = new Set(choiceTags.map(tagName));
    const sends = facts.mutates.some((owner) => owner === null || !choiceKeys.has(tagName(owner)));
    if (choiceTags.length > 0 && sends) findings.push({ path: displayPath, reason: MESSAGES.handForm([...choiceKeys].join("·")) });
  }
  return findings;
}
