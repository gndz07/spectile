import { asArray, asString, entries, isObject } from "../json/read"
import type { Server, ServerVariable } from "../model"

export const defaultServers = (): Server[] => [{ url: "/", variables: {} }]

/** Unquoted YAML ports and versions arrive as numbers. */
const asText = (value: unknown) =>
  typeof value === "string" || typeof value === "number" || typeof value === "boolean"
    ? String(value)
    : undefined

const serverVariables = (value: unknown): Record<string, ServerVariable> =>
  Object.fromEntries(
    entries(value).flatMap(([name, variable]) => {
      if (!isObject(variable)) return []
      const values = asArray(variable.enum).flatMap((item) => asText(item) ?? [])
      return [
        [
          name,
          {
            default: asText(variable.default) ?? values[0] ?? "",
            enum: values.length > 0 ? values : undefined,
            description: asString(variable.description),
          },
        ] as const,
      ]
    }),
  )

export const serverList = (value: unknown): Server[] | undefined => {
  const servers = asArray(value)
    .filter(isObject)
    .flatMap((server) => {
      const url = asString(server.url)
      if (url === undefined) return []
      return [
        {
          url,
          description: asString(server.description),
          variables: serverVariables(server.variables),
        },
      ]
    })
  return servers.length > 0 ? servers : undefined
}
