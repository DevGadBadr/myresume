'use client';

import { useEffect, useMemo } from 'react';
import type { ResumeData, ResumeLayoutId } from '@/types/resume';
import { PAGE_TOTAL_MM, PAGE_WIDTH_MM } from '@/lib/page-layout';
import { buildDocument, type FlowBlock, type PackedPage } from '@resume/core';
import { useEditMode } from '@/context/EditModeContext';
import FlowBlockRenderer from '@/components/FlowBlockRenderer';

const PAGE_GAP_PX = 32;

interface ResumeFlowDocumentProps {
  data: ResumeData;
  onChange?: React.Dispatch<React.SetStateAction<ResumeData>>;
  showPageGaps?: boolean;
  showShadow?: boolean;
  printMode?: boolean;
  hideContactInfo?: boolean;
  layoutId?: ResumeLayoutId;
}

function FlowBlockList({
  blocks,
  data,
  onChange,
  hideContactInfo,
}: {
  blocks: FlowBlock[];
  data: ResumeData;
  onChange?: React.Dispatch<React.SetStateAction<ResumeData>>;
  hideContactInfo?: boolean;
}) {
  return (
    <div className="resume-flow-stack">
      {blocks.map((block) => (
        <div key={block.id} className="resume-flow-block">
          <FlowBlockRenderer
            block={block}
            data={data}
            onChange={onChange}
            hideContactInfo={hideContactInfo}
          />
        </div>
      ))}
    </div>
  );
}

export default function ResumeFlowDocument({
  data,
  onChange,
  showShadow = false,
  printMode = false,
  hideContactInfo = false,
  layoutId,
}: ResumeFlowDocumentProps) {
  const { isEditing } = useEditMode();

  // Edit mode includes action chrome in packing; Edit off / PDF use print packing.
  const documentModel = useMemo(
    () =>
      buildDocument(data, {
        mode: isEditing && !printMode ? 'edit' : 'print',
        source: 'library',
        layoutId,
        hideContactInfo,
      }),
    [data, hideContactInfo, isEditing, layoutId, printMode]
  );

  const pages = documentModel.pages;
  const layoutDef = documentModel.layout;
  const pageMargins = documentModel.meta.margins;
  const blocksById = useMemo(
    () => new Map(documentModel.blocks.map((block) => [block.id, block])),
    [documentModel.blocks]
  );

  const paperStyle: React.CSSProperties = useMemo(
    () => ({
      width: `${PAGE_WIDTH_MM}mm`,
      minHeight: `${PAGE_TOTAL_MM}mm`,
      paddingTop: `${pageMargins.top}mm`,
      paddingRight: `${pageMargins.right}mm`,
      paddingBottom: `${pageMargins.bottom}mm`,
      paddingLeft: `${pageMargins.left}mm`,
      boxSizing: 'border-box' as const,
    }),
    [pageMargins]
  );

  useEffect(() => {
    if (!printMode) {
      document.body.classList.remove('resume-print-export');
      delete document.body.dataset.printReady;
      delete document.body.dataset.printPageCount;
      return;
    }

    document.body.classList.add('resume-print-export');
    document.body.dataset.printPageCount = String(pages.length);
    document.body.dataset.printReady = 'true';

    return () => {
      document.body.classList.remove('resume-print-export');
      delete document.body.dataset.printReady;
      delete document.body.dataset.printPageCount;
    };
  }, [printMode, pages.length]);

  const pageBlocks = (page: PackedPage) =>
    page.blockIds
      .map((id) => blocksById.get(id))
      .filter((block): block is FlowBlock => Boolean(block));

  return (
    <div className="resume-flow-screen mx-auto" style={{ width: `${PAGE_WIDTH_MM}mm` }}>
      <div
        className={`resume-word-stack flex flex-col items-center ${printMode ? 'resume-flow-print is-ready' : ''}`}
        data-print-page-count={printMode ? pages.length : undefined}
      >
        {pages.map((page, pageIndex) => (
          <div
            key={`page-${pageIndex}`}
            className={`resume-word-page relative bg-[var(--resume-paper)] ${
              printMode ? 'resume-print-page' : ''
            } ${
              showShadow && !printMode
                ? 'shadow-[0_1px_2px_rgba(0,0,0,0.07),0_10px_28px_rgba(0,0,0,0.14)]'
                : printMode
                  ? ''
                  : 'border border-[var(--resume-border)]'
            }`}
            style={{
              width: `${PAGE_WIDTH_MM}mm`,
              minHeight: `${PAGE_TOTAL_MM}mm`,
              overflow: 'visible',
              marginBottom: !printMode && pageIndex < pages.length - 1 ? PAGE_GAP_PX : 0,
              boxSizing: 'border-box',
            }}
          >
            <div
              className={`resume-flow-body ${layoutDef.className}`}
              style={paperStyle}
              data-density={layoutDef.density}
            >
              <FlowBlockList
                blocks={pageBlocks(page)}
                data={data}
                onChange={onChange}
                hideContactInfo={hideContactInfo || documentModel.meta.hideContactInfo}
              />
            </div>

            {!printMode && (
              <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-end px-3 pb-2 no-print">
                <span className="rounded bg-[var(--resume-paper)]/90 px-1.5 text-[9px] tabular-nums text-[var(--resume-subtle)]">
                  {pageIndex + 1} / {pages.length}
                </span>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
