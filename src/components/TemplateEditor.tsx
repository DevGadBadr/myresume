'use client';

import { useCallback } from 'react';
import {
  assembleTemplateResume,
  deepCloneContent,
  importSectionFromMain,
  normalizeLayoutId,
  RESUME_LAYOUT_IDS,
  RESUME_LAYOUTS,
  type ResumeData,
  type ResumeLayoutId,
  type ResumeTemplate,
  type ResumeTemplateContent,
  type TemplateContentSectionKey,
} from '@resume/core';
import ResumeFlowDocument from '@/components/ResumeFlowDocument';
import { useDialog } from '@/context/DialogContext';

interface TemplateEditorProps {
  data: ResumeData;
  activeTemplateId: string;
  onActiveTemplateChange: (templateId: string) => void;
  onChange: React.Dispatch<React.SetStateAction<ResumeData>>;
}

const IMPORT_SECTIONS: { key: TemplateContentSectionKey | 'all'; label: string }[] = [
  { key: 'all', label: 'All sections' },
  { key: 'about', label: 'About' },
  { key: 'experience', label: 'Experience' },
  { key: 'projects', label: 'Projects' },
  { key: 'skills', label: 'Skills' },
  { key: 'education', label: 'Education' },
  { key: 'certificates', label: 'Certificates' },
];

function createTemplateId(name: string) {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${slug || 'template'}-${crypto.randomUUID().slice(0, 8)}`;
}

export default function TemplateEditor({
  data,
  activeTemplateId,
  onActiveTemplateChange,
  onChange,
}: TemplateEditorProps) {
  const { confirm } = useDialog();
  const template =
    data.templates.find((item) => item.id === activeTemplateId) ?? data.templates[0];

  const updateTemplate = useCallback(
    (templateId: string, patch: Partial<ResumeTemplate>) => {
      onChange((current) => ({
        ...current,
        templates: current.templates.map((item) =>
          item.id === templateId ? { ...item, ...patch } : item
        ),
        activeTemplateId: templateId,
      }));
    },
    [onChange]
  );

  const updateTemplateContent = useCallback(
    (templateId: string, updater: (content: ResumeTemplateContent) => ResumeTemplateContent) => {
      onChange((current) => ({
        ...current,
        templates: current.templates.map((item) =>
          item.id === templateId
            ? { ...item, content: updater(item.content) }
            : item
        ),
        activeTemplateId: templateId,
      }));
    },
    [onChange]
  );

  const handleTemplateResumeChange = useCallback(
    (updater: React.SetStateAction<ResumeData>) => {
      if (!template) return;

      onChange((current) => {
        const active = current.templates.find((item) => item.id === template.id) ?? template;
        const assembled = assembleTemplateResume(current, active);
        const nextAssembled =
          typeof updater === 'function' ? updater(assembled) : updater;

        return {
          ...current,
          templates: current.templates.map((item) =>
            item.id === template.id
              ? {
                  ...item,
                  sectionOrder: nextAssembled.sectionOrder,
                  sectionSpacers: nextAssembled.sectionSpacers,
                  layoutId: nextAssembled.layoutId,
                  content: {
                    about: nextAssembled.about,
                    experience: nextAssembled.experience,
                    projects: nextAssembled.projects,
                    skills: nextAssembled.skills,
                    education: nextAssembled.education,
                    certificates: nextAssembled.certificates,
                    layout: nextAssembled.layout,
                  },
                }
              : item
          ),
          activeTemplateId: template.id,
        };
      });
    },
    [onChange, template]
  );

  const importFromMain = async (section: TemplateContentSectionKey | 'all') => {
    if (!template) return;

    const label =
      IMPORT_SECTIONS.find((item) => item.key === section)?.label ?? 'selected sections';
    const confirmed = await confirm({
      title: 'Import from library',
      message: `Replace "${label}" in "${template.name}" with a copy from the library? This cannot be undone.`,
      confirmLabel: 'Import',
      danger: true,
    });
    if (!confirmed) return;

    updateTemplateContent(template.id, (content) => {
      if (section === 'all') {
        return deepCloneContent(data);
      }
      return importSectionFromMain(content, data, section);
    });
  };

  const createTemplate = () => {
    const name = 'New Template';
    const id = createTemplateId(name);
    const nextTemplate: ResumeTemplate = {
      id,
      name,
      hideContactInfo: false,
      layoutId: normalizeLayoutId(data.layoutId),
      sectionOrder: data.sectionOrder ? [...data.sectionOrder] : undefined,
      sectionSpacers: data.sectionSpacers?.map((item) => ({ ...item })),
      content: deepCloneContent(data),
    };

    onChange((current) => ({
      ...current,
      activeTemplateId: id,
      templates: [...current.templates, nextTemplate],
    }));
    onActiveTemplateChange(id);
  };

  const duplicateTemplate = () => {
    if (!template) return;
    const id = createTemplateId(`${template.name} Copy`);
    const copy: ResumeTemplate = {
      ...template,
      id,
      name: `${template.name} Copy`,
      content: deepCloneContent(template.content),
    };

    onChange((current) => ({
      ...current,
      activeTemplateId: id,
      templates: [...current.templates, copy],
    }));
    onActiveTemplateChange(id);
  };

  const deleteTemplate = async () => {
    if (!template || data.templates.length <= 1) return;
    const confirmed = await confirm({
      title: 'Delete resume',
      message: `Delete "${template.name}"? This cannot be undone.`,
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!confirmed) return;

    const nextTemplates = data.templates.filter((item) => item.id !== template.id);
    const nextId = nextTemplates[0].id;
    onChange((current) => ({
      ...current,
      activeTemplateId: nextId,
      templates: nextTemplates,
    }));
    onActiveTemplateChange(nextId);
  };

  if (!template) {
    return null;
  }

  const previewData = assembleTemplateResume(data, template);
  const sectionImports = IMPORT_SECTIONS.filter((section) => section.key !== 'all');

  return (
    <div className="editor-workspace">
      <aside className="editor-workspace-rail no-print space-y-4 rounded border border-[var(--resume-border)] bg-[var(--resume-panel)] p-4 shadow-sm">
        <div>
          <h2 className="text-sm font-semibold text-[var(--resume-text)]">Resumes</h2>
          <p className="mt-1 text-xs text-[var(--resume-muted)]">
            Manage variants for different roles
          </p>
        </div>

        <div className="space-y-2">
          <select
            value={template.id}
            onChange={(event) => onActiveTemplateChange(event.target.value)}
            className="w-full rounded border border-[var(--resume-border)] bg-[var(--resume-panel)] px-2 py-1.5 text-sm text-[var(--resume-text)]"
          >
            {data.templates.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={createTemplate}
              className="rounded bg-[var(--resume-text)] px-2.5 py-1 text-xs text-[var(--resume-paper)] transition-colors hover:opacity-85"
            >
              New
            </button>
            <button
              type="button"
              onClick={duplicateTemplate}
              className="rounded border border-[var(--resume-border)] px-2.5 py-1 text-xs text-[var(--resume-text)] transition-colors hover:bg-[var(--resume-hover)]"
            >
              Duplicate
            </button>
            <button
              type="button"
              onClick={deleteTemplate}
              disabled={data.templates.length <= 1}
              className="ml-auto rounded border border-[var(--resume-danger)] px-2.5 py-1 text-xs text-[var(--resume-danger)] transition-colors hover:bg-[var(--resume-danger-soft)] disabled:opacity-40"
            >
              Delete
            </button>
          </div>
        </div>

        <section className="space-y-3 border-t border-[var(--resume-border)] pt-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--resume-muted)]">
            Details
          </h3>
          <label className="block text-xs font-semibold text-[var(--resume-muted)]">
            Resume name
            <input
              value={template.name}
              onChange={(event) => updateTemplate(template.id, { name: event.target.value })}
              className="mt-1 w-full rounded border border-[var(--resume-border)] bg-transparent px-2 py-1.5 text-sm font-normal text-[var(--resume-text)]"
            />
          </label>
          <label className="block text-xs font-semibold text-[var(--resume-muted)]">
            Target title override
            <input
              value={template.targetTitle ?? ''}
              onChange={(event) =>
                updateTemplate(template.id, { targetTitle: event.target.value })
              }
              placeholder={data.personalInfo.title}
              className="mt-1 w-full rounded border border-[var(--resume-border)] bg-transparent px-2 py-1.5 text-sm font-normal text-[var(--resume-text)]"
            />
          </label>
          <label
            className="flex items-center gap-2 text-sm text-[var(--resume-text)]"
            title="Hide contact information in this resume"
          >
            <input
              type="checkbox"
              checked={template.hideContactInfo}
              onChange={(event) =>
                updateTemplate(template.id, { hideContactInfo: event.target.checked })
              }
            />
            Hide contact info
          </label>
          <div>
            <p className="text-xs font-semibold text-[var(--resume-muted)]">Layout</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {RESUME_LAYOUT_IDS.map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => updateTemplate(template.id, { layoutId: id as ResumeLayoutId })}
                  className={`rounded border px-2.5 py-1 text-xs transition-colors ${
                    normalizeLayoutId(template.layoutId ?? data.layoutId) === id
                      ? 'border-[var(--resume-text)] bg-[var(--resume-text)] text-[var(--resume-paper)]'
                      : 'border-[var(--resume-border)] text-[var(--resume-muted)] hover:bg-[var(--resume-hover)]'
                  }`}
                  title={RESUME_LAYOUTS[id].description}
                >
                  {RESUME_LAYOUTS[id].name}
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="space-y-2 border-t border-[var(--resume-border)] pt-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--resume-muted)]">
            Import from library
          </h3>
          <p className="text-xs text-[var(--resume-muted)]">
            Copy content from the Library workspace into this template. Library edits do not sync
            automatically.
          </p>
          <button
            type="button"
            onClick={() => importFromMain('all')}
            className="w-full rounded border border-[var(--resume-border)] px-3 py-1.5 text-xs font-medium text-[var(--resume-text)] transition-colors hover:bg-[var(--resume-hover)]"
          >
            Import all
          </button>
          <div className="flex flex-wrap gap-1.5">
            {sectionImports.map((section) => (
              <button
                key={section.key}
                type="button"
                onClick={() => importFromMain(section.key)}
                className="rounded border border-[var(--resume-border)] px-2 py-1 text-xs text-[var(--resume-muted)] transition-colors hover:bg-[var(--resume-hover)] hover:text-[var(--resume-text)]"
              >
                {section.label}
              </button>
            ))}
          </div>
        </section>
      </aside>

      <div className="editor-workspace-preview">
        <ResumeFlowDocument
          data={previewData}
          onChange={handleTemplateResumeChange}
          hideContactInfo={template.hideContactInfo}
          showPageGaps
          showShadow
          layoutId={template.layoutId ?? data.layoutId}
        />
      </div>
    </div>
  );
}
