/**
 * Copy of the floating ball. The overview ships Chinese and English; the
 * browser locale selects one and the plugin uses the same defaults.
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
  /** Running section heading. */
  readonly running: string
  /** Queued section heading. */
  readonly queued: string
  /** Blocked section heading. */
  readonly blocked: string
  /** Shown when nothing is running or queued. */
  readonly idle: string
  /** Running goal count sentence. */
  readonly runningCount: (count: number) => string
  /** Queued goal count sentence. */
  readonly queuedCount: (count: number) => string
  /** Blocked goal count sentence. */
  readonly blockedCount: (count: number) => string
  /** Round counter label. */
  readonly rounds: (rounds: string) => string
  /** Footer explanation of what is counted. */
  readonly footnote: string
  /** Queued row status. */
  readonly waiting: string
  /** Attachment count labels. */
  readonly images: (count: number) => string
  readonly files: (count: number) => string
  /** Blocked row status fallback. */
  readonly blockedFallback: string
  /** Section heading for the profile label. */
  readonly profileLabel: string
}

const zh: Messages = {
  openLabel: '展开目标概览',
  closeLabel: '收起目标概览',
  title: '目标概览',
  unknownProfile: '未知 profile',
  running: '运行中',
  queued: '排队中',
  blocked: '已阻塞',
  idle: '没有运行中的目标',
  runningCount: count => `${count} 个目标运行中`,
  queuedCount: count => `${count} 个目标排队中`,
  blockedCount: count => `${count} 个目标已阻塞`,
  rounds: rounds => `第 ${rounds} 轮`,
  footnote: '统计未发送队列中以 /GOAL 开头的请求',
  waiting: '等待运行',
  images: count => `${count} 张图片`,
  files: count => `${count} 个文件`,
  blockedFallback: '等待处理',
  profileLabel: 'Profile',
}

const en: Messages = {
  openLabel: 'Open goals overview',
  closeLabel: 'Collapse goals overview',
  title: 'Goals overview',
  unknownProfile: 'unknown profile',
  running: 'Running',
  queued: 'Queued',
  blocked: 'Blocked',
  idle: 'No goal is running',
  runningCount: count => `${count} ${count === 1 ? 'goal' : 'goals'} running`,
  queuedCount: count => `${count} ${count === 1 ? 'goal' : 'goals'} queued`,
  blockedCount: count => `${count} ${count === 1 ? 'goal' : 'goals'} blocked`,
  rounds: rounds => `round ${rounds}`,
  footnote: 'Counts unsent queue entries that start with /GOAL',
  waiting: 'Waiting',
  images: count => `${count} ${count === 1 ? 'image' : 'images'}`,
  files: count => `${count} ${count === 1 ? 'file' : 'files'}`,
  blockedFallback: 'Needs attention',
  profileLabel: 'Profile',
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
