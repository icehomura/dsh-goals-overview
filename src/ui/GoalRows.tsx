/**
 * One row per tracked goal. Running rows tick with the supplied instant;
 * queued rows show how long this browser has watched them wait.
 */

import type { JSX } from 'react'
import type { GoalItem } from '../core/board.ts'
import type { QueuedGoal } from '../core/model.ts'
import { formatDuration } from '../core/format.ts'
import { liveElapsed } from '../core/timer.ts'
import type { Messages } from './messages.ts'

/** One running or blocked goal row. */
export function GoalRow({ item, now, messages }: {
  readonly item: GoalItem
  readonly now: number
  readonly messages: Messages
}): JSX.Element {
  const objective = item.objective.trim()
  return (
    <li className="dgo-row">
      <span className="dgo-dot" data-phase={item.phase} aria-hidden="true" />
      <div className="dgo-rowBody">
        <div className="dgo-objective" data-empty={objective === ''} title={objective}>
          {objective === '' ? '/GOAL' : objective}
        </div>
        <div className="dgo-rowMeta">
          <span className="dgo-session" title={item.sessionTitle}>{item.sessionTitle}</span>
          <span className="dgo-sep" aria-hidden="true">·</span>
          <span className="dgo-rounds">{messages.rounds(item.rounds)}</span>
          {item.blockedReason !== undefined && (
            <span className="dgo-pillTag" title={item.blockedReason}>{messages.blocked}</span>
          )}
        </div>
      </div>
      <span className="dgo-timer" data-running={item.timer.running}>
        {formatDuration(liveElapsed(item.timer, now))}
      </span>
    </li>
  )
}

/** One queued goal row. */
export function QueuedRow({ item, now, messages }: {
  readonly item: QueuedGoal
  readonly now: number
  readonly messages: Messages
}): JSX.Element {
  const objective = item.objective.trim()
  const waited = item.firstSeenAt === undefined ? null : Math.max(0, now - item.firstSeenAt)
  const { images, files, fileNames } = item.attachments
  const detail = [objective === '' ? '/GOAL' : objective, ...fileNames].join('\n')
  return (
    <li className="dgo-row">
      <span className="dgo-dot" data-phase="queued" aria-hidden="true" />
      <div className="dgo-rowBody">
        <div className="dgo-objective" data-empty={objective === ''} title={detail}>
          {objective === '' ? '/GOAL' : objective}
        </div>
        <div className="dgo-rowMeta">
          <span className="dgo-session" title={item.sessionTitle}>{item.sessionTitle}</span>
          <span className="dgo-sep" aria-hidden="true">·</span>
          <span>{messages.waiting}</span>
          {images > 0 && (
            <>
              <span className="dgo-sep" aria-hidden="true">·</span>
              <span className="dgo-attach">{messages.images(images)}</span>
            </>
          )}
          {files > 0 && (
            <>
              <span className="dgo-sep" aria-hidden="true">·</span>
              <span className="dgo-attach">{messages.files(files)}</span>
            </>
          )}
        </div>
      </div>
      {waited !== null && (
        <span className="dgo-timer" data-tone="queued">{formatDuration(waited)}</span>
      )}
    </li>
  )
}
