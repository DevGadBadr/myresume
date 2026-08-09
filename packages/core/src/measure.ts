import type { FlowBlock } from './flow-blocks';
import type { ResumeLayoutDefinition } from './layouts/types';
import {
  LAYOUT_PROFILE,
  measureChipRowsHeight,
  spacerHeightPx,
  type LayoutDensity,
  MM_TO_PX,
} from './layout-profile';
import { pageContentWidthMm } from './page-layout';
import type { PageMarginsMm, ResumeData } from './types/resume';
import { htmlToPlainText, wrapTextLines } from './text-layout';

function contentWidthPx(margins: PageMarginsMm): number {
  return pageContentWidthMm(margins) * MM_TO_PX;
}

function textBlockHeight(
  text: string,
  fontSizePx: number,
  lineHeight: number,
  maxWidthPx: number
): number {
  const lines = wrapTextLines(
    htmlToPlainText(text),
    maxWidthPx,
    fontSizePx,
    LAYOUT_PROFILE.avgCharFactor
  );
  const count = Math.max(1, lines.length);
  return count * fontSizePx * lineHeight;
}

function measureHeader(data: ResumeData, maxWidthPx: number): number {
  const { fonts, spacing } = LAYOUT_PROFILE;
  let h =
    fonts.namePx * 1.15 +
    fonts.titlePx * 1.35 +
    spacing.contactGapYPx +
    spacing.headerPaddingBottomPx +
    spacing.headerBorderPx +
    spacing.headerMarginBottomPx;

  const contactBits = [
    data.personalInfo.email,
    data.personalInfo.location,
    ...data.personalInfo.phones,
    ...data.personalInfo.links.map((l) => l.label),
  ]
    .filter(Boolean)
    .join('  ·  ');
  h += textBlockHeight(contactBits, fonts.contactPx, 1.3, maxWidthPx);
  return h;
}

function measureHeading(): number {
  const { fonts, spacing } = LAYOUT_PROFILE;
  return (
    fonts.headingPx * 1.35 +
    spacing.headingPadBottomPx +
    spacing.headingBorderPx +
    spacing.headingBottomPx
  );
}

function measureAbout(data: ResumeData, maxWidthPx: number): number {
  const { fonts, spacing } = LAYOUT_PROFILE;
  const innerWidth = Math.max(
    40,
    maxWidthPx - spacing.aboutPadLeftPx - spacing.aboutAccentBarPx
  );
  // Quoted body: approximate extra width of surrounding quotes
  const quoted = `"${htmlToPlainText(data.about)}"`;
  return (
    textBlockHeight(quoted, fonts.bodyPx, spacing.aboutLineHeight, innerWidth) +
    spacing.aboutPadYPx * 2
  );
}

function measureExperience(
  data: ResumeData,
  entryId: string | undefined,
  maxWidthPx: number
): number {
  const item = data.experience.find((e) => e.id === entryId);
  if (!item) return 40;
  const { fonts, spacing } = LAYOUT_PROFILE;
  // Two-column meta: role (+ optional subtitle) left; period (+ company) right
  const leftLines = 1 + (item.roleSubtitle ? 1 : 0);
  const rightLines = 1 + (item.company ? 1 : 0);
  let h = Math.max(leftLines, rightLines) * fonts.bodyPx * 1.25 + spacing.entryGapPx;
  const bulletWidth = maxWidthPx - spacing.bulletIndentPx;
  for (const bullet of item.bullets) {
    h += textBlockHeight(
      `• ${bullet}`,
      fonts.bulletPx,
      spacing.bulletLineHeight,
      bulletWidth
    );
    h += spacing.bulletLineGapPx;
  }
  h += spacing.entryRuleGapPx;
  return h;
}

function measureProject(
  data: ResumeData,
  entryId: string | undefined,
  maxWidthPx: number
): number {
  const item = data.projects.find((e) => e.id === entryId);
  if (!item) return 40;
  const { fonts, spacing } = LAYOUT_PROFILE;
  let h = fonts.bodyPx * 1.3 + spacing.entryGapPx;
  if (item.description) {
    h += textBlockHeight(
      item.description,
      fonts.metaPx,
      spacing.bodyLineHeight,
      maxWidthPx
    );
  }
  const bulletWidth = maxWidthPx - spacing.bulletIndentPx;
  for (const bullet of item.bullets) {
    h += textBlockHeight(
      `• ${bullet}`,
      fonts.bulletPx,
      spacing.bulletLineHeight,
      bulletWidth
    );
    h += spacing.bulletLineGapPx;
  }
  if (item.tags.length) {
    h += measureChipRowsHeight(item.tags, maxWidthPx) + 4;
  }
  if (item.deployment?.url) {
    h += fonts.metaPx * 1.4 + 8;
  }
  h += spacing.entryRuleGapPx;
  return h;
}

function measureEducation(data: ResumeData, entryId: string | undefined): number {
  const item = data.education.find((e) => e.id === entryId);
  if (!item) return 36;
  const { fonts, spacing } = LAYOUT_PROFILE;
  let h = fonts.bodyPx * 1.25;
  if (item.institution) h += fonts.metaPx * 1.3;
  h += spacing.entryGapPx;
  return h;
}

function measureCertificate(
  data: ResumeData,
  entryId: string | undefined,
  maxWidthPx: number
): number {
  const item = data.certificates.find((e) => e.id === entryId);
  if (!item) return 36;
  const { fonts, spacing } = LAYOUT_PROFILE;
  let h = textBlockHeight(
    `${item.title} — ${item.issuer}`,
    fonts.bodyPx,
    1.35,
    maxWidthPx
  );
  h += fonts.metaPx * 1.3 + 4;
  if (item.link) h += fonts.metaPx * 1.3;
  h += spacing.entryGapPx;
  return h;
}

function measureSkills(data: ResumeData, maxWidthPx: number): number {
  const labels = data.skills.map((s) => s.label).filter(Boolean);
  return measureChipRowsHeight(labels.length ? labels : ['Skills'], maxWidthPx) + 4;
}

/**
 * Deterministic block heights (CSS px @ 96dpi) for packing — shared by FE + PDF.
 * Edit chrome (`sectionActions`) is excluded from print packing (height 0).
 */
export function measureBlocks(
  blocks: FlowBlock[],
  data: ResumeData,
  margins: PageMarginsMm,
  _layout: ResumeLayoutDefinition,
  options?: { includeEditChrome?: boolean }
): Map<string, number> {
  const maxWidth = contentWidthPx(margins);
  const includeChrome = options?.includeEditChrome ?? false;
  const heights = new Map<string, number>();

  for (const block of blocks) {
    let height = 0;
    switch (block.kind) {
      case 'header':
        height = measureHeader(data, maxWidth);
        break;
      case 'heading':
        height = measureHeading();
        break;
      case 'about':
        height = measureAbout(data, maxWidth);
        break;
      case 'experience':
        height = measureExperience(data, block.entryId, maxWidth);
        break;
      case 'project':
        height = measureProject(data, block.entryId, maxWidth);
        break;
      case 'education':
        height = measureEducation(data, block.entryId);
        break;
      case 'certificate':
        height = measureCertificate(data, block.entryId, maxWidth);
        break;
      case 'skills':
        height = measureSkills(data, maxWidth);
        break;
      case 'spacer':
        height = spacerHeightPx(block.spacerLines ?? 0);
        break;
      case 'sectionActions':
        height = includeChrome ? 28 : 0;
        break;
      default:
        height = 0;
    }
    heights.set(block.id, Math.max(0, height));
  }

  return heights;
}

export function densityFromLayout(layout: ResumeLayoutDefinition): LayoutDensity {
  return layout.density;
}
