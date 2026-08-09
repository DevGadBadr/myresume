import type { FlowBlock } from './flow-blocks';
import type { ResumeLayoutDefinition } from './layouts/types';
import {
  LAYOUT_PROFILE,
  spacerHeightPx,
  type LayoutDensity,
} from './layout-profile';
import { pageContentWidthMm } from './page-layout';
import type { PageMarginsMm, ResumeData } from './types/resume';
import { htmlToPlainText, wrapTextLines } from './text-layout';
import { MM_TO_PX } from './layout-profile';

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
  let h = fonts.namePx * 1.2 + fonts.titlePx * 1.3 + spacing.headerBottomPx;
  // contact row (approx one wrap line)
  const contactBits = [
    data.personalInfo.email,
    data.personalInfo.location,
    ...data.personalInfo.phones,
    ...data.personalInfo.links.map((l) => l.label),
  ]
    .filter(Boolean)
    .join(' · ');
  h += textBlockHeight(contactBits, fonts.contactPx, 1.3, maxWidthPx);
  return h;
}

function measureHeading(): number {
  return LAYOUT_PROFILE.fonts.headingPx * 1.4 + LAYOUT_PROFILE.spacing.headingBottomPx;
}

function measureAbout(data: ResumeData, maxWidthPx: number): number {
  return textBlockHeight(
    data.about,
    LAYOUT_PROFILE.fonts.bodyPx,
    LAYOUT_PROFILE.spacing.aboutLineHeight,
    maxWidthPx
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
  let h = fonts.bodyPx * 1.3 + fonts.metaPx * 1.2 + spacing.entryGapPx;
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
    h += fonts.tagPx * 1.6 + 4;
  }
  if (item.deployment?.url) {
    h += fonts.metaPx * 1.4 + 8;
  }
  return h;
}

function measureEducation(
  data: ResumeData,
  entryId: string | undefined,
  maxWidthPx: number
): number {
  const item = data.education.find((e) => e.id === entryId);
  if (!item) return 36;
  return (
    textBlockHeight(
      `${item.degree} — ${item.institution} ${item.period}`,
      LAYOUT_PROFILE.fonts.bodyPx,
      1.35,
      maxWidthPx
    ) + 4
  );
}

function measureCertificate(
  data: ResumeData,
  entryId: string | undefined,
  maxWidthPx: number
): number {
  const item = data.certificates.find((e) => e.id === entryId);
  if (!item) return 36;
  let h = textBlockHeight(
    `${item.title} — ${item.issuer}`,
    LAYOUT_PROFILE.fonts.bodyPx,
    1.35,
    maxWidthPx
  );
  h += LAYOUT_PROFILE.fonts.metaPx * 1.3 + 4;
  return h;
}

function measureSkills(data: ResumeData, maxWidthPx: number): number {
  const labels = data.skills.map((s) => s.label).join(' · ');
  return (
    textBlockHeight(
      labels || 'Skills',
      LAYOUT_PROFILE.fonts.tagPx,
      1.5,
      maxWidthPx
    ) + 4
  );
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
        height = measureEducation(data, block.entryId, maxWidth);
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
