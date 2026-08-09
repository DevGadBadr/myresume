import { PAGE_WIDTH_MM } from '@resume/core';

/** Centered preview column for Library (no side rail). */
export const EDITOR_PREVIEW_MAX_WIDTH = `calc(${PAGE_WIDTH_MM}mm + 8rem)`;

/** Sticky header chrome width — stable across tab switches. */
export const EDITOR_HEADER_MAX_WIDTH = 'min(100%, 1320px)';
