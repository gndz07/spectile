import { type SpecModel, findOperation } from "@spectile/core"
import { isSearchShortcut, operationHash, parseOperationHash } from "@spectile/headless"
import { useSpectile } from "@spectile/react"
import { useCallback, useEffect, useLayoutEffect } from "react"
import { useTheme } from "./context"
import { hasOverview } from "./overview"

const firstOperationId = (model: SpecModel) => model.operations[0]?.id ?? model.webhooks[0]?.id

/** What shows before anything is picked: the overview (no operation) when there is one, else the first operation. */
export const initialOperationId = (model: SpecModel) =>
  hasOverview(model) ? undefined : firstOperationId(model)

/** Drops the hash, adding a history entry. */
const clearOperationHash = () => {
  if (!window.location.hash) return
  const { pathname, search } = window.location
  window.history.pushState(window.history.state, "", pathname + search)
}

/** The operation `#operationId` in the page URL names, if any. Browser only. */
const hashOperationId = (model: SpecModel) =>
  findOperation(model, parseOperationHash(window.location.hash))?.id

/**
 * Writes `#operationId`. `push` adds a history entry, so Back returns to the operation before;
 * without it the current entry is replaced. Only called on user choice, never on load.
 */
const writeOperationHash = (id: string, { push = false } = {}) => {
  const hash = operationHash(id)
  if (hash === window.location.hash) return
  window.history[push ? "pushState" : "replaceState"](window.history.state, "", hash)
}

const NO_LINKS = { write: () => {}, clear: () => {} }

/** Writes and clears the URL's hash, or does nothing with `deepLinks` off. */
export const useOperationHash = () =>
  useTheme().deepLinks ? { write: writeOperationHash, clear: clearOperationHash } : NO_LINKS

/** A plain click on a link to the hash the page already has, which fires no `hashchange`. */
const isSameHashClick = (event: MouseEvent) => {
  if (event.defaultPrevented || event.button !== 0) return false
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false
  const link = event.target instanceof Element ? event.target.closest("a") : null
  return !!link?.getAttribute("href")?.startsWith("#") && link.hash === window.location.hash
}

/**
 * Opens the operation the hash names: once after mounting, so the first render is the same on the
 * server and in the browser, then whenever someone follows a deep link on the page, including a
 * second time. With `firstWhenEmpty`, a URL without a hash shows what the reference opened on,
 * which is where Back ends up once every picked operation has been stepped through.
 */
export const useHashNavigation = (
  onNavigate?: (id: string) => void,
  { firstWhenEmpty = false } = {},
) => {
  const { model, navigation } = useSpectile()
  const { setActive } = navigation
  const { deepLinks } = useTheme()
  const onHashChange = useCallback(() => {
    if (!deepLinks) return
    const id = hashOperationId(model)
    if (!id) {
      if (firstWhenEmpty && !window.location.hash) setActive(initialOperationId(model))
      return
    }
    setActive(id)
    onNavigate?.(id)
  }, [model, setActive, onNavigate, firstWhenEmpty, deepLinks])
  useLayoutEffect(onHashChange, [onHashChange])
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (isSameHashClick(event)) onHashChange()
    }
    window.addEventListener("hashchange", onHashChange)
    document.addEventListener("click", onClick)
    return () => {
      window.removeEventListener("hashchange", onHashChange)
      document.removeEventListener("click", onClick)
    }
  }, [onHashChange])
}

/** `/`, unless typed into a field, runs `onShortcut`; pass a stable function. */
export const useSearchShortcut = (enabled: boolean, onShortcut: () => void) =>
  useEffect(() => {
    if (!enabled) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isSearchShortcut(event)) return
      event.preventDefault()
      onShortcut()
    }
    document.addEventListener("keydown", onKeyDown)
    return () => document.removeEventListener("keydown", onKeyDown)
  }, [enabled, onShortcut])
