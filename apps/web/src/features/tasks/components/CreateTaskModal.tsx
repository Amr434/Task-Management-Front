import React, { useState, useEffect, useRef } from 'react';
import { X, LayoutGrid, ChevronDown, User, Calendar, Flag, Tag as TagIcon, Paperclip, CornerDownLeft } from 'lucide-react';
import { Project } from '@task/core/features/projects/types';
import { Space } from '@task/core/features/spaces/types';
import { getSpaces } from '@task/core/features/spaces/api';
import { getProjectsBySpace } from '@task/core/features/projects/api';
import { createTask, addTagToTask, assignUserToTask } from '@task/core/features/tasks/api';
import { Priority, PRIORITY_META, Tag, User as UserType } from '@task/core/features/tasks/types';
import { useSpaceStore } from '@task/core/store/useSpaceStore';
import { PriorityMenu, AssigneeMenu, DateMenu, TagMenu, TagPills, AvatarStack, shortDate } from './TaskFieldMenus';
import { useI18n } from '@/contexts/I18nContext';
import { uploadAttachment } from '@/features/attachments/api';
import { RichTextEditor } from './RichTextEditor';
import { toast } from '@/components/ui/Toast';

interface CreateTaskModalProps {
  onClose: () => void;
  projects?: Project[];
  defaultProjectId?: number;
}

type Menu = 'project' | 'assignee' | 'dates' | 'priority' | 'tags' | null;

interface SpaceGroup {
  space: Space;
  projects: Project[];
}

export const CreateTaskModal: React.FC<CreateTaskModalProps> = ({ onClose, projects = [], defaultProjectId }) => {
  const { t } = useI18n();
  const { addTaskLocally } = useSpaceStore();

  const [taskName, setTaskName] = useState('');
  const [description, setDescription] = useState('');
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(
    defaultProjectId ?? (projects.length > 0 ? projects[0].id : null)
  );

  const [priority, setPriority] = useState<Priority | null>(null);
  const [dueDate, setDueDate] = useState<Date | null>(null);
  const [assignees, setAssignees] = useState<UserType[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [attachments, setAttachments] = useState<File[]>([]);

  const [openMenu, setOpenMenu] = useState<Menu>(null);
  const [search, setSearch] = useState('');
  const [groups, setGroups] = useState<SpaceGroup[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Load every space and its projects so the picker can choose project + space.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const spaces = await getSpaces();
        const result: SpaceGroup[] = [];
        for (const space of spaces) {
          const spaceProjects = await getProjectsBySpace(space.id).catch(() => []);
          result.push({ space, projects: spaceProjects });
        }
        if (cancelled) return;
        setGroups(result);
        // Default the selection to the first available project if none chosen yet.
        if (selectedProjectId == null) {
          const first = result.find((g) => g.projects.length > 0)?.projects[0];
          if (first) setSelectedProjectId(first.id);
        }
      } catch (e) {
        console.warn('Failed to load spaces/projects', e instanceof Error ? e.message : String(e));
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Close any open menu on outside click.
  useEffect(() => {
    if (!openMenu) return;
    const onDown = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest('.tm-menu-wrap')) setOpenMenu(null);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [openMenu]);

  const allProjects = groups.flatMap((g) => g.projects);
  const selectedProject =
    allProjects.find((p) => p.id === selectedProjectId) ??
    projects.find((p) => p.id === selectedProjectId) ??
    null;
  // The space the chosen project lives in, shown as "Space / Project".
  const selectedSpace = selectedProject
    ? groups.find((g) => g.projects.some((p) => p.id === selectedProject.id))?.space ?? null
    : null;

  const toggle = (menu: Menu) => setOpenMenu((cur) => (cur === menu ? null : menu));

  const handleCreateTask = async () => {
    if (!taskName.trim()) { toast.error(t.taskNameRequired); return; }
    if (!selectedProjectId) { toast.error(t.selectProjectRequired); return; }

    try {
      setIsSubmitting(true);
      const created = await createTask({
        title: taskName.trim(),
        description,
        projectId: selectedProjectId,
        status: 0, // TO DO
        priority: priority ?? Priority.Low,
        dueDate: dueDate ? dueDate.toISOString() : undefined,
        order: 0,
      });

      // Tasks are created without tags/assignees — attach the selected ones afterwards.
      for (const tag of tags) {
        try { await addTagToTask(created.id, tag.id); } catch (e) {
          console.warn('Failed to attach tag', e instanceof Error ? e.message : String(e));
        }
      }
      for (const u of assignees) {
        try { await assignUserToTask(created.id, u.id); } catch (e) {
          console.warn('Failed to assign user', e instanceof Error ? e.message : String(e));
        }
      }
      for (const file of attachments) {
        try { await uploadAttachment(created.id, file); } catch (e) {
          console.warn('Failed to upload attachment', e instanceof Error ? e.message : String(e));
        }
      }

      addTaskLocally({ ...created, tags, assignees });
      onClose();
    } catch (error) {
      console.error('Failed to create task', error);
      toast.error(t.createTaskFailed);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop task-modal-backdrop" onClick={onClose}>
      <div className="task-modal-content" onClick={(e) => e.stopPropagation()}>
        {/* Header — single "Task" type */}
        <div className="task-modal-header">
          <div className="task-modal-tabs">
            <button className="task-tab active">{t.taskTab}</button>
          </div>
          <div className="task-modal-header-actions">
            <button className="icon-btn" onClick={onClose} title={t.close}><X size={16} /></button>
          </div>
        </div>

        {/* Project / space picker */}
        <div className="task-location-selectors">
          <div className="tm-menu-wrap" style={{ position: 'relative' }}>
            <button
              className={`location-btn project-selector ${selectedProject ? 'chosen' : 'empty'}`}
              onClick={() => toggle('project')}
              aria-haspopup="listbox"
              aria-expanded={openMenu === 'project'}
            >
              {selectedProject ? (
                <>
                  <span
                    className="project-selector-dot"
                    style={{ background: selectedSpace?.color || 'var(--accent-color)' }}
                    aria-hidden
                  />
                  {selectedSpace && <span className="project-selector-space">{selectedSpace.name} /</span>}
                  <span className="project-selector-name">{selectedProject.name}</span>
                </>
              ) : (
                <>
                  <LayoutGrid size={16} />
                  <span className="project-selector-name">{t.selectProject}</span>
                </>
              )}
              <ChevronDown size={16} className="project-selector-chevron" />
            </button>
            {!selectedProject && <span className="project-selector-hint">{t.selectProjectHint}</span>}

            {openMenu === 'project' && (
              <div className="custom-dropdown-menu">
                <div className="dropdown-search-wrapper">
                  <svg className="dropdown-search-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
                  <input
                    type="text"
                    className="dropdown-search-input"
                    placeholder={t.searchPlaceholder}
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    autoFocus
                  />
                </div>

                {groups.length === 0 && <div className="dd-empty">Loading…</div>}

                {groups.map((group) => {
                  const visible = group.projects.filter((p) =>
                    p.name.toLowerCase().includes(search.toLowerCase())
                  );
                  if (visible.length === 0) return null;
                  return (
                    <div className="dropdown-section" key={group.space.id}>
                      <div className="dropdown-space-header">
                        <div className="space-header-icon" style={{ background: group.space.color || '#3e82f7' }}>
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
                        </div>
                        <span>{group.space.name}</span>
                      </div>
                      {visible.map((project) => (
                        <div
                          key={project.id}
                          className={`dropdown-item space-indented ${selectedProjectId === project.id ? 'selected' : ''}`}
                          onClick={() => { setSelectedProjectId(project.id); setOpenMenu(null); setSearch(''); }}
                        >
                          <LayoutGrid size={14} className="item-icon" />
                          <span className="item-name">{project.name}</span>
                          {selectedProjectId === project.id && (
                            <svg className="check-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                          )}
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Task name */}
        <div className="task-name-input-wrapper">
          <input
            type="text"
            className="task-name-input"
            placeholder={t.taskName}
            value={taskName}
            onChange={(e) => setTaskName(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') handleCreateTask(); }}
            autoFocus
          />
        </div>

        {/* Description */}
        <div className="task-desc-input-wrapper">
          <RichTextEditor
            placeholder={t.addDescriptionShort}
            minHeight={80}
            maxHeight={320}
            surface="sidebar"
            value={description}
            onChange={setDescription}
          />
        </div>

        {/* Action toolbar — interactive */}
        <div className="task-action-toolbar">
          <button className="toolbar-btn status-btn">
            <span className="status-dot"></span> {t.statusToDo}
          </button>

          {/* Assignee */}
          <div className="tm-menu-wrap">
            <button className={`toolbar-btn ${assignees.length > 0 ? 'filled' : ''}`} onClick={() => toggle('assignee')}>
              {assignees.length > 0 ? <AvatarStack users={assignees} /> : <User size={14} className="text-secondary" />}
              {assignees.length > 0 ? t.assignedCount.replace('{n}', String(assignees.length)) : t.colAssignee}
            </button>
            {openMenu === 'assignee' && (
              <AssigneeMenu
                projectId={selectedProjectId}
                selected={assignees}
                onToggle={(u) => setAssignees((cur) => cur.some((a) => a.id === u.id) ? cur.filter((a) => a.id !== u.id) : [...cur, u])}
              />
            )}
          </div>

          {/* Due date */}
          <div className="tm-menu-wrap">
            <button className={`toolbar-btn ${dueDate ? 'filled' : ''}`} onClick={() => toggle('dates')}>
              <Calendar size={14} className="text-secondary" /> {dueDate ? shortDate(dueDate) : 'Due date'}
            </button>
            {openMenu === 'dates' && (
              <DateMenu
                value={dueDate}
                onSelect={(d) => { setDueDate(d); setOpenMenu(null); }}
                onClear={() => { setDueDate(null); setOpenMenu(null); }}
              />
            )}
          </div>

          {/* Priority */}
          <div className="tm-menu-wrap">
            <button className={`toolbar-btn ${priority !== null ? 'filled' : ''}`} onClick={() => toggle('priority')}>
              <Flag size={14} style={{ color: priority !== null ? PRIORITY_META[priority].color : undefined }} />
              {priority !== null ? ({3: t.priorityUrgent, 2: t.priorityHigh, 1: t.priorityNormal, 0: t.priorityLow} as Record<number, string>)[priority] : t.colPriority}
            </button>
            {openMenu === 'priority' && (
              <PriorityMenu
                value={priority}
                onSelect={(p) => { setPriority(p); setOpenMenu(null); }}
                onClear={() => { setPriority(null); setOpenMenu(null); }}
              />
            )}
          </div>

          {/* Tags */}
          <div className="tm-menu-wrap">
            <button className={`toolbar-btn ${tags.length ? 'filled' : ''}`} onClick={() => toggle('tags')}>
              <TagIcon size={14} className="text-secondary" />
              {tags.length ? <TagPills tags={tags} max={3} /> : t.colTags}
            </button>
            {openMenu === 'tags' && <TagMenu selected={tags} onChange={setTags} />}
          </div>
        </div>

        {/* Attachments */}
        {attachments.length > 0 && (
          <div className="task-attachments">
            {attachments.map((file, i) => (
              <span key={i} className="attachment-chip">
                <Paperclip size={12} /> {file.name}
                <button onClick={() => setAttachments((prev) => prev.filter((_, idx) => idx !== i))}><X size={12} /></button>
              </span>
            ))}
          </div>
        )}

        {/* Footer */}
        <div className="task-modal-footer">
          <div className="footer-left" />
          <div className="footer-right">
            <input
              type="file"
              multiple
              ref={fileInputRef}
              style={{ display: 'none' }}
              onChange={(e) => {
                if (e.target.files) setAttachments((prev) => [...prev, ...Array.from(e.target.files!)]);
                e.target.value = '';
              }}
            />
            <button className="icon-btn attachment-btn" title={t.addAttachment} onClick={() => fileInputRef.current?.click()}>
              <Paperclip size={16} />
            </button>
            <button className="btn-primary create-btn-main" onClick={handleCreateTask} disabled={isSubmitting}>
              {isSubmitting ? t.creatingTask : <>{t.createTask} <CornerDownLeft size={13} /></>}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
