export {
  BLOCK_KINDS,
  parseSpecString,
  validateSpec,
  parseAndValidateSpec,
  SpecValidationError,
} from "./schema.ts";
export type {
  ArtifactSpec,
  Block,
  BlockKind,
  Tone,
  ThemeMode,
  ValidationIssue,
  KpisBlock,
  DiagramBlock,
  GridBlock,
  LayersBlock,
  CompareBlock,
  TableBlock,
  MetricsBlock,
  CalloutBlock,
  CopyboxBlock,
  DecisionBlock,
  StepsBlock,
  WireframeBlock,
  WireframeZone,
  AnnotateBlock,
  AnnotateMark,
  AnnotateTone,
  AnnotateUnit,
} from "./schema.ts";
export { renderArtifactHtml, renderArtifactSvg, renderArtifactFragment } from "./render.ts";
export type {
  RenderHtmlOptions,
  RenderHtmlResult,
  RenderFragmentOptions,
  RenderFragmentResult,
} from "./render.ts";
export { renderStandaloneSvg } from "./pele.ts";
export { resolveTable, parseInlineCellText, renderSafeInlineMarkdown } from "./markdown-table.ts";
export { CALMA, buildStylesheet } from "./calma.ts";
export { resolveUiStrings, SUPPORTED_LOCALES } from "./i18n.ts";
export type { UiStrings } from "./i18n.ts";
