import { buildFlowBlocks, type FlowBlock } from './flow-blocks';
import { packFlowBlocks, type PackedPage } from './flow-packer';
import { getLayoutDefinition, normalizeLayoutId } from './layouts/index';
import type { ResumeLayoutDefinition } from './layouts/types';
import { densityFromLayout, measureBlocks } from './measure';
import { stackGapPx, MM_TO_PX, LAYOUT_PROFILE } from './layout-profile';
import { pageContentHeightMm, resolvePageMargins } from './page-layout';
import { normalizeLayoutSettings } from './layout-settings';
import { deriveResumeForTemplate } from './resume-template';
import type { PageMarginsMm, ResumeData, ResumeLayoutId } from './types/resume';

export type DocumentMode = 'edit' | 'print';
export type DocumentSource = 'library' | 'template';

export interface ResumeDocumentMeta {
  layoutId: ResumeLayoutId;
  margins: PageMarginsMm;
  pageWidthMm: number;
  pageHeightMm: number;
  contentHeightPx: number;
  gapPx: number;
  mode: DocumentMode;
  source: DocumentSource;
  hideContactInfo: boolean;
}

export interface ResumeDocument {
  data: ResumeData;
  meta: ResumeDocumentMeta;
  layout: ResumeLayoutDefinition;
  blocks: FlowBlock[];
  metrics: Record<string, number>;
  pages: PackedPage[];
}

export interface BuildDocumentOptions {
  mode?: DocumentMode;
  source?: DocumentSource;
  templateId?: string;
  layoutId?: ResumeLayoutId;
  hideContactInfo?: boolean;
}

/**
 * Build the canonical paged resume document used by the editor and PDF.
 * Print mode packs without edit chrome so FE (Edit off) matches PDF.
 */
export function buildDocument(
  root: ResumeData,
  options: BuildDocumentOptions = {}
): ResumeDocument {
  const mode = options.mode ?? 'print';
  const source = options.source ?? 'library';

  let data = root;
  let hideContactInfo = options.hideContactInfo ?? false;

  if (source === 'template') {
    const derived = deriveResumeForTemplate(root, options.templateId);
    data = derived.data;
    hideContactInfo = derived.hideContactInfo;
  }

  const layoutId = normalizeLayoutId(options.layoutId ?? data.layoutId);
  const layout = getLayoutDefinition(layoutId);
  const layoutSettings = normalizeLayoutSettings(data.layout);
  const margins = resolvePageMargins(layoutSettings);

  const allBlocks = buildFlowBlocks(data, layout);
  const blocks =
    mode === 'print'
      ? allBlocks.filter((block) => block.kind !== 'sectionActions')
      : allBlocks;

  const metricsMap = measureBlocks(blocks, data, margins, layout, {
    includeEditChrome: mode === 'edit',
  });

  const gapPx = stackGapPx(densityFromLayout(layout));
  const contentHeightPx = pageContentHeightMm(margins) * MM_TO_PX;
  const pages = packFlowBlocks(blocks, metricsMap, contentHeightPx, { gapPx });

  const metrics: Record<string, number> = {};
  for (const [id, height] of metricsMap) {
    metrics[id] = height;
  }

  return {
    data,
    layout,
    blocks,
    metrics,
    pages,
    meta: {
      layoutId,
      margins,
      pageWidthMm: LAYOUT_PROFILE.pageWidthMm,
      pageHeightMm: LAYOUT_PROFILE.pageHeightMm,
      contentHeightPx,
      gapPx,
      mode,
      source,
      hideContactInfo,
    },
  };
}
