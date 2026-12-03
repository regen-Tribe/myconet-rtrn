'use client'
import { CircleSeal } from '@/core/components/v4/CircleSeal'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { createClient } from '@/core/lib/supabase/client'
import { useCircles } from '@/core/components/CirclesProvider'
import { PROJECT_KANBAN_COLUMNS } from '@/core/lib/project-status'

// The main board's columns: the Kanban ones, then Paused (v4.33.6), so paused and merged projects can be seen and
// dragged back. Projects only: a task can't be paused, so tasks can't be dropped there.
// Focus mode (Protopia's board review, 28 Nov: "only shows to do, in progress, to review and done instead of all status
// columns"): the columns where work happens. A switch on the board, off by default; the full board stays as it is.
const FOCUS_COLUMNS = ['backlog', 'in_progress', 'review', 'done']
// Done stays the last column, on the far right (v4.127.0: Oscar, "we should be able to see the done column on the far
// right of the ops board"), so Paused sits just before it.
const BOARD_COLUMNS: { key: string; label: string; color: string }[] = [
  ...PROJECT_KANBAN_COLUMNS.filter(c => c.key !== 'done'),
  { key: 'paused', label: 'Paused', color: '#a1a1aa' },
  ...PROJECT_KANBAN_COLUMNS.filter(c => c.key === 'done'),
]
import { canMoveProject, projectEditBlock, type CircleDirectory, type PermissionNotice } from '@/core/lib/ops-permissions'
import { DeliverablesTab } from './DeliverablesTab'
import { UpdatesTab } from './UpdatesTab'
import { CirclesTab } from './CirclesTab'
import { PermissionNoticeModal } from './PermissionNoticeModal'
import { NewTaskModal } from './NewTaskModal'
import { fmtTaskWhen, isTaskOverdue, taskDate } from '@/core/lib/tasks'
import { DraftSwipe } from './DraftSwipe'
import type { Project, Deliverable, ProjectUpdate, SubscriberProfile, AgentSuggestion, PmAction } from './types'
import { ToDecidePanel } from './DecisionList'
import type { DecisionRow } from './lib/decisions'
import { NameTag } from './NameTag'
import { TaskModal, onTaskChange, type TaskPerson, type TaskProjectOption, type TaskTeamOption } from './TaskModal'
import { PriorityPicker } from './Priority'
import { TagPills, tagSuggestions } from './TagPicker'
import { ProjectModal } from './ProjectModal'
import { modLabel } from '@/core/lib/module-label'
import { DESIGN, DESIGN_REVIEW } from '@/core/lib/instance'
import { Button, Chip, ChipRow, Count, PageHeader, InlineIcon, Icon } from '@/core/components/v4'
import { CircleFilter, parseCircleParam, setCircleParam } from '@/core/components/v4/CircleFilter'
import { rememberSectionUrl } from '@/core/lib/section-return'
import './ops-v4.css'

// ─── Types ───────────────────────────────────────────────────────────────────

interface OpsClientProps {
  projects: Project[]
  deliverables: Deliverable[]
  updates: ProjectUpdate[]
  activeCount: number
  deliverableCount: number
  doneCount: number
  atRiskCount: number
  isAdmin: boolean
  userId: string | null
  userRole: string
  leadCircles: string[]
  sprintName: string | null
  projectSubscribers: Record<string, SubscriberProfile[]>
  userProfiles: Record<string, { first_name: string | null; username: string | null }>
  canPropose: boolean
  circleDirectory: CircleDirectory
  initialTab: OpsTab
  /** Meetings per circle this person can read; null when Meetings is off */
  meetingCounts: Record<string, number> | null
  /** ?circle= : the board opens filtered to it (the circles' Project manager buttons) */
  initialCircle: string | null
  pmSuggestions: AgentSuggestion[]
  /** Everything to decide (v4.114.0): drafts and tasks with the project manager's suggestions */
  decisions?: DecisionRow[]
  pmActions: PmAction[]
  /** Open this task's pop-up on arrival (/operations?task=<id>) */
  initialTaskId?: string | null
  /** For the task pop-up */
  people?: TaskPerson[]
  projectOptions?: TaskProjectOption[]
  teams?: TaskTeamOption[]
  /** Ops › Circles: each circle's org-chart unit and its members (v4.35.0) */
  circleUnits?: { id: string; circle: string }[]
  circleMembers?: import('@/modules/m17-org/types').OrgMember[]
  /** Projects (with loose tasks) or every task (v4.38.0) */
  initialView?: 'projects' | 'tasks'
}

type OpsTab = 'board' | 'tasks' | 'updates' | 'circles'

// ─── Stat Card ───────────────────────────────────────────────────────────────

function StatCard({ label, value, delta, valueColor = 'var(--ink)', onClick, active }: {
  label: string; value: string | number; delta: string; valueColor?: string
  onClick?: () => void; active?: boolean
}) {
  if (DESIGN === 'v4') {
    const body = <><small>{label}</small><b style={{ color: valueColor }}>{value}</b><span>{delta}</span></>
    return onClick
      ? <button type="button" className={`v4-stat v4-stat--click${active ? ' on' : ''}`} onClick={onClick} aria-pressed={active}>{body}</button>
      : <div className="v4-stat">{body}</div>
  }
  return (
    <div
      onClick={onClick}
      style={{
        background: active ? 'color-mix(in srgb, #f59e0b 10%, var(--surface))' : 'var(--surface)',
        border: `1px solid ${active ? '#f59e0b' : 'var(--rule)'}`,
        borderRadius: 10, padding: '14px 16px',
        cursor: onClick ? 'pointer' : 'default',
        transition: 'border-color 120ms, background 120ms',
      }}
    >
      <div style={{ fontFamily: 'var(--mono)', fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--ink-3)', marginBottom: 4 }}>
        {label}
      </div>
      <div style={{ fontFamily: 'var(--mono)', fontSize: 26, fontWeight: 700, letterSpacing: '-0.02em', color: valueColor }}>
        {value}
      </div>
      <div style={{ fontSize: 11, color: 'var(--ink-3)', marginTop: 2 }}>{delta}</div>
    </div>
  )
}

// ─── Project Kanban Card ─────────────────────────────────────────────────────

function ProjectKanbanCard({
  project, subtaskCount, doneCount, canMove, subscribers, leadName, teamName,
  onDragStart, onDragEnd, onBlockedDrag, isDragging,
}: {
  project: Project; subtaskCount: number; doneCount: number; canMove: boolean
  /** The circle team it belongs to, if any (v4.37.0) */
  teamName?: string | null
  subscribers: SubscriberProfile[]
  leadName: string | null
  onDragStart?: (id: string) => void; onDragEnd?: () => void; isDragging?: boolean
  /** Called when the user tries to drag a card they can't move. */
  onBlockedDrag?: () => void
}) {
  const circles = useCircles()
  const circleMeta = circles.has(project.circle) ? circles.meta(project.circle) : null
  const accent = circleMeta?.color ?? 'var(--m7)'

  const deadline = project.deadline ? new Date(project.deadline + 'T00:00:00') : null
  const today = new Date(); today.setHours(0, 0, 0, 0)
  const isOverdue = deadline && deadline < today && project.status !== 'done'

  // Format subscriber names: "Oscar · Vaipunu · +3"
  const subNames = subscribers.map(s => s.first_name ?? s.username ?? 'Member')

  return (
    <Link href={`/operations/${project.id}`} style={{ textDecoration: 'none', display: 'block', marginBottom: 8 }}>
      <div
        // Blocked cards stay draggable so the attempt can explain itself
        className="ops-card"
        draggable={canMove || !!onBlockedDrag}
        onDragStart={(e) => {
          if (!canMove) { e.preventDefault(); onBlockedDrag?.(); return }
          e.dataTransfer.effectAllowed = 'move'
          e.dataTransfer.setData('text/plain', project.id)
          onDragStart?.(project.id)
        }}
        onDragEnd={canMove ? () => onDragEnd?.() : undefined}
        title={canMove ? undefined : "You can't move this card — drag it to see why"}
        style={{
          background: 'var(--surface)', border: '1px solid var(--rule)',
          borderLeft: `3px solid ${accent}`, borderRadius: 8,
          padding: '10px 12px', boxShadow: 'var(--shadow-sm)',
          cursor: canMove ? 'grab' : 'pointer',
          opacity: isDragging ? 0.5 : 1,
        }}
      >
        <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 4, color: 'var(--ink)', lineHeight: 1.35 }}>
          {project.title}
        </div>

        {/* Lead name */}
        {leadName && (
          <div style={{ fontSize: 10, color: 'var(--ink-3)', marginBottom: 4, fontFamily: 'var(--mono)' }}>
            Led by <span style={{ color: 'var(--ink-2)', fontWeight: 600 }}>{leadName}</span>
          </div>
        )}

        {circleMeta && (
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 9, fontWeight: 600, color: circleMeta.color, background: `${circleMeta.color}15`, padding: '1px 6px', borderRadius: 20, marginBottom: 5 }}>
            {circleMeta.emoji} {circleMeta.label}
          </div>
        )}
        {teamName && (
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 9, fontWeight: 600, color: 'var(--ink-3)', background: 'var(--bg-2)', padding: '1px 6px', borderRadius: 20, marginBottom: 5, marginLeft: circleMeta ? 4 : 0 }}>
            {teamName}
          </div>
        )}

        {project.description && (
          <p style={{
            fontSize: 11, color: 'var(--ink-3)', margin: '0 0 6px', lineHeight: 1.4,
            display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden',
          }}>
            {project.description}
          </p>
        )}

        {/* Subscriber names */}
        {subNames.length > 0 && (
          <div style={{ fontSize: 10, color: 'var(--ink-3)', marginBottom: 6, lineHeight: 1.4 }}>
            <span style={{ color: 'var(--ink-4)' }}>Watching: </span>
            <span style={{ color: 'var(--ink-2)', fontWeight: 500 }}>
              {subNames.slice(0, 3).join(' · ')}
              {subNames.length > 3 && <span style={{ color: 'var(--ink-4)' }}> · +{subNames.length - 3}</span>}
            </span>
          </div>
        )}

        {/* Footer row: subtasks + deadline */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 4, flexWrap: 'wrap', gap: 4 }}>
          <span style={{ fontFamily: 'var(--mono)', fontSize: 10, color: 'var(--ink-4)' }}>
            {subtaskCount === 0 ? 'no tasks' : `${doneCount}/${subtaskCount} done`}
          </span>
          {deadline && (
            <span style={{
              fontFamily: 'var(--mono)', fontSize: 9, fontWeight: 600,
              color: isOverdue ? '#ef4444' : 'var(--ink-4)',
              background: isOverdue ? '#fef2f2' : 'transparent',
              padding: isOverdue ? '1px 4px' : 0, borderRadius: 4,
            }}>
              {deadline.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
            </span>
          )}
        </div>
      </div>
    </Link>
  )
}

// ─── Task Kanban Card ────────────────────────────────────────────────────────
// A task with no project (v4.34.0): on the main board on its own, tagged with its circle. It opens in its pop-up
// right here on the board.

function TaskKanbanCard({ task, canMove, onOpen, projectTitle, onDragStart, onDragEnd, onBlockedDrag, isDragging, onApproved, onDeclined }: {
  task: Deliverable; canMove: boolean; onOpen: () => void
  /** In the All tasks view: the project it's in */
  projectTitle?: string | null
  /** A draft was approved or declined from its pill */
  onApproved?: () => void; onDeclined?: () => void
  onDragStart?: (id: string) => void; onDragEnd?: () => void; onBlockedDrag?: () => void; isDragging?: boolean
}) {
  const circles = useCircles()
  const meta = task.circle && circles.has(task.circle) ? circles.meta(task.circle) : null
  const late = isTaskOverdue(task.due_date, task.due_time, task.status)
  return (
    <div
      role="button" tabIndex={0} aria-label={task.title}
      onClick={onOpen}
      onKeyDown={e => { if (e.key === 'Enter') onOpen() }}
      style={{ display: 'block', marginBottom: 8 }}
    >
      <div
        className="ops-card"
        draggable={canMove || !!onBlockedDrag}
        onDragStart={(e) => {
          if (!canMove) { e.preventDefault(); onBlockedDrag?.(); return }
          e.dataTransfer.effectAllowed = 'move'
          e.dataTransfer.setData('text/plain', `task:${task.id}`)
          onDragStart?.(`task:${task.id}`)
        }}
        onDragEnd={canMove ? () => onDragEnd?.() : undefined}
        title={canMove ? undefined : "You can't move this card — drag it to see why"}
        style={{
          background: 'var(--surface)', border: '1px solid var(--rule)',
          borderLeft: `3px solid ${meta?.color ?? 'var(--m7)'}`, borderRadius: 8,
          padding: '8px 12px', boxShadow: 'var(--shadow-sm)',
          cursor: canMove ? 'grab' : 'pointer', opacity: isDragging ? 0.5 : 1,
        }}
      >
        <div style={{ fontSize: 12.5, fontWeight: 500, marginBottom: 5, color: 'var(--ink)', lineHeight: 1.35 }}>
          {task.needs_review && <DraftSwipe taskId={task.id} canDecide={canMove} onApproved={onApproved} onDeclined={onDeclined} />}{task.title}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <PriorityPicker taskId={task.id} priority={task.priority} canEdit={canMove} />
          {projectTitle && <span title="Part of task" style={{ fontSize: 9, fontWeight: 600, color: 'var(--ink-3)', background: 'var(--bg-2)', border: '1px solid var(--rule)', padding: '0 6px', borderRadius: 20, maxWidth: 140, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>▣ {projectTitle}</span>}
          {meta && (
            <span style={{ fontSize: 9, fontWeight: 600, color: meta.color, background: `${meta.color}15`, padding: '1px 6px', borderRadius: 20 }}>
              {meta.emoji} {meta.label}
            </span>
          )}
          {task.assignee_username && <span style={{ fontSize: 10, color: 'var(--ink-3)', fontFamily: 'var(--mono)' }}>@{task.assignee_username}</span>}
          {!task.assignee_id && task.assignee_name && <NameTag name={task.assignee_name} style={{ fontSize: 10, color: 'var(--ink-3)', fontFamily: 'var(--mono)' }} />}
          {task.due_date && (
            <span style={{ fontFamily: 'var(--mono)', fontSize: 9, fontWeight: 600, color: late ? '#ef4444' : 'var(--ink-4)', marginLeft: 'auto' }}>
              {fmtTaskWhen(task.due_date, task.due_time)}
            </span>
          )}
        </div>
      </div>
    </div>
  )
}

// ─── v4 cards (Task board, v4.62.0) ──────────────────────────────────────────
// On screen a project is a "task" and its deliverables are its "subtasks" (LEXICON, 20 Nov); a deliverable with no
// project is a task of its own. Same drag rules as the cards above.

type Person = { id?: string | null; name: string }

function initials(name: string) {
  const parts = name.replace(/[^\p{L}\s]/gu, '').trim().split(/\s+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '?'
}

function Avatars({ people, max = 3 }: { people: Person[]; max?: number }) {
  if (!people.length) return null
  return (
    <span className="ops4-avs" title={people.map(p => p.name).join(', ')}>
      {people.slice(0, max).map((p, i) => <span key={(p.id ?? p.name) + i} className="ops4-av">{initials(p.name)}</span>)}
      {people.length > max && <span className="ops4-av ops4-av--more">+{people.length - max}</span>}
    </span>
  )
}

function dragProps(id: string, canMove: boolean, onDragStart?: (id: string) => void, onDragEnd?: () => void, onBlockedDrag?: () => void) {
  return {
    draggable: canMove || !!onBlockedDrag,
    onDragStart: (e: React.DragEvent) => {
      if (!canMove) { e.preventDefault(); onBlockedDrag?.(); return }
      e.dataTransfer.effectAllowed = 'move'
      e.dataTransfer.setData('text/plain', id)
      onDragStart?.(id)
    },
    onDragEnd: canMove ? () => onDragEnd?.() : undefined,
    title: canMove ? undefined : "You can't move this card. Drag it to see why",
  }
}

function V4ProjectCard({ project, subtaskCount, doneCount, canMove, people, watchers, teamName, onOpen, onDragStart, onDragEnd, onBlockedDrag, isDragging }: {
  project: Project; subtaskCount: number; doneCount: number; canMove: boolean
  /** Opens the task's window over the board; a ⌘/Ctrl-click or middle click still opens its full page */
  onOpen?: () => void
  /** The lead first, then whoever has a subtask */
  people: Person[]
  watchers: SubscriberProfile[]
  teamName?: string | null
  onDragStart?: (id: string) => void; onDragEnd?: () => void; onBlockedDrag?: () => void; isDragging?: boolean
}) {
  const circles = useCircles()
  const meta = project.circle && circles.has(project.circle) ? circles.meta(project.circle) : null
  const deadline = project.deadline ? new Date(project.deadline + 'T00:00:00') : null
  const today = new Date(); today.setHours(0, 0, 0, 0)
  const late = !!deadline && deadline < today && project.status !== 'done'
  const pct = subtaskCount ? Math.round((doneCount / subtaskCount) * 100) : 0
  const isIdea = project.status === 'pending'
  const watchNames = watchers.map(s => s.first_name ?? s.username ?? 'Member')
  return (
    <Link href={`/operations/${project.id}`} className="ops4-link"
      onClick={e => { if (!onOpen || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return; e.preventDefault(); onOpen() }}>
      <div className={`ops-card ops4-card${isDragging ? ' is-dragging' : ''}${canMove ? ' can-move' : ''}`} {...dragProps(project.id, canMove, onDragStart, onDragEnd, onBlockedDrag)}>
        <b className="ops4-title">{project.title}</b>
        {(meta || teamName) && (
          <div className="ops4-circ">
            {meta && <CircleSeal slug={project.circle} size={16} />}
            {meta?.label}{teamName ? `${meta ? ' · ' : ''}${teamName}` : ''}
          </div>
        )}
        {!!project.tags?.length && <div className="ops4-tags"><TagPills tags={project.tags} /></div>}
        {!isIdea && subtaskCount > 0 && (
          <div className="ops4-prog" role="img" aria-label={`${doneCount} of ${subtaskCount} subtasks done`}><i style={{ width: `${pct}%` }} /></div>
        )}
        <div className="ops4-foot">
          <small>
            {subtaskCount === 0 ? (isIdea ? 'Task idea' : 'No subtasks yet') : `${doneCount}/${subtaskCount} subtasks`}
            {deadline && <span className={late ? 'ops4-late' : undefined}> · {late ? 'late · ' : ''}{deadline.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>}
            {watchNames.length > 0 && <span className="ops4-watch" title={`Watching: ${watchNames.join(', ')}`}> · {watchNames.length} watching</span>}
          </small>
          <Avatars people={people} />
        </div>
      </div>
    </Link>
  )
}

function V4TaskCard({ task, canMove, onOpen, projectTitle, onDragStart, onDragEnd, onBlockedDrag, isDragging, onApproved, onDeclined }: {
  task: Deliverable; canMove: boolean; onOpen: () => void
  /** In the Subtasks view: the task it belongs to */
  projectTitle?: string | null
  onApproved?: () => void; onDeclined?: () => void
  onDragStart?: (id: string) => void; onDragEnd?: () => void; onBlockedDrag?: () => void; isDragging?: boolean
}) {
  const circles = useCircles()
  const meta = task.circle && circles.has(task.circle) ? circles.meta(task.circle) : null
  const late = isTaskOverdue(task.due_date, task.due_time, task.status)
  const who = task.user_profiles?.first_name ?? task.assignee_username ?? (!task.assignee_id ? task.assignee_name : null) ?? null
  return (
    <div role="button" tabIndex={0} aria-label={task.title} onClick={onOpen} onKeyDown={e => { if (e.key === 'Enter') onOpen() }} className="ops4-link">
      <div className={`ops-card ops4-card ops4-card--task${isDragging ? ' is-dragging' : ''}${canMove ? ' can-move' : ''}`} style={{ ['--c' as string]: meta?.color ?? 'var(--ink-4)' }}
        {...dragProps(`task:${task.id}`, canMove, onDragStart, onDragEnd, onBlockedDrag)}>
        <span className="ops4-kind">{projectTitle ? `Subtask · ${projectTitle}` : 'Task of its own'}</span>
        <b className="ops4-title">
          {task.needs_review && <DraftSwipe taskId={task.id} canDecide={canMove} onApproved={onApproved} onDeclined={onDeclined} />}{task.title}
        </b>
        {!!task.tags?.length && <div className="ops4-tags"><TagPills tags={task.tags} /></div>}
        <div className="ops4-foot">
          <small>
            <PriorityPicker taskId={task.id} priority={task.priority} canEdit={canMove} />
            {meta && !projectTitle ? <>{meta.label}</> : null}
            {task.due_date && <span className={late ? 'ops4-late' : undefined}>{meta && !projectTitle ? ' · ' : ''}{late ? 'late · ' : ''}{fmtTaskWhen(task.due_date, task.due_time)}</span>}
          </small>
          {who && <Avatars people={[{ id: task.assignee_id, name: who }]} />}
        </div>
      </div>
    </div>
  )
}

// ─── Main Component ──────────────────────────────────────────────────────────

export default function OpsClient({
  projects, deliverables: initialDeliverables, updates,
  activeCount, deliverableCount, doneCount, atRiskCount,
  isAdmin, userId, userRole, leadCircles, sprintName,
  projectSubscribers, userProfiles, canPropose, circleDirectory, initialTab, meetingCounts,
  initialCircle, pmSuggestions, pmActions, decisions = [], initialTaskId = null, people = [], projectOptions = [], teams = [],
  circleUnits = [], circleMembers = [], initialView = 'projects',
}: OpsClientProps) {
  const circles = useCircles()
  const router = useRouter()
  // The tab and filters start from the browser's address, not the server's first render: after Back, Next can reuse the
  // page it rendered before the filters were picked, but the address (kept current below) says what was on.
  const sp = useSearchParams()
  const at = {
    tab: sp.get('tab'), circle: sp.get('circle'), view: sp.get('view'), team: sp.get('team'), due: sp.get('due'),
    who: sp.get('who'), role: sp.get('role'), late: sp.get('late') === '1', drafts: sp.get('drafts') === '1',
    focus: sp.get('focus') === '1', tag: sp.get('tag'),
  }
  const [activeTab, setActiveTab] = useState<OpsTab>(() => (['board', 'tasks', 'updates', 'circles'] as const).find(t => t === at.tab) ?? initialTab)
  // Phones opening on the List (design review) waits on Oscar (handoff note, 2026-11-22); the board stays the default.
  const [notice, setNotice] = useState<PermissionNotice | null>(null)
  const [boardProjects, setBoardProjects] = useState<Project[]>(projects)
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [dropTarget, setDropTarget] = useState<string | null>(null)
  // The circle filter: several circles at once ([] = all), kept in the address as ?circle=a,b (v4.68.0)
  const [selectedCircles, setSelectedCircles] = useState<string[]>(() => parseCircleParam(at.circle ?? initialCircle, s => circles.has(s)))
  // The subcircle filter (v4.127.0: Oscar, "to operations page plz add a subcircle filter"): '' is every subcircle.
  // Changing circles drops a subcircle that isn't in them.
  const [selectedTeam, setSelectedTeam] = useState(() => (at.team && teams.some(x => x.id === at.team) ? at.team : ''))
  function pickCircles(next: string[]) {
    setSelectedCircles(next); setCircleParam(next); rememberSectionUrl()
    if (selectedTeam && next.length && !next.includes(teams.find(x => x.id === selectedTeam)?.circle ?? '')) setSelectedTeam('')
  }
  const teamChoices = teams.filter(x => !selectedCircles.length || selectedCircles.includes(x.circle))
  // One circle chosen: new tasks start in it, and the project manager panel shows it (as with the old single filter)
  const selectedCircle = selectedCircles.length === 1 ? selectedCircles[0] : null
  // Who decides the project manager's suggestions for a circle: admins and that circle's leads
  const canDecide = (c: string) => userRole === 'admin' || (userRole === 'circle_lead' && leadCircles.includes(c))
  const pmCounts: Record<string, number> = {}
  for (const sg of pmSuggestions) if (canDecide(sg.circle)) pmCounts[sg.circle] = (pmCounts[sg.circle] ?? 0) + 1
  const [myRole, setMyRole] = useState<'all' | 'lead' | 'member' | 'subscriber'>(() => (['lead', 'member', 'subscriber'] as const).find(r => r === at.role) ?? 'all')
  const [overdueOnly, setOverdueOnly] = useState(at.late)
  // Due within (Oscar: "a button on the operations filters that says due within (drop down) days"): null is any time;
  // 0 is today; N is today up to N days from now
  const [dueWithin, setDueWithin] = useState<number | null>(() => { const n = Number(at.due); return at.due !== null && [0, 3, 7, 14, 30, 90].includes(n) ? n : null })
  // Whose tasks (Oscar: "only see tasks they are tagged with. They can also select another user to see the tasks that
  // user is responsible for"): '' is everyone, otherwise a person's id; their own id reads "Me"
  const [person, setPerson] = useState(at.who ?? '')
  // Design review, phones: the board's filters live in one sheet behind a Filter button (Sonia, 23 Nov)
  const [filtersOpen, setFiltersOpen] = useState(false)
  // The board shows projects (with the tasks that have no project), or every task on its own (v4.38.0, ?view=tasks)
  const [view, setView] = useState<'projects' | 'tasks'>(at.view === 'tasks' ? 'tasks' : at.view === null ? initialView : 'projects')
  function pickView(v: 'projects' | 'tasks') {
    setView(v)
    const url = new URL(window.location.href)
    if (v === 'tasks') url.searchParams.set('view', 'tasks'); else url.searchParams.delete('view')
    // Keep Next's history state (a null state makes Back reload the page)
    window.history.replaceState(window.history.state, '', url.toString())
    rememberSectionUrl()
  }
  const [newTask, setNewTask] = useState(false)
  // Focus mode: only To do · In progress · Review · Done (?focus=1)
  const [focus, setFocus] = useState(at.focus)
  // One tag at a time ('' is every task), ?tag=
  const [tagFilter, setTagFilter] = useState(at.tag ?? '')
  const [draftsOnly, setDraftsOnly] = useState(at.drafts)
  // The tab and filters live in the address too (Oscar: "when a user filters something on operations, and then clicks into
  // a task where a new page opens, if the user presses back, … load the page the same way it was"), as ?circle= and ?view=
  // already did. replaceState: no new history entry per change, so Back still leaves the board.
  useEffect(() => {
    const url = new URL(window.location.href)
    const put = (k: string, v: string | null) => { if (v) url.searchParams.set(k, v); else url.searchParams.delete(k) }
    put('tab', activeTab === 'board' ? null : activeTab)
    put('team', selectedTeam || null)
    put('due', dueWithin === null ? null : String(dueWithin))
    put('who', person || null)
    put('role', myRole === 'all' ? null : myRole)
    put('late', overdueOnly ? '1' : null)
    put('drafts', draftsOnly ? '1' : null)
    put('focus', focus ? '1' : null)
    put('tag', tagFilter || null)
    if (url.toString() !== window.location.href) window.history.replaceState(window.history.state, '', url.toString())
    // … and the way back to the board from a task's page keeps them (the top bar's arrow, "← Operations")
    rememberSectionUrl()
  }, [activeTab, selectedTeam, dueWithin, person, myRole, overdueOnly, draftsOnly, selectedCircles, view, focus, tagFilter])
  const [boardTasks, setBoardTasks] = useState<Deliverable[]>(initialDeliverables)
  // Fresh rows from the server (router.refresh() after a save anywhere on the page) replace the board's copy, so a card
  // moves even when the change was made outside the board: the Drafts panel's task window, the List, another tab
  // (Protopia board review, 28 Nov: "when we change status in task popup window it doesnt move it immediately")
  const [seenRows, setSeenRows] = useState({ deliverables: initialDeliverables, projects })
  if (seenRows.deliverables !== initialDeliverables || seenRows.projects !== projects) {
    setSeenRows({ deliverables: initialDeliverables, projects })
    setBoardTasks(initialDeliverables)
    setBoardProjects(projects)
  }
  // A task saved or deleted in any task window on this page (TaskModal tells the page), at once
  useEffect(() => onTaskChange(change => {
    if (change.kind === 'deleted') setBoardTasks(prev => prev.filter(x => x.id !== change.id))
    else setBoardTasks(prev => prev.some(x => x.id === change.task.id) ? prev.map(x => (x.id === change.task.id ? { ...x, ...change.task } : x)) : [...prev, change.task])
  }), [])
  const draftCount = boardTasks.filter(d => d.needs_review).length
  const projectsById = new Map(boardProjects.map(p => [p.id, p]))
  // Who may change a task: its project's leads, or for a task with no project the same rule by its circle
  // (core/lib/ops-permissions.ts; the database checks it again)
  const taskRef = (t: Deliverable) => (t.project_id && projectsById.get(t.project_id)) || { circle: t.circle ?? null, created_by: t.created_by ?? null, lead_user_id: null }
  const canEditTask = (t: Deliverable) => canMoveProject(taskRef(t), userId, userRole, leadCircles, circles)

  // The task pop-up, on the board (a task with no project; /ops?task=<id> opens it too)
  const [openTask, setOpenTask] = useState<Deliverable | null>(() => (initialTaskId ? initialDeliverables.find(d => d.id === initialTaskId) ?? null : null))
  // A bigger task's window (Protopia's board review: a pop-up first, then Open full page)
  const [openProject, setOpenProject] = useState<Project | null>(null)
  const openProjectLive = openProject ? boardProjects.find(p => p.id === openProject.id) ?? openProject : null
  function closeTask() {
    setOpenTask(null)
    // Leave the board's address as it was, without ?task=
    const url = new URL(window.location.href)
    if (url.searchParams.has('task')) { url.searchParams.delete('task'); window.history.replaceState(window.history.state, '', url.toString()) }
  }

  async function moveTask(taskId: string, newStatus: string) {
    const t = boardTasks.find(x => x.id === taskId)
    // Tasks have no Ideas column
    // A task can be an Idea (v4.122.0) or Later (v4.123.0); it still can't be paused
    if (!t || t.status === newStatus || newStatus === 'paused') return
    const p = taskRef(t)
    const block = projectEditBlock(p, userId, userRole, leadCircles, circles)
    if (block) { setNotice(block); return }
    // Moving a draft confirms it (the database does it too: edit_confirms_draft)
    setBoardTasks(prev => prev.map(x => x.id === taskId ? { ...x, status: newStatus, needs_review: false } : x))
    const supabase = createClient()
    const { data, error } = await supabase.from('deliverables').update({ status: newStatus }).eq('id', taskId).select('id')
    if (error || !data?.length) {
      setBoardTasks(prev => prev.map(x => x.id === taskId ? { ...x, status: t.status, needs_review: t.needs_review } : x))
      setNotice({
        title: "That move didn't save",
        message: error?.message ?? 'The database didn’t allow this change for your account. Ask a lead of this circle or an admin to move it.',
        circle: circles.has(t.circle ?? p.circle) ? (t.circle ?? p.circle ?? null) : null,
      })
    } else {
      router.refresh()
    }
  }

  async function moveProject(projectId: string, newStatus: string) {
    const p = boardProjects.find(x => x.id === projectId)
    if (!p || p.status === newStatus) return
    const block = projectEditBlock(p, userId, userRole, leadCircles, circles)
    if (block) { setNotice(block); return }
    setBoardProjects(prev => prev.map(x => x.id === projectId ? { ...x, status: newStatus } : x))
    const supabase = createClient()
    // RLS rejects silently (0 rows, no error), so ask for the row back to tell
    const { data, error } = await supabase.from('projects').update({ status: newStatus }).eq('id', projectId).select('id')
    if (error || !data?.length) {
      setBoardProjects(prev => prev.map(x => x.id === projectId ? { ...x, status: p.status } : x))
      setNotice({
        title: "That move didn't save",
        message: error?.message ?? 'The database didn’t allow this change for your account. Ask a lead of this circle or an admin to move it.',
        circle: circles.has(p.circle) ? p.circle : null,
      })
    } else {
      router.refresh()
    }
  }

  const sprintLabel = sprintName ?? 'Operations'
  const onTrackCount = boardTasks.filter(d => d.status === 'in_progress').length
  const totalProjects = boardProjects.filter(p => !p.is_chores && ['backlog', 'in_progress', 'review'].includes(p.status)).length

  const subtasksByProject = new Map<string, { total: number; done: number }>()
  for (const d of boardTasks) {
    if (!d.project_id) continue
    const e = subtasksByProject.get(d.project_id) ?? { total: 0, done: 0 }
    e.total += 1
    if (d.status === 'done') e.done += 1
    subtasksByProject.set(d.project_id, e)
  }

  const overdueToday = new Date(); overdueToday.setHours(0, 0, 0, 0)
  const overdueProjectIds = new Set(
    boardTasks
      .filter(d => d.project_id && d.due_date && !['done', 'review'].includes(d.status) && taskDate(d.due_date) < overdueToday)
      .map(d => d.project_id as string)
  )

  const myAssignedProjectIds = new Set(
    userId ? boardTasks.filter(d => d.assignee_id === userId && d.project_id).map(d => d.project_id as string) : []
  )
  const mySubscribedProjectIds = new Set(
    userId ? Object.entries(projectSubscribers).filter(([, subs]) => subs.some(s => s.user_id === userId)).map(([id]) => id) : []
  )
  const myInvolvedProjectIds = new Set([
    ...myAssignedProjectIds, ...mySubscribedProjectIds,
    ...(userId ? boardProjects.filter(p => p.lead_user_id === userId || p.created_by === userId).map(p => p.id) : []),
  ])

  // Due within: from today to the end of the last day in the range
  const dueEnd = dueWithin === null ? null : (() => { const d = new Date(overdueToday); d.setDate(d.getDate() + dueWithin); d.setHours(23, 59, 59, 999); return d })()
  const dueInRange = (due: string | null | undefined, time?: string | null) => {
    if (!dueEnd || !due) return false
    const d = taskDate(due, time)
    return d >= overdueToday && d <= dueEnd
  }
  // A task card (project) counts when its own deadline or one of its open subtasks is due in the range
  const dueProjectIds = new Set(dueEnd ? boardTasks.filter(d => d.project_id && d.status !== 'done' && dueInRange(d.due_date, d.due_time)).map(d => d.project_id as string) : [])

  // A task card (project) counts for a person when they lead it or one of its subtasks is theirs
  const personProjectIds = new Set(person ? boardTasks.filter(d => d.project_id && d.assignee_id === person).map(d => d.project_id as string) : [])

  // Tags in use on the board, to filter by and to pick from in the task window
  const tagOptions = tagSuggestions([...boardProjects, ...boardTasks])
  const usedTags = tagOptions.filter(t => [...boardProjects, ...boardTasks].some(r => r.tags?.some(x => x.toLowerCase() === t.toLowerCase())))
  const hasTag = (tags: string[] | null | undefined) => !tagFilter || !!tags?.some(x => x.toLowerCase() === tagFilter.toLowerCase())

  const filteredProjects = boardProjects.filter(p => {
    if (view === 'tasks' || p.is_chores) return false
    if (!hasTag(p.tags)) return false
    if (person && p.lead_user_id !== person && !personProjectIds.has(p.id)) return false
    if (overdueOnly && !overdueProjectIds.has(p.id)) return false
    if (dueEnd && !dueProjectIds.has(p.id) && !dueInRange(p.deadline)) return false
    if (selectedCircles.length && !(p.circle && selectedCircles.includes(p.circle))) return false
    if (selectedTeam && p.team_id !== selectedTeam) return false
    // I lead means the same in both views (Oscar asked what it showed: in Tasks it skipped the circles you lead): everything
    // in a circle you lead, and any task you lead or created; an admin leads every circle
    if (myRole === 'lead') return userRole === 'admin' || (!!p.circle && leadCircles.includes(p.circle)) || p.lead_user_id === userId || p.created_by === userId
    if (myRole === 'member') return myAssignedProjectIds.has(p.id)
    if (myRole === 'subscriber') return mySubscribedProjectIds.has(p.id)
    return true
  })

  // The circle filter's list: how many cards each circle has in this view, and the viewer's own circles first
  const circleCount = (c: string) => view === 'tasks'
    ? boardTasks.filter(t => (t.circle ?? (t.project_id ? projectsById.get(t.project_id)?.circle : null)) === c).length
    : boardProjects.filter(p => !p.is_chores && p.circle === c).length + boardTasks.filter(t => !t.project_id && t.circle === c).length
  const myUnitIds = new Set(circleMembers.filter(m => m.user_id === userId).map(m => m.unit_id))
  const myCircles = [...new Set([...leadCircles, ...circleUnits.filter(u => myUnitIds.has(u.id) && u.circle).map(u => u.circle as string)])]

  // Projects view: tasks with no project are cards of their own, a project's tasks are inside its card.
  // Tasks view: every task is a card, tagged with its project
  const filteredTasks = boardTasks.filter(t => {
    if (t.project_id && view === 'projects') return false
    if (!hasTag(t.tags)) return false
    const p = t.project_id ? projectsById.get(t.project_id) : null
    const circle = t.circle ?? p?.circle ?? null
    if (overdueOnly && !isTaskOverdue(t.due_date, t.due_time, t.status)) return false
    if (dueEnd && !dueInRange(t.due_date, t.due_time)) return false
    if (person && t.assignee_id !== person) return false
    if (selectedCircles.length && !(circle && selectedCircles.includes(circle))) return false
    // A subtask counts for the subcircle it's given to, or its task's
    if (selectedTeam && (t.team_id ?? p?.team_id ?? null) !== selectedTeam) return false
    if (myRole === 'lead') return userRole === 'admin' || (!!circle && leadCircles.includes(circle)) || (!!p && (p.lead_user_id === userId || p.created_by === userId))
    if (myRole === 'member') return t.assignee_id === userId
    if (myRole === 'subscriber') return !!p && mySubscribedProjectIds.has(p.id)
    return true
  })
  // Tasks have no Ideas or Paused column
  const columns = (view === 'tasks' ? BOARD_COLUMNS.filter(c => c.key !== 'paused') : BOARD_COLUMNS)
    .filter(c => !focus || FOCUS_COLUMNS.includes(c.key))

  const grouped = Object.fromEntries(
    BOARD_COLUMNS.map(col => [col.key, filteredProjects.filter(p => p.status === col.key)])
  )
  const groupedTasks = Object.fromEntries(
    BOARD_COLUMNS.map(col => [col.key, filteredTasks.filter(t => t.status === col.key)])
  )

  function tabStyle(tab: typeof activeTab): React.CSSProperties {
    const isActive = activeTab === tab
    return {
      fontSize: 13, fontWeight: isActive ? 600 : 400,
      color: isActive ? 'var(--ink)' : 'var(--ink-3)',
      padding: '8px 14px', background: 'none', border: 'none',
      borderBottom: isActive ? '2px solid var(--m7)' : '2px solid transparent',
      cursor: 'pointer', marginBottom: -1, transition: 'color 120ms', outline: 'none',
    }
  }

  return (
    <div className={DESIGN === 'v4' ? 'v4-page v4-page--wide v4-ops' : undefined} style={DESIGN === 'v4' ? undefined : { padding: '26px 32px 60px' }}>

{DESIGN === 'v4' ? (
        <PageHeader eyebrow={sprintName ? `Working together · ${sprintName}` : 'Working together'} title={DESIGN_REVIEW ? 'Operations' : 'Task board'}
          subtitle={<><b>{activeCount} task{activeCount !== 1 ? 's' : ''} on the go</b> · {deliverableCount - doneCount} open subtask{deliverableCount - doneCount !== 1 ? 's' : ''} · {doneCount} done</>}
          actions={<>
            {/* One button (Oscar: "it should just be one button of new task"): the task window, empty, over the board */}
            {isAdmin && <Button variant={DESIGN_REVIEW ? 'primary' : 'next'} icon="plus" onClick={() => setNewTask(true)}>New task</Button>}
            {canPropose && !isAdmin && <Button variant={DESIGN_REVIEW ? 'primary' : 'next'} href="/operations/new">Suggest a task</Button>}
            {/* Read-only before joining, and saying how that changes (decisions #73, #79) */}
            {DESIGN_REVIEW && !canPropose && !isAdmin && <Button variant="quiet" href={userId ? '/join' : '/auth/signup'}>{userId ? 'Suggest tasks once you’ve joined · Start joining' : 'Create account to help'}</Button>}
          </>} />
) : (<>
      {/* ── Page Head ─────────────────────────────────────────────────── */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 24, gap: 16, flexWrap: 'wrap' }}>
        <div>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'color-mix(in srgb, var(--m7) 10%, var(--surface))', color: 'var(--m7)', fontSize: 11, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', padding: '3px 10px', borderRadius: 20, marginBottom: 10 }}>
            {modLabel('07', 'Operations', 'Module')}
          </div>
          <h1 style={{ fontFamily: 'var(--display)', fontSize: 28, fontWeight: 700, color: 'var(--ink)', lineHeight: 1.1, margin: '0 0 8px' }}>
            {sprintLabel}
          </h1>
          <p style={{ fontSize: 13, color: 'var(--ink-3)', margin: 0 }}>
            {activeCount} active · {deliverableCount} task{deliverableCount !== 1 ? 's' : ''} · {doneCount} done
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          {/* Propose project — visible to joining+ non-admins */}
          {canPropose && !isAdmin && (
            <Link href="/operations/new" style={{
              fontSize: 13, fontWeight: 500, color: 'var(--ink-2)',
              background: 'var(--surface)', border: '1px solid var(--rule)',
              borderRadius: 8, padding: '8px 16px', cursor: 'pointer',
              textDecoration: 'none', whiteSpace: 'nowrap', display: 'inline-block',
            }}>
              + Suggest a project
            </Link>
          )}
          {/* One-off task for a circle — the same people who can add tasks */}
          {isAdmin && (
            <button onClick={() => setNewTask(true)} style={{
              fontSize: 13, fontWeight: 600, color: 'var(--m7)', background: 'var(--surface)',
              border: '1px solid color-mix(in srgb, var(--m7) 40%, var(--rule))', borderRadius: 8, padding: '8px 16px',
              cursor: 'pointer', whiteSpace: 'nowrap',
            }}>
              + Task
            </button>
          )}
          {/* Create project — visible to ops admins */}
          {isAdmin && (
            <Link href="/operations/new" style={{
              fontSize: 13, fontWeight: 600, color: '#fff', background: 'var(--m7)',
              border: 'none', borderRadius: 8, padding: '8px 16px',
              cursor: 'pointer', textDecoration: 'none', whiteSpace: 'nowrap', display: 'inline-block',
            }}>
              + Project
            </Link>
          )}
        </div>
      </div>
</>)}

      {/* ── Stat Cards (v4: the summary line in the header, Late and Drafts as chips) ── */}
      {DESIGN !== 'v4' && <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: 10, marginBottom: 18 }}>
        <StatCard label="Active" value={activeCount} delta={`+${activeCount} this sprint`} />
        <StatCard label="Tasks" value={deliverableCount} delta={`${doneCount} done · ${deliverableCount - doneCount} to go`} />
        <StatCard label="On track" value={onTrackCount} valueColor="var(--m5)" delta="across active tasks" />
        <StatCard
          label="At risk" value={atRiskCount}
          valueColor={atRiskCount > 0 ? '#f59e0b' : 'var(--ink)'}
          delta={atRiskCount === 0 ? 'no late items' : `${atRiskCount} overdue · click to filter`}
          active={overdueOnly}
          onClick={atRiskCount > 0 ? () => { setOverdueOnly(v => !v); setActiveTab('board') } : undefined}
        />
        <StatCard label="Tasks" value={totalProjects} delta={`${totalProjects} total`} />
        {draftCount > 0 && (
          <StatCard
            label="Drafts" value={draftCount} valueColor="#b45309"
            delta="tasks to confirm · click to see" active={activeTab === 'tasks' && draftsOnly}
            onClick={() => { setDraftsOnly(true); setActiveTab('tasks') }}
          />
        )}
      </div>}

{DESIGN_REVIEW ? (
        <div className="ops5-toolbar">
          {/* Design review: one row. What the page shows (views) on the left; the lists that need someone on the right */}
          <span className="v4-seg" role="group" aria-label="View">
            <button type="button" aria-pressed={activeTab === 'board'} className={activeTab === 'board' ? 'on' : ''} onClick={() => setActiveTab('board')}><Icon name="board" size={16} />Board</button>
            <button type="button" aria-pressed={activeTab === 'tasks' && !draftsOnly} className={activeTab === 'tasks' && !draftsOnly ? 'on' : ''} onClick={() => { setDraftsOnly(false); setActiveTab('tasks') }}><Icon name="tasks" size={16} />List</button>
            <button type="button" aria-pressed={activeTab === 'updates'} className={activeTab === 'updates' ? 'on' : ''} onClick={() => setActiveTab('updates')}><Icon name="chat" size={16} />Updates</button>
            <button type="button" aria-pressed={activeTab === 'circles'} className={activeTab === 'circles' ? 'on' : ''} onClick={() => setActiveTab('circles')}><Icon name="circles" size={16} />Circles</button>
          </span>
          <span className="ops4-spacer" />
          {activeTab === 'board' && (
            <button type="button" className={`ops5-need ops5-focus${focus ? ' on' : ''}`} aria-pressed={focus} onClick={() => setFocus(f => !f)}
              title="Only To do, In progress, Review and Done">
              <Icon name="target" size={16} />Focus{focus && <InlineIcon name="x" label="Show every column" />}
            </button>
          )}
          {activeTab === 'board' && (
            <button type="button" className="ops5-filterbtn" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(true)}>
              <Icon name="filter" size={16} />Filter
              {(() => { const n = (view === 'tasks' ? 1 : 0) + (selectedCircles.length ? 1 : 0) + (selectedTeam ? 1 : 0) + (dueWithin !== null ? 1 : 0) + (person ? 1 : 0) + (overdueOnly ? 1 : 0) + (myRole !== 'all' ? 1 : 0) + (tagFilter ? 1 : 0); return n > 0 ? <Count n={n} label={`${n} filters on`} /> : null })()}
            </button>
          )}
          {/* Drafts to confirm lives in one place, the yellow panel below the toolbar (decision #48) */}
          {/* Later is a board column since v4.123.0 (Oscar), so no Ideas for later button here */}
        </div>
) : DESIGN === 'v4' ? (
        <ChipRow>
          {/* One row for what the page shows: the board of tasks, the board of every subtask, the list, … */}
          <Chip on={activeTab === 'board' && view === 'projects'} onClick={() => { setActiveTab('board'); pickView('projects') }}>Tasks</Chip>
          <Chip on={activeTab === 'board' && view === 'tasks'} onClick={() => { setActiveTab('board'); pickView('tasks') }}>All subtasks</Chip>
          <Chip on={activeTab === 'tasks'} onClick={() => setActiveTab('tasks')}>List</Chip>
          <Chip on={activeTab === 'updates'} onClick={() => setActiveTab('updates')}>Updates</Chip>
          <Chip on={activeTab === 'circles'} onClick={() => setActiveTab('circles')}>Circles</Chip>
          {draftCount > 0 && (
            <Chip on={activeTab === 'tasks' && draftsOnly} count={draftCount} onClick={() => { setDraftsOnly(true); setActiveTab('tasks') }}>Drafts to confirm</Chip>
          )}
        </ChipRow>
) : (<>
      {/* ── Tab Row ───────────────────────────────────────────────────── */}
      <div style={{ display: 'flex', gap: 2, borderBottom: '1px solid var(--rule)', marginBottom: 18 }}>
        <button onClick={() => setActiveTab('board')} style={tabStyle('board')}>Board</button>
        <button onClick={() => setActiveTab('tasks')} style={tabStyle('tasks')}>Tasks</button>
        <button onClick={() => setActiveTab('updates')} style={tabStyle('updates')}>Updates</button>
        <button onClick={() => setActiveTab('circles')} style={tabStyle('circles')}>Circles</button>
      </div>
</>)}

      {/* ── Board ─────────────────────────────────────────────────────── */}
      {activeTab === 'board' && (
        <>
          {/* Overdue filter banner */}
          {overdueOnly && DESIGN !== 'v4' && (
            <div style={{
              display: 'flex', alignItems: 'center', gap: 10,
              background: 'color-mix(in srgb, #f59e0b 10%, var(--surface))',
              border: '1px solid #f59e0b', borderRadius: 8,
              padding: '8px 14px', marginBottom: 12,
            }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: '#b45309' }}><InlineIcon name="alert" />Showing only tasks with late subtasks</span>
              <button
                onClick={() => setOverdueOnly(false)}
                style={{ marginLeft: 'auto', fontSize: 11, fontWeight: 600, color: '#b45309', background: 'none', border: 'none', cursor: 'pointer', padding: '2px 6px' }}
              >
                Clear filter <InlineIcon name="x" />
              </button>
            </div>
          )}
{DESIGN === 'v4' ? (
          <>
          {DESIGN_REVIEW && filtersOpen && <div className="ops5-backdrop" onClick={() => setFiltersOpen(false)} aria-hidden="true" />}
          <div className={`v4-opsfilters ops4-filters${DESIGN_REVIEW ? ' ops5-sheet' : ''}${filtersOpen ? ' ops5-sheet--open' : ''}`} role={DESIGN_REVIEW && filtersOpen ? 'dialog' : undefined} aria-label={DESIGN_REVIEW ? 'Filter the board' : undefined}>
            {DESIGN_REVIEW && <div className="ops5-sheet__head"><b>Filter the board</b><button type="button" className="v4-btn v4-btn--primary v4-btn--sm" onClick={() => setFiltersOpen(false)}>Done</button></div>}
            {DESIGN_REVIEW && (
              <span className="v4-seg ops5-cards" role="group" aria-label="Cards on the board">
                <button type="button" aria-pressed={view === 'projects'} className={view === 'projects' ? 'on' : ''} onClick={() => pickView('projects')}>Tasks</button>
                <button type="button" aria-pressed={view === 'tasks'} className={view === 'tasks' ? 'on' : ''} onClick={() => pickView('tasks')}>All subtasks</button>
              </span>
            )}
            <CircleFilter
              options={circles.slugs.map(c => ({ slug: c, label: circles.meta(c).label, color: circles.meta(c).color, count: circleCount(c) }))}
              value={selectedCircles} onChange={pickCircles} mine={myCircles}
            />
            {teamChoices.length > 0 && (
              <select className="v4-select ops4-teamfilter" value={selectedTeam} onChange={e => setSelectedTeam(e.target.value)} aria-label="Subcircle">
                <option value="">All subcircles</option>
                {selectedCircles.length === 1
                  ? teamChoices.map(x => <option key={x.id} value={x.id}>{x.name}</option>)
                  : circles.slugs.filter(c => teamChoices.some(x => x.circle === c)).map(c => (
                    <optgroup key={c} label={circles.meta(c).label}>
                      {teamChoices.filter(x => x.circle === c).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
                    </optgroup>
                  ))}
              </select>
            )}
            <select className="v4-select ops4-teamfilter" value={dueWithin ?? ''} onChange={e => setDueWithin(e.target.value === '' ? null : Number(e.target.value))} aria-label="Due within">
              <option value="">Due: any time</option>
              <option value="0">Due today</option>
              {[3, 7, 14, 30, 90].map(n => <option key={n} value={n}>Due within {n} days</option>)}
            </select>
            {/* Signed in only: visitors don't see who a task is assigned to (decision #73) */}
            {userId && (
              <select className="v4-select ops4-teamfilter" value={person} onChange={e => setPerson(e.target.value)} aria-label="Whose tasks">
                <option value="">Everyone’s tasks</option>
                <option value={userId}>My tasks</option>
                {people.length > 0 && (
                  <optgroup label="Someone else’s">
                    {people.filter(x => x.id !== userId).sort((a, b) => a.name.localeCompare(b.name)).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
                  </optgroup>
                )}
              </select>
            )}
            {(usedTags.length > 0 || tagFilter) && (
              <select className="v4-select ops4-teamfilter" value={tagFilter} onChange={e => setTagFilter(e.target.value)} aria-label="Tag">
                <option value="">All tags</option>
                {[...new Set([...usedTags, ...(tagFilter ? [tagFilter] : [])])].map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            )}
            {!DESIGN_REVIEW && (
              <button type="button" aria-pressed={focus} className={`v4-chip${focus ? ' v4-chip--on' : ''}`} onClick={() => setFocus(f => !f)} title="Only To do, In progress, Review and Done">
                Focus{focus && <> <InlineIcon name="x" label="Show every column" /></>}
              </button>
            )}
            {atRiskCount > 0 && (
              <button type="button" aria-pressed={overdueOnly} className={`v4-chip ops4-latechip${overdueOnly ? ' v4-chip--on' : ''}`} onClick={() => setOverdueOnly(v => !v)}>
                {DESIGN_REVIEW && <Icon name="alert" size={14} />}{atRiskCount} late{overdueOnly && <> <InlineIcon name="x" label="Clear" /></>}
              </button>
            )}
            <span className="ops4-spacer" />
            {/* Everything · I lead · I'm in · I watch: from joining member (decision #73) */}
            {userId && (!DESIGN_REVIEW || canPropose) && (
              <span className="v4-seg" role="group" aria-label="My role">
                {(['all', 'lead', 'member', 'subscriber'] as const).map(r => (
                  <button key={r} type="button" aria-pressed={myRole === r} className={myRole === r ? 'on' : ''} onClick={() => setMyRole(r)}>
                    {({ all: 'Everything', lead: 'I lead', member: 'I’m in', subscriber: 'I watch' } as const)[r]}
                  </button>
                ))}
              </span>
            )}
          </div>
          </>
) : (<>
          {/* Filters */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
            {/* What the board shows: projects (and tasks with no project yet), or every task */}
            <div role="tablist" aria-label="Board view" style={{ display: 'inline-flex', alignSelf: 'flex-start', background: 'var(--bg-2)', border: '1px solid var(--rule)', borderRadius: 9, padding: 2, gap: 2 }}>
              {([['projects', 'Tasks'], ['tasks', 'All subtasks']] as const).map(([v, label]) => (
                <button key={v} role="tab" aria-selected={view === v} onClick={() => pickView(v)} style={{
                  fontSize: 12, fontWeight: 600, padding: '5px 12px', borderRadius: 7, border: 'none', cursor: 'pointer',
                  background: view === v ? 'var(--surface)' : 'transparent', color: view === v ? 'var(--ink)' : 'var(--ink-3)',
                  boxShadow: view === v ? '0 1px 2px rgba(0,0,0,.08)' : 'none',
                }}>{label}</button>
              ))}
            </div>
            {/* Circle filter */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--ink-4)', textTransform: 'uppercase', letterSpacing: '0.07em', fontFamily: 'var(--mono)', marginRight: 2 }}>Circle</span>
              {[null, ...circles.slugs].map(circle => {
                const meta = circle ? circles.meta(circle) : null
                const isActive = selectedCircle === circle
                return (
                  <button
                    key={circle ?? 'all'}
                    onClick={() => pickCircles(circle ? [circle] : [])}
                    style={{
                      fontSize: 11, fontWeight: isActive ? 700 : 400,
                      color: isActive ? (meta?.color ?? 'var(--m7)') : 'var(--ink-3)',
                      background: isActive ? (meta ? `${meta.color}18` : 'color-mix(in srgb, var(--m7) 12%, var(--surface))') : 'var(--bg-2)',
                      border: `1px solid ${isActive ? (meta?.color ?? 'var(--m7)') : 'var(--rule)'}`,
                      borderRadius: 20, padding: '3px 10px', cursor: 'pointer', outline: 'none',
                      transition: 'all 120ms',
                    }}
                  >
                    {meta ? `${meta.emoji} ${meta.label}` : 'All'}
                  </button>
                )
              })}
            </div>

            {/* My role filter — only when logged in */}
            {userId && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--ink-4)', textTransform: 'uppercase', letterSpacing: '0.07em', fontFamily: 'var(--mono)', marginRight: 2 }}>My role</span>
                {(['all', 'lead', 'member', 'subscriber'] as const).map(role => {
                  const isActive = myRole === role
                  const labels: Record<typeof role, string> = { all: 'All', lead: 'Lead', member: 'Member', subscriber: 'Watching' }
                  return (
                    <button
                      key={role}
                      onClick={() => setMyRole(role)}
                      style={{
                        fontSize: 11, fontWeight: isActive ? 700 : 400,
                        color: isActive ? 'var(--m7)' : 'var(--ink-3)',
                        background: isActive ? 'color-mix(in srgb, var(--m7) 12%, var(--surface))' : 'var(--bg-2)',
                        border: `1px solid ${isActive ? 'var(--m7)' : 'var(--rule)'}`,
                        borderRadius: 20, padding: '3px 10px', cursor: 'pointer', outline: 'none',
                        transition: 'all 120ms',
                      }}
                    >
                      {labels[role]}
                    </button>
                  )
                })}
              </div>
            )}
          </div>
</>)}

        {(!DESIGN_REVIEW || decisions.some(r => r.can_decide || r.can_edit) || pmActions.some(a => canDecide(a.circle))) && (
          <ToDecidePanel rows={decisions} actions={pmActions} options={{ people, projectOptions, teams }} canDecide={canDecide} circle={selectedCircles} />
        )}
        <div className={DESIGN === 'v4' ? `ops4-board${focus ? ' ops4-board--focus' : ''}` : undefined} style={DESIGN === 'v4' ? undefined : { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
          {columns.map(col => {
            const cards = grouped[col.key] ?? []
            const taskCards = groupedTasks[col.key] ?? []
            const isTarget = dropTarget === col.key
            return (
              <div
                key={col.key}
                onDragOver={(e) => {
                  if (!draggingId) return
                  if (col.key === 'paused' && draggingId.startsWith('task:')) return
                  e.preventDefault()
                  e.dataTransfer.dropEffect = 'move'
                  if (dropTarget !== col.key) setDropTarget(col.key)
                }}
                className="ops-col"
                onDragLeave={(e) => { if (e.currentTarget === e.target) setDropTarget(null) }}
                onDrop={(e) => {
                  e.preventDefault()
                  const id = e.dataTransfer.getData('text/plain')
                  if (id.startsWith('task:')) { if (col.key !== 'paused') moveTask(id.slice(5), col.key) }
                  else if (id) moveProject(id, col.key)
                  setDropTarget(null); setDraggingId(null)
                }}
                style={{
                  background: isTarget ? `${col.color}10` : 'var(--bg-2)',
                  borderRadius: 10, padding: 10,
                  border: isTarget ? `1px dashed ${col.color}` : '1px solid transparent',
                  transition: 'background 120ms, border-color 120ms',
                }}
              >
                <div className="ops4-colhead" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--ink)' }}>{col.label}{DESIGN === 'v4' && !DESIGN_REVIEW && col.key === 'paused' && <small className="ops4-colnote"> · not for a task of its own</small>}{DESIGN_REVIEW && col.key === 'paused' && <span className="ops5-hint" title="For tasks with subtasks. A task of its own can't be paused." aria-label="For tasks with subtasks. A task of its own can't be paused."><Icon name="info" size={14} /></span>}</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontFamily: 'var(--mono)', fontSize: 10, color: 'var(--ink-3)' }}>{cards.length + taskCards.length}</span>
                    <div style={{ width: 6, height: 6, borderRadius: '50%', background: col.color }} />
                  </div>
                </div>

                {cards.length + taskCards.length === 0 ? (
                  <div className="ops4-empty" style={DESIGN === 'v4' ? undefined : { fontSize: 11, color: 'var(--ink-4)', padding: '12px 4px', textAlign: 'center' }}>{DESIGN === 'v4' ? (col.key === 'pending' ? 'No task ideas' : col.key === 'paused' ? 'Nothing paused' : 'Nothing here') : 'Empty'}</div>
                ) : (
                  cards.map(p => {
                    const stats = subtasksByProject.get(p.id) ?? { total: 0, done: 0 }
                    const subs = projectSubscribers[p.id] ?? []
                    const leadId = p.lead_user_id ?? p.created_by ?? ''
                    const leadProf = userProfiles[leadId]
                    const leadName = leadProf?.first_name ?? leadProf?.username ?? null
                    if (DESIGN === 'v4') {
                      // The lead first, then whoever has a subtask on it
                      const seen = new Set<string>()
                      const people: Person[] = []
                      const add = (id: string | null | undefined, name: string | null | undefined) => {
                        const k = id ?? name ?? ''
                        if (!name || seen.has(k)) return
                        seen.add(k); people.push({ id, name })
                      }
                      if (leadName) add(leadId, leadName)
                      for (const d of boardTasks) if (d.project_id === p.id) add(d.assignee_id, d.user_profiles?.first_name ?? d.assignee_username ?? (!d.assignee_id ? d.assignee_name : null))
                      return (
                        <V4ProjectCard
                          key={p.id} project={p} subtaskCount={stats.total} doneCount={stats.done}
                          canMove={canMoveProject(p, userId, userRole, leadCircles, circles)}
                          people={people} watchers={subs}
                          teamName={teams.find(t => t.id === p.team_id)?.name ?? null}
                          onOpen={() => setOpenProject(p)}
                          onDragStart={(id) => setDraggingId(id)}
                          onBlockedDrag={userId ? () => setNotice(projectEditBlock(p, userId, userRole, leadCircles, circles)) : undefined}
                          onDragEnd={() => { setDraggingId(null); setDropTarget(null) }}
                          isDragging={draggingId === p.id}
                        />
                      )
                    }
                    return (
                      <ProjectKanbanCard
                        key={p.id}
                        project={p}
                        subtaskCount={stats.total}
                        doneCount={stats.done}
                        canMove={canMoveProject(p, userId, userRole, leadCircles, circles)}
                        subscribers={subs}
                        leadName={leadName}
                        teamName={teams.find(t => t.id === p.team_id)?.name ?? null}
                        onDragStart={(id) => setDraggingId(id)}
                        onBlockedDrag={userId ? () => setNotice(projectEditBlock(p, userId, userRole, leadCircles, circles)) : undefined}
                        onDragEnd={() => { setDraggingId(null); setDropTarget(null) }}
                        isDragging={draggingId === p.id}
                      />
                    )
                  }).concat(taskCards.map(t => {
                    const p = taskRef(t)
                    const Card = DESIGN === 'v4' ? V4TaskCard : TaskKanbanCard
                    return (
                      <Card
                        key={t.id}
                        task={t}
                        canMove={canMoveProject(p, userId, userRole, leadCircles, circles)}
                        onOpen={() => setOpenTask(t)}
                        projectTitle={t.project_id ? projectsById.get(t.project_id)?.title ?? null : null}
                        onDragStart={(id) => setDraggingId(id)}
                        onBlockedDrag={userId ? () => setNotice(projectEditBlock(p, userId, userRole, leadCircles, circles)) : undefined}
                        onDragEnd={() => { setDraggingId(null); setDropTarget(null) }}
                        isDragging={draggingId === `task:${t.id}`}
                        onApproved={() => { setBoardTasks(prev => prev.map(x => (x.id === t.id ? { ...x, needs_review: false } : x))); router.refresh() }}
                        onDeclined={() => { setBoardTasks(prev => prev.filter(x => x.id !== t.id)); router.refresh() }}
                      />
                    )
                  }))
                )}
              </div>
            )
          })}
        </div>
        {DESIGN === 'v4' && (
          <p className="ops4-hint">
            {userId ? 'Drag a card to move it. Only a task’s lead or its circle’s lead can move it. A task of its own can’t be paused.' : 'Open a card to see more.'}
          </p>
        )}
        </>
      )}

      {activeTab === 'tasks' && (
        <DeliverablesTab
          deliverables={boardTasks} projects={boardProjects} draftsOnly={draftsOnly} onDraftsOnly={setDraftsOnly}
          canDecide={canEditTask}
          onOpen={setOpenTask}
          projectOptions={projectOptions} teams={teams}
        />
      )}
      {activeTab === 'updates' && (
        <UpdatesTab updates={updates} projects={projects} />
      )}

      {activeTab === 'circles' && (
        <CirclesTab
          directory={circleDirectory}
          projects={boardProjects}
          userId={userId}
          userRole={userRole}
          leadCircles={leadCircles}
          involvedProjectIds={myInvolvedProjectIds}
          meetingCounts={meetingCounts}
          pmCounts={pmCounts}
          circleUnits={circleUnits}
          circleMembers={circleMembers}
          people={people}
          teams={teams}
        />
      )}

      <PermissionNoticeModal notice={notice} directory={circleDirectory} onClose={() => setNotice(null)} />
      {newTask && (DESIGN === 'v4' ? (
        <TaskModal
          task={{
            id: '', title: '', status: 'backlog', project_id: null, assignee_id: null, due_date: null, progress: 0,
            circle: (selectedCircle && circles.has(selectedCircle) ? selectedCircle : leadCircles[0]) ?? null,
            team_id: selectedTeam || null, priority: 'none', notes: null,
          }}
          canManage
          userId={userId}
          people={people}
          projects={projectOptions}
          teams={teams}
          tagSuggestions={tagOptions}
          onClose={() => setNewTask(false)}
          onSaved={t => { setBoardTasks(prev => [...prev, t]); setNewTask(false); router.refresh() }}
          onDeleted={() => setNewTask(false)}
        />
      ) : (
        <NewTaskModal
          defaultCircle={selectedCircle ?? leadCircles[0] ?? null}
          onClose={() => setNewTask(false)}
          onAdded={() => { setNewTask(false); router.refresh() }}
        />
      ))}
      {openProjectLive && (
        <ProjectModal
          key={openProjectLive.id}
          project={openProjectLive}
          subtasks={boardTasks.filter(t => t.project_id === openProjectLive.id)}
          userId={userId} userRole={userRole} leadCircles={leadCircles}
          people={people} teams={teams} tagSuggestions={tagOptions}
          covered={!!openTask}
          onClose={() => setOpenProject(null)}
          onSaved={p => { setBoardProjects(prev => prev.map(x => (x.id === p.id ? p : x))); setOpenProject(null) }}
          onOpenSubtask={setOpenTask}
          onNotice={setNotice}
        />
      )}
      {openTask && (
        <TaskModal
          task={openTask}
          canManage={canEditTask(openTask)}
          userId={userId}
          people={people}
          projects={projectOptions}
          teams={teams}
          tagSuggestions={tagOptions}
          onClose={closeTask}
          onSaved={t => { setBoardTasks(prev => prev.map(x => (x.id === t.id ? t : x))); closeTask(); router.refresh() }}
          onDeleted={id => { setBoardTasks(prev => prev.filter(x => x.id !== id)); closeTask(); router.refresh() }}
        />
      )}
    </div>
  )
}
