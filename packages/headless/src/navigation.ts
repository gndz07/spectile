import {
  type NormalizedOperation,
  type OperationKind,
  type SpecModel,
  type Tag,
  type TagGroup,
  findOperation,
} from "@spectile/core"
import {
  type InputEventLike,
  type KeyboardEventLike,
  type TargetEventLike,
  clickOr,
  clicksOnKey,
  fromNestedControl,
} from "./events"
import { type TreeAction, type TreeRow, treeKeyAction } from "./schema-tree"
import { foldText, searchTerms } from "./search"
import { createStore, memoizeLast, select } from "./store"

/** Webhooks form one group without a tag. `section` is the `x-tagGroups` entry the tag is listed in. */
export type OperationGroup = {
  kind: OperationKind
  tag?: Tag
  section?: string
  operations: NormalizedOperation[]
}

export type NavigationSource = Pick<SpecModel, "operations" | "webhooks" | "tags"> &
  Partial<Pick<SpecModel, "tagGroups">>

export type NavigationOptions = { query?: string; activeId?: string }

/**
 * A group, or an operation within a group (one operation can be in several). `level` is 1 for
 * groups and 2 for items; `setSize` and `position` count among the row's siblings.
 */
export type NavigationRow = TreeRow & {
  group: OperationGroup
  operation?: NormalizedOperation
  level: number
  setSize: number
  position: number
}

export type NavigationSnapshot = {
  query: string
  activeId?: string
  active?: NormalizedOperation
  groups: OperationGroup[]
  resultCount: number
  /** The visible groups and operations, in order. */
  rows: NavigationRow[]
  focusedId?: string
  tabStopId?: string
}

type NavigationState = {
  query: string
  activeId?: string
  collapsed: ReadonlySet<string>
  focusedId?: string
}

const searchText = (operation: NormalizedOperation) => {
  const { kind, method, path, operationId, summary, description, tags, parameters } = operation
  const names = parameters.map(({ name }) => name)
  return foldText(
    [kind === "webhook" && kind, method, path, operationId, summary, ...tags, ...names, description]
      .filter(Boolean)
      .join(" "),
  )
}

const searchTexts = new WeakMap<NormalizedOperation, string>()

const cachedSearchText = (operation: NormalizedOperation) => {
  const cached = searchTexts.get(operation)
  if (cached !== undefined) return cached
  const text = searchText(operation)
  searchTexts.set(operation, text)
  return text
}

/** Matches every term against the method, path, id, summary, tags, parameter names and description. */
export const filterOperations = (operations: NormalizedOperation[], query: string) => {
  const terms = searchTerms(query)
  if (terms.length === 0) return operations
  return operations.filter((operation) => {
    const text = cachedSearchText(operation)
    return terms.every((term) => text.includes(term))
  })
}

/** A tag declared twice is one group, described by its first declaration. */
const uniqueTags = (tags: Tag[]) =>
  [...new Map([...tags].reverse().map((tag) => [tag.name, tag])).values()].reverse()

/** Tags in the order of their sections, then the ones no section lists. */
const sectioned = (tags: Tag[], tagGroups: TagGroup[]): { tag: Tag; section?: string }[] => {
  const byName = new Map(tags.map((tag) => [tag.name, tag]))
  const listed = tagGroups.flatMap(({ name, tags: names }) =>
    names.flatMap((tagName) => {
      const tag = byName.get(tagName)
      byName.delete(tagName)
      return tag ? [{ tag, section: name }] : []
    }),
  )
  return [...listed, ...[...byName.values()].map((tag) => ({ tag }))]
}

export const groupByTag = (
  tags: Tag[],
  operations: NormalizedOperation[],
  tagGroups: TagGroup[] = [],
): OperationGroup[] =>
  [
    ...sectioned(uniqueTags(tags), tagGroups).map(({ tag, section }) => ({
      kind: "operation" as const,
      tag,
      ...(section !== undefined && { section }),
      operations: operations.filter((operation) => operation.tags.includes(tag.name)),
    })),
    {
      kind: "operation" as const,
      operations: operations.filter((operation) => operation.tags.length === 0),
    },
  ].filter((group) => group.operations.length > 0)

/** Tag groups, then untagged operations, then webhooks. */
export const navigationGroups = (
  tags: Tag[],
  operations: NormalizedOperation[],
  webhooks: NormalizedOperation[],
  tagGroups?: TagGroup[],
): OperationGroup[] => [
  ...groupByTag(tags, operations, tagGroups),
  ...(webhooks.length > 0 ? [{ kind: "webhook" as const, operations: webhooks }] : []),
]

/** The first group that lists the operation: where a deep link goes and what a breadcrumb names. */
export const firstGroupOf = (
  { tags, operations, webhooks, tagGroups }: NavigationSource,
  id: string,
) =>
  navigationGroups(tags, operations, webhooks, tagGroups).find((group) =>
    group.operations.some((operation) => operation.id === id),
  )

export const groupKey = ({ kind, tag }: OperationGroup) => (tag ? `tag:${tag.name}` : kind)

const ITEM_SEPARATOR = "\u001f"

/** One listing of an operation; an operation in several groups has one key per group. */
export const itemKey = (group: OperationGroup, operation: NormalizedOperation) =>
  `${groupKey(group)}${ITEM_SEPARATOR}${operation.id}`

/** While searching, every group shows its matches, collapsed or not. */
export const navigationRows = (
  groups: OperationGroup[],
  collapsed: ReadonlySet<string>,
  searching: boolean,
): NavigationRow[] =>
  groups.flatMap((group, groupIndex) => {
    const id = groupKey(group)
    const expanded = searching || !collapsed.has(id)
    const items = group.operations.map((operation, index): NavigationRow => ({
      id: itemKey(group, operation),
      parentId: id,
      expandable: false,
      expanded: false,
      group,
      operation,
      level: 2,
      setSize: group.operations.length,
      position: index + 1,
    }))
    const groupRow: NavigationRow = {
      id,
      expandable: true,
      expanded,
      group,
      level: 1,
      setSize: groups.length,
      position: groupIndex + 1,
    }
    return [groupRow, ...(expanded ? items : [])]
  })

/** `#` plus the operation's id. */
export const operationHash = (id: string) => `#${encodeURIComponent(id)}`

export const parseOperationHash = (hash: string) => {
  try {
    return decodeURIComponent(hash.replace(/^#/, "")) || undefined
  } catch {
    return undefined
  }
}

export const createNavigation = (
  source: NavigationSource,
  { query = "", activeId }: NavigationOptions = {},
) => {
  const store = createStore<NavigationState>({ query, activeId, collapsed: new Set() })
  const resultsFor = memoizeLast((query: string) => {
    const operations = filterOperations(source.operations, query)
    const webhooks = filterOperations(source.webhooks, query)
    return {
      groups: navigationGroups(source.tags, operations, webhooks, source.tagGroups),
      resultCount: operations.length + webhooks.length,
    }
  })
  const rowsFor = memoizeLast(
    (groups: OperationGroup[], collapsed: ReadonlySet<string>, query: string) =>
      navigationRows(groups, collapsed, searchTerms(query).length > 0),
  )
  const rowsById = memoizeLast(
    (rows: NavigationRow[]) => new Map(rows.map((row) => [row.id, row] as const)),
  )
  const rowOf = (id: string) => rowsById(view.getSnapshot().rows).get(id)
  const view = select(store, ({ collapsed, ...state }): NavigationSnapshot => {
    const results = resultsFor(state.query)
    const rows = rowsFor(results.groups, collapsed, state.query)
    const shown = (id?: string) => (id !== undefined && rowsById(rows).has(id) ? id : undefined)
    const activeRow = rows.find((row) => row.operation?.id === state.activeId)?.id
    return {
      ...state,
      ...results,
      active: findOperation(source, state.activeId),
      rows,
      tabStopId: shown(state.focusedId) ?? activeRow ?? rows[0]?.id,
    }
  })

  const setQuery = (query: string) => store.setState({ query })
  const setActive = (activeId: string | undefined) => store.setState({ activeId })
  const focus = (id: string) => store.setState({ focusedId: id })

  /** Does nothing while searching, when every group shows its matches anyway. */
  const setExpanded = (id: string, open: boolean) =>
    store.setState((state) => {
      if (searchTerms(state.query).length > 0 || state.collapsed.has(id) !== open) return state
      const collapsed = new Set(state.collapsed)
      if (open) collapsed.delete(id)
      else collapsed.add(id)
      const hidesFocus = !open && !!state.focusedId?.startsWith(`${id}${ITEM_SEPARATOR}`)
      return { ...state, collapsed, focusedId: hidesFocus ? id : state.focusedId }
    })

  const toggle = (id: string) => setExpanded(id, store.getSnapshot().collapsed.has(id))

  const actions: Record<TreeAction["type"], (id: string) => void> = {
    focus,
    expand: (id) => setExpanded(id, true),
    collapse: (id) => setExpanded(id, false),
    toggle,
  }

  const getTreeProps = () => ({ role: "tree" as const })

  /** A row hidden in a closed group has no level or position until it shows again. */
  const getRowProps = (id: string) => {
    const { tabStopId } = view.getSnapshot()
    const row = rowOf(id)
    return {
      role: "treeitem" as const,
      "aria-level": row?.level,
      "aria-setsize": row?.setSize,
      "aria-posinset": row?.position,
      tabIndex: id === tabStopId ? 0 : -1,
      onKeyDown: (event: KeyboardEventLike) => {
        if (fromNestedControl(event)) return
        const action = treeKeyAction(view.getSnapshot().rows, id, event.key)
        if (!action) return
        event.preventDefault()
        actions[action.type](action.id)
      },
      onFocus: (event?: TargetEventLike) => {
        if (!fromNestedControl(event)) focus(id)
      },
    }
  }

  const getSearchProps = () => ({
    type: "search" as const,
    value: store.getSnapshot().query,
    onChange: (event: InputEventLike) => setQuery(event.currentTarget.value),
  })

  /** For the element holding a group's heading and its operations. */
  const getGroupProps = (group: OperationGroup) => {
    const id = groupKey(group)
    const expanded = rowOf(id)?.expanded ?? false
    return {
      ...getRowProps(id),
      "aria-expanded": expanded,
      "data-state": expanded ? "open" : "closed",
      "data-kind": group.kind,
    }
  }

  /** For the group's heading: a click opens or closes the group. */
  const getGroupToggleProps = (group: OperationGroup) => ({
    onClick: () => toggle(groupKey(group)),
  })

  /**
   * Pass the group the item is listed in to make it part of the keyboard tree. There, Enter and
   * Space click an item that isn't a button or link, so it activates like one.
   */
  const getItemProps = (operation: NormalizedOperation, group?: OperationGroup) => {
    const active = operation.id === store.getSnapshot().activeId
    const activate = () => setActive(operation.id)
    const row = group && getRowProps(itemKey(group, operation))
    return {
      ...row,
      ...(row && {
        onKeyDown: (event: KeyboardEventLike) => {
          if (fromNestedControl(event) || !clicksOnKey(event)) return row.onKeyDown(event)
          event.preventDefault()
          clickOr(event.currentTarget, activate)
        },
      }),
      "aria-current": active ? ("page" as const) : undefined,
      "data-state": active ? "active" : "inactive",
      "data-method": operation.method,
      "data-deprecated": operation.deprecated ? "" : undefined,
      onClick: activate,
    }
  }

  return {
    getSnapshot: view.getSnapshot,
    subscribe: view.subscribe,
    setQuery,
    setActive,
    focus,
    toggle,
    getTreeProps,
    getSearchProps,
    getGroupProps,
    getGroupToggleProps,
    getItemProps,
  }
}

export type Navigation = ReturnType<typeof createNavigation>
