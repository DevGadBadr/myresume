'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  DEFAULT_TEMPLATE_ID,
  normalizeLayoutId,
  RESUME_LAYOUT_IDS,
  RESUME_LAYOUTS,
  type ResumeData,
  type ResumeLayoutId,
} from '@resume/core';
import { EditModeContext } from '@/context/EditModeContext';
import { useDialog } from '@/context/DialogContext';
import { APP_BASE_PATH, RESUME_THEME_STORAGE_KEY } from '@/lib/config';
import { EDITOR_HEADER_MAX_WIDTH, EDITOR_PREVIEW_MAX_WIDTH } from '@/lib/editor-layout';
import { DEFAULT_COLOR_THEME, normalizeColorTheme, type ColorTheme } from '@/lib/theme';
import ResumeFlowDocument from '@/components/ResumeFlowDocument';
import TemplateEditor from '@/components/TemplateEditor';
import AiTailorPanel from '@/components/ai/AiTailorPanel';

type SaveStatus = 'idle' | 'dirty' | 'saving' | 'saved' | 'error';
type WorkspaceMode = 'main' | 'templates' | 'ai';

interface EditorShellProps {
  initialData: ResumeData;
  canEdit: boolean;
}

function formatSavedAt(savedAt: string | null) {
  if (!savedAt) {
    return null;
  }

  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(savedAt));
  } catch {
    return null;
  }
}

export default function EditorShell({ initialData, canEdit }: EditorShellProps) {
  const router = useRouter();
  const { alert } = useDialog();
  const [data, setData] = useState<ResumeData>(initialData);
  const [isEditing, setIsEditing] = useState(false);
  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>('main');
  const [activeTemplateId, setActiveTemplateId] = useState(
    initialData.activeTemplateId ?? initialData.templates[0]?.id ?? DEFAULT_TEMPLATE_ID
  );
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [logoutLoading, setLogoutLoading] = useState(false);
  const [theme, setTheme] = useState<ColorTheme>(DEFAULT_COLOR_THEME);
  const skipNextDirtyRef = useRef(true);
  const abortControllerRef = useRef<AbortController | null>(null);
  const saveSequenceRef = useRef(0);
  const resetStatusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    skipNextDirtyRef.current = true;
    setData(initialData);
    setActiveTemplateId(initialData.activeTemplateId ?? initialData.templates[0]?.id ?? DEFAULT_TEMPLATE_ID);
    setSaveStatus('idle');
    setSaveError(null);
  }, [initialData]);

  useEffect(() => {
    const storedTheme = window.localStorage.getItem(RESUME_THEME_STORAGE_KEY);
    setTheme(normalizeColorTheme(storedTheme));
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    window.localStorage.setItem(RESUME_THEME_STORAGE_KEY, theme);
  }, [theme]);

  useEffect(() => {
    if (!canEdit) {
      setIsEditing(false);
      return;
    }

    if (skipNextDirtyRef.current) {
      skipNextDirtyRef.current = false;
      return;
    }

    setSaveStatus((current) => (current === 'saving' ? current : 'dirty'));
    setSaveError(null);
  }, [canEdit, data]);

  useEffect(() => {
    if (!canEdit) {
      return;
    }

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (saveStatus === 'dirty' || saveStatus === 'saving' || saveStatus === 'error') {
        event.preventDefault();
        event.returnValue = '';
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [canEdit, saveStatus]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      if (resetStatusTimerRef.current) {
        clearTimeout(resetStatusTimerRef.current);
      }
    };
  }, []);

  const handleSave = useCallback(async () => {
    if (!canEdit || saveStatus === 'saving') {
      return;
    }

    abortControllerRef.current?.abort();
    const requestSequence = ++saveSequenceRef.current;
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setSaveStatus('saving');
    setSaveError(null);

    try {
      const response = await fetch(`${APP_BASE_PATH}/api/resume`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
        signal: controller.signal,
      });

      const payload = (await response.json().catch(() => null)) as
        | { savedAt?: string; error?: string }
        | null;

      if (!response.ok) {
        throw new Error(payload?.error ?? 'Failed to save resume');
      }

      if (requestSequence !== saveSequenceRef.current) {
        return;
      }

      setSaveStatus('saved');
      setLastSavedAt(payload?.savedAt ?? new Date().toISOString());

      if (resetStatusTimerRef.current) {
        clearTimeout(resetStatusTimerRef.current);
      }
      resetStatusTimerRef.current = setTimeout(() => setSaveStatus('idle'), 2000);
    } catch (error) {
      if (controller.signal.aborted) {
        return;
      }
      setSaveStatus('error');
      setSaveError(error instanceof Error ? error.message : 'Failed to save resume');
    }
  }, [canEdit, data, saveStatus]);

  const handleDownloadPDF = useCallback(async () => {
    if (pdfLoading) {
      return;
    }

    setPdfLoading(true);
    try {
      const source = workspaceMode === 'main' ? 'library' : 'template';
      const templateId =
        source === 'template'
          ? activeTemplateId
          : (data.activeTemplateId ?? DEFAULT_TEMPLATE_ID);
      const fileLabel =
        source === 'library'
          ? data.personalInfo?.name || 'library-resume'
          : (data.templates.find((template) => template.id === templateId)?.name ?? 'resume');

      const res = await fetch(`${APP_BASE_PATH}/api/pdf`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source,
          templateId: source === 'template' ? templateId : undefined,
          theme,
          resume: data,
        }),
      });
      if (!res.ok) {
        throw new Error('PDF generation failed');
      }

      const blob = await res.blob();
      if (blob.size === 0) {
        throw new Error('Generated PDF is empty');
      }

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${fileLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'resume'}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      console.error(error);
      await alert({
        title: 'PDF download failed',
        message: 'PDF generation failed. Please try again.',
      });
    } finally {
      setPdfLoading(false);
    }
  }, [activeTemplateId, alert, data, pdfLoading, theme, workspaceMode]);

  const handleLibraryLayoutChange = useCallback((nextLayoutId: ResumeLayoutId) => {
    setData((current) => ({ ...current, layoutId: nextLayoutId }));
  }, []);

  const handleLogout = useCallback(async () => {
    setLogoutLoading(true);
    try {
      const response = await fetch(`${APP_BASE_PATH}/api/auth/logout`, { method: 'POST' });
      if (!response.ok) {
        throw new Error('Logout failed');
      }

      setIsEditing(false);
      router.refresh();
    } catch (error) {
      console.error(error);
      await alert({
        title: 'Sign out failed',
        message: 'Logout failed. Please try again.',
      });
    } finally {
      setLogoutLoading(false);
    }
  }, [alert, router]);

  const savedAtLabel = formatSavedAt(lastSavedAt);
  const editEnabled = canEdit && isEditing;

  const handleActiveTemplateChange = useCallback((templateId: string) => {
    setActiveTemplateId(templateId);
    setData((current) => ({ ...current, activeTemplateId: templateId }));
  }, []);

  const handleAiSavedToResumes = useCallback((templateId: string) => {
    setActiveTemplateId(templateId);
    setData((current) => ({ ...current, activeTemplateId: templateId }));
    setWorkspaceMode('templates');
    setSaveStatus('dirty');
  }, []);

  const handleDataChange = useCallback((next: React.SetStateAction<ResumeData>) => {
    setData(next);
  }, []);

  return (
    <EditModeContext.Provider
      value={{ isEditing: editEnabled, toggle: () => setIsEditing((value) => !value) }}
    >
      <div className="no-print sticky top-0 z-50 border-b border-[var(--resume-border)] bg-[var(--resume-panel)] shadow-sm">
        <div
          className="mx-auto flex items-center justify-between gap-3 px-6 py-2"
          style={{ maxWidth: EDITOR_HEADER_MAX_WIDTH }}
        >
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--resume-muted)]">
              Engineer Gad Badr Resume
            </span>
            {savedAtLabel && (
              <p className="text-[11px] text-[var(--resume-subtle)]">Last saved {savedAtLabel}</p>
            )}
          </div>

          <div className="flex shrink-0 flex-nowrap items-center gap-5 overflow-x-auto">
            {(saveStatus !== 'idle' || saveError) && (
              <div className="flex items-center gap-2">
                {saveStatus !== 'idle' && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium transition-all ${
                      saveStatus === 'saving'
                        ? 'bg-yellow-100 text-yellow-700'
                        : saveStatus === 'saved'
                          ? 'bg-green-100 text-green-700'
                          : saveStatus === 'dirty'
                            ? 'bg-slate-100 text-slate-700'
                            : 'bg-red-100 text-red-700'
                    }`}
                  >
                    {saveStatus === 'saving'
                      ? 'Saving...'
                      : saveStatus === 'saved'
                        ? 'Saved'
                        : saveStatus === 'dirty'
                          ? 'Unsaved changes'
                          : 'Save failed'}
                  </span>
                )}
                {saveError && <span className="text-xs text-red-600">{saveError}</span>}
              </div>
            )}

            {canEdit && (
              <div className="flex rounded border border-[var(--resume-border)] p-0.5">
                <button
                  type="button"
                  onClick={() => setWorkspaceMode('main')}
                  className={`rounded px-2.5 py-1 text-xs ${
                    workspaceMode === 'main' ? 'bg-[var(--resume-text)] text-[var(--resume-paper)]' : 'text-[var(--resume-muted)]'
                  }`}
                >
                  Library
                </button>
                <button
                  type="button"
                  onClick={() => setWorkspaceMode('templates')}
                  className={`rounded px-2.5 py-1 text-xs ${
                    workspaceMode === 'templates' ? 'bg-[var(--resume-text)] text-[var(--resume-paper)]' : 'text-[var(--resume-muted)]'
                  }`}
                >
                  Resumes
                </button>
                <button
                  type="button"
                  onClick={() => setWorkspaceMode('ai')}
                  className={`rounded px-2.5 py-1 text-xs ${
                    workspaceMode === 'ai' ? 'bg-[var(--resume-text)] text-[var(--resume-paper)]' : 'text-[var(--resume-muted)]'
                  }`}
                >
                  AI
                </button>
              </div>
            )}

            <div className="flex shrink-0 flex-nowrap items-center gap-4">
              <button
                type="button"
                onClick={() => setTheme((current) => (current === 'dark' ? 'light' : 'dark'))}
                className="rounded border border-[var(--resume-border)] px-3 py-1.5 text-xs text-[var(--resume-text)] transition-colors hover:bg-[var(--resume-hover)]"
                aria-pressed={theme === 'dark'}
              >
                {theme === 'dark' ? 'Light theme' : 'Dark theme'}
              </button>

              {canEdit && (
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={saveStatus === 'saving' || saveStatus === 'idle' || saveStatus === 'saved'}
                  className="rounded bg-[#8B0000] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#6b0000] disabled:opacity-50"
                >
                  {saveStatus === 'saving' ? 'Saving...' : 'Save'}
                </button>
              )}

              <button
                type="button"
                onClick={handleDownloadPDF}
                disabled={pdfLoading}
                className="flex items-center gap-1.5 rounded bg-[var(--resume-text)] px-3 py-1.5 text-xs text-[var(--resume-paper)] transition-colors hover:opacity-85 disabled:opacity-50"
              >
                {pdfLoading ? 'Generating...' : 'Download PDF'}
              </button>

              {canEdit ? (
                <>
                  <button
                    type="button"
                    onClick={() => setIsEditing((value) => !value)}
                    className={`rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                      editEnabled
                        ? 'bg-[#8B0000] text-white hover:bg-[#6b0000]'
                        : 'border border-[#8B000040] bg-[#8B000015] text-[#8B0000] hover:bg-[#8B000025]'
                    }`}
                  >
                    {editEnabled ? 'Done Editing' : 'Edit Resume'}
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    disabled={logoutLoading}
                    className="rounded border border-[var(--resume-border)] px-3 py-1.5 text-xs text-[var(--resume-text)] transition-colors hover:bg-[var(--resume-hover)] disabled:opacity-50"
                  >
                    {logoutLoading ? 'Signing out...' : 'Sign out'}
                  </button>
                </>
              ) : (
                <Link
                  href="/login"
                  className="rounded border border-[var(--resume-border)] px-3 py-1.5 text-xs text-[var(--resume-text)] transition-colors hover:bg-[var(--resume-hover)]"
                >
                  Owner login
                </Link>
              )}
            </div>
          </div>
        </div>

        {editEnabled && <div className="h-0.5 w-full bg-[#8B0000]" />}
      </div>

      <div className="relative w-full px-4 py-8">
        {workspaceMode === 'templates' && canEdit ? (
          <TemplateEditor
            data={data}
            activeTemplateId={activeTemplateId}
            onActiveTemplateChange={handleActiveTemplateChange}
            onChange={handleDataChange}
          />
        ) : workspaceMode === 'ai' && canEdit ? (
          <AiTailorPanel
            data={data}
            onChange={handleDataChange}
            onSavedToResumes={handleAiSavedToResumes}
          />
        ) : (
          <div className="mx-auto" style={{ maxWidth: EDITOR_PREVIEW_MAX_WIDTH }}>
            {canEdit && editEnabled && (
              <div className="no-print mb-4 flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--resume-muted)]">
                  Layout
                </span>
                {RESUME_LAYOUT_IDS.map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleLibraryLayoutChange(id)}
                    className={`rounded border px-2.5 py-1 text-xs transition-colors ${
                      normalizeLayoutId(data.layoutId) === id
                        ? 'border-[var(--resume-text)] bg-[var(--resume-text)] text-[var(--resume-paper)]'
                        : 'border-[var(--resume-border)] text-[var(--resume-muted)] hover:bg-[var(--resume-hover)]'
                    }`}
                    title={RESUME_LAYOUTS[id].description}
                  >
                    {RESUME_LAYOUTS[id].name}
                  </button>
                ))}
              </div>
            )}
            <ResumeFlowDocument
              data={data}
              onChange={handleDataChange}
              showPageGaps
              showShadow
              layoutId={data.layoutId}
            />
          </div>
        )}

        {!canEdit && (
          <p className="no-print mt-4 text-center text-xs text-[var(--resume-subtle)]">
            Read-only mode. Sign in as the owner to edit this resume.
          </p>
        )}
      </div>
    </EditModeContext.Provider>
  );
}
