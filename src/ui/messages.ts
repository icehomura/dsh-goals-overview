/**
 * Copy of the floating ball. The overview ships Chinese and English; the
 * browser locale selects one.
 */

/** One message table. */
export interface Messages {
  /** Accessible name of the collapsed control. */
  readonly openLabel: string
  /** Accessible name of the collapse control. */
  readonly closeLabel: string
  /** Card heading. */
  readonly title: string
  /** Empty value when the host reported no profile. */
  readonly unknownProfile: string
  /** Section headings. */
  readonly total: string
  readonly running: string
  readonly blocked: string
  readonly completed: string
  readonly archived: string
  /** Shown when nothing is running, blocked, or completed. */
  readonly idle: string
  /** Shown when no completed record exists yet. */
  readonly completedEmpty: string
  /** Count sentences. */
  readonly runningCount: (count: number) => string
  readonly blockedCount: (count: number) => string
  readonly completedCount: (count: number) => string
  /** Round counter label. */
  readonly rounds: (rounds: string) => string
  /** Settings modal. */
  readonly settings: string
  readonly closeSettings: string
  readonly searchGoals: string
  readonly showCompletedGoals: string
  readonly showArchivedGoals: string
  readonly archivedEmpty: string
  readonly noMatches: string
  readonly clearSearch: string
  /** Row actions. */
  readonly openSession: string
  readonly copy: string
  readonly copied: string
  readonly delete: string
  /** Clear-all action and its confirmation. */
  readonly clear: string
  readonly clearConfirm: (count: number) => string
  /** Tooltip of the completed record's final accumulated time. */
  readonly completedTotal: string
  /** Footer explanation of where records live. */
  readonly footnote: string
}

const zh: Messages = {
  openLabel: '展开目标概览',
  closeLabel: '收起目标概览',
  title: '目标概览',
  unknownProfile: '未知 profile',
  total: '总数',
  running: '运行中',
  blocked: '已阻塞',
  completed: '已完成',
  archived: '已存档',
  idle: '没有运行中的目标',
  completedEmpty: '还没有已完成的目标',
  runningCount: count => `${count} 个目标运行中`,
  blockedCount: count => `${count} 个目标已阻塞`,
  completedCount: count => `${count} 个已完成目标`,
  rounds: rounds => `第 ${rounds} 轮`,
  settings: '设置',
  closeSettings: '关闭设置',
  searchGoals: '搜索目标内容',
  showCompletedGoals: '显示已完成目标',
  showArchivedGoals: '显示已存档目标',
  archivedEmpty: '没有已存档的目标',
  noMatches: '没有匹配的目标',
  clearSearch: '清除搜索',
  openSession: '在会话中打开',
  copy: '复制目标原文',
  copied: '已复制',
  delete: '删除这条记录',
  clear: '清空',
  clearConfirm: count => `删除全部 ${count} 条已完成记录？此操作不可撤销。`,
  completedTotal: '该目标的累计总时长',
  footnote: '原文保存在 $DSH_HOME/goals-overview/archive.json',
}

const en: Messages = {
  openLabel: 'Open goals overview',
  closeLabel: 'Collapse goals overview',
  title: 'Goals overview',
  unknownProfile: 'unknown profile',
  total: 'Total',
  running: 'Running',
  blocked: 'Blocked',
  completed: 'Completed',
  archived: 'Archived',
  idle: 'No goal is running',
  completedEmpty: 'No completed goal yet',
  runningCount: count => `${count} ${count === 1 ? 'goal' : 'goals'} running`,
  blockedCount: count => `${count} ${count === 1 ? 'goal' : 'goals'} blocked`,
  completedCount: count => `${count} completed ${count === 1 ? 'goal' : 'goals'}`,
  rounds: rounds => `round ${rounds}`,
  settings: 'Settings',
  closeSettings: 'Close settings',
  searchGoals: 'Search goal content',
  showCompletedGoals: 'Show completed goals',
  showArchivedGoals: 'Show archived goals',
  archivedEmpty: 'No archived goal',
  noMatches: 'No matching goal',
  clearSearch: 'Clear search',
  openSession: 'Open in session',
  copy: 'Copy objective',
  copied: 'Copied',
  delete: 'Delete this record',
  clear: 'Clear',
  clearConfirm: count => `Delete all ${count} completed records? This cannot be undone.`,
  completedTotal: 'Accumulated time across every run',
  footnote: 'Objectives live in $DSH_HOME/goals-overview/archive.json',
}

/**
 * Pick the copy table for one browser locale.
 * @param locale - BCP-47 locale tag, such as `navigator.language`.
 * @returns Chinese for `zh*` tags, English otherwise.
 */
export function messagesFor(locale: string): Messages {
  return locale.toLowerCase().startsWith('zh') ? zh : en
}

export { en, zh }
