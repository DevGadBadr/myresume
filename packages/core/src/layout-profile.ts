/** Shared layout tokens — FE CSS and PDF/measure must stay aligned. */

export const MM_TO_PX = 96 / 25.4;
export const PX_TO_PT = 72 / 96;

export const LAYOUT_PROFILE = {
  pageWidthMm: 210,
  pageHeightMm: 297,
  defaultMarginMm: 12,
  /** Root rem size used for gap/spacer conversion. */
  rootFontPx: 16,
  stackGapRem: 0.85,
  compactStackGapRem: 0.75,
  spacerLineRem: 1.25,
  /** Average glyph width as a fraction of font size (Inter-like). */
  avgCharFactor: 0.52,
  fonts: {
    namePx: 22,
    titlePx: 11,
    contactPx: 14,
    bodyPx: 14,
    bulletPx: 12,
    headingPx: 12,
    metaPx: 12,
    tagPx: 11,
  },
  spacing: {
    headerBottomPx: 12,
    contactRowPx: 22,
    headingBottomPx: 6,
    entryGapPx: 8,
    bulletIndentPx: 12,
    bulletLineGapPx: 4,
    aboutLineHeight: 1.45,
    bulletLineHeight: 1.4,
    bodyLineHeight: 1.4,
  },
} as const;

export type LayoutDensity = 'comfortable' | 'compact';

export function stackGapPx(density: LayoutDensity): number {
  const rem =
    density === 'compact' ? LAYOUT_PROFILE.compactStackGapRem : LAYOUT_PROFILE.stackGapRem;
  return rem * LAYOUT_PROFILE.rootFontPx;
}

export function spacerHeightPx(lines: number): number {
  return Math.max(0, lines) * LAYOUT_PROFILE.spacerLineRem * LAYOUT_PROFILE.rootFontPx;
}
