/**
 * Shadow-DOM host of the overlay. Styles are installed inside the shadow root,
 * so the host page can neither restyle the ball nor be restyled by it.
 */

import { OVERLAY_CSS } from './styles.ts'

/** Live overlay root and its teardown. */
export interface OverlayRoot {
  /** Element React renders into, inside the shadow root. */
  readonly container: HTMLElement
  /** Remove the host element and everything inside it. */
  dispose(): void
}

/** Marker attribute that identifies this overlay's host element. */
export const OVERLAY_HOST_ATTRIBUTE = 'data-dsh-goals-overview'

/**
 * Create the overlay host for one document, replacing a stale instance.
 * @param doc - document to mount into.
 * @returns the shadow container and its teardown.
 */
export function createOverlayRoot(doc: Document): OverlayRoot {
  for (const stale of doc.querySelectorAll(`[${OVERLAY_HOST_ATTRIBUTE}]`)) stale.remove()
  const host = doc.createElement('div')
  host.setAttribute(OVERLAY_HOST_ATTRIBUTE, '')
  // A fixed, zero-interaction host: the shadow content owns every clickable box.
  host.style.position = 'fixed'
  host.style.inset = '0'
  host.style.zIndex = '2147483000'
  host.style.pointerEvents = 'none'
  host.style.contain = 'layout style'
  const shadow = host.attachShadow({ mode: 'open' })
  const style = doc.createElement('style')
  style.textContent = OVERLAY_CSS
  const container = doc.createElement('div')
  shadow.append(style, container)
  doc.body.appendChild(host)
  return {
    container,
    dispose: () => { host.remove() },
  }
}
