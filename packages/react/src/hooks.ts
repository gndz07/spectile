import { type SchemaRef, findOperation } from "@spectile/core"
import {
  type NavigationSnapshot,
  type ReadableStore,
  type SchemaTree,
  type SchemaTreeOptions,
  type SchemaTreeSnapshot,
  createSchemaTree,
} from "@spectile/headless"
import { useSyncExternalStore } from "react"
import { useRecreatedOn } from "./recreated"
import { useSpectile } from "./provider"

export type SchemaTreeState = SchemaTree & SchemaTreeSnapshot

const whole = <T>(snapshot: T) => snapshot

/**
 * The store's snapshot, or the part `select` picks from it; the component then re-renders only
 * when that part changes. `select` has to return what is in the snapshot, not a new object.
 */
export const useStore = <T, S = T>(
  store: ReadableStore<T>,
  select: (snapshot: T) => S = whole as (snapshot: T) => S,
) => {
  const getSelected = () => select(store.getSnapshot())
  return useSyncExternalStore(store.subscribe, getSelected, getSelected)
}

export const useNavigation = () => {
  const { navigation } = useSpectile()
  return { ...navigation, ...useStore(navigation) }
}

const selectActive = ({ active }: NavigationSnapshot) => active

/** The operation with this id, or the active one when no id is given. */
export const useOperation = (id?: string) => {
  const { model, navigation } = useSpectile()
  const active = useStore(navigation, selectActive)
  return id === undefined ? active : findOperation(model, id)
}

/** The credentials shared by every operation. */
export const useTryItSettings = () => {
  const { tryIt } = useSpectile()
  return { ...tryIt, ...useStore(tryIt) }
}

export const useTryIt = (operationId: string) => {
  const session = useSpectile().tryIt.forOperation(operationId)
  return { ...session, ...useStore(session) }
}

export type TryItState = ReturnType<typeof useTryIt>

export const useSchemaTree = (
  schema: SchemaRef,
  { defaultExpandedDepth, usage, recursion }: SchemaTreeOptions = {},
): SchemaTreeState => {
  const { model } = useSpectile()
  const tree = useRecreatedOn([model, schema.pointer, defaultExpandedDepth, usage, recursion], () =>
    createSchemaTree(model, schema, { defaultExpandedDepth, usage, recursion }),
  )
  return { ...tree, ...useStore(tree) }
}
