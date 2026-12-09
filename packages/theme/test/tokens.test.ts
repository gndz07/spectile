// @vitest-environment node
import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

const css = readFileSync(new URL("../css/tokens.css", import.meta.url), "utf8")

type Theme = "light" | "dark"

const declared = Object.fromEntries(
  [...css.matchAll(/--spectile-color-([\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [
    name!,
    value!.replace(/\s+/g, " ").trim(),
  ]),
)

const MIXED = { white: 255, black: 0 }

/** The arguments of `name(…)`, split at its top-level commas. */
const argumentsOf = (value: string, name: string) => {
  if (!value.startsWith(`${name}(`) || !value.endsWith(")")) return undefined
  const parts = [""]
  let depth = 0
  for (const character of value.slice(name.length + 1, -1)) {
    if (character === "," && depth === 0) parts.push("")
    else parts[parts.length - 1] += character
    depth += character === "(" ? 1 : character === ")" ? -1 : 0
  }
  return parts.map((part) => part.trim())
}

/** Enough of CSS to follow the tokens: hex, `var()`, `light-dark()` and `color-mix()` with white or black. */
const resolve = (value: string, theme: Theme): string => {
  if (value.startsWith("#")) return value
  const [variable] = argumentsOf(value, "var") ?? []
  if (variable) return resolve(declared[variable.replace("--spectile-color-", "")]!, theme)
  const pair = argumentsOf(value, "light-dark")
  if (pair) return resolve(pair[theme === "light" ? 0 : 1]!, theme)
  const [, base, mixed] = argumentsOf(value, "color-mix") ?? []
  const [tint, percent] = mixed!.split(" ") as [keyof typeof MIXED, string]
  const share = parseFloat(percent) / 100
  const from = resolve(base!, theme)
  const channels = [1, 3, 5].map((offset) => {
    const channel = parseInt(from.slice(offset, offset + 2), 16)
    return Math.round(channel * (1 - share) + MIXED[tint] * share)
  })
  return `#${channels.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`
}

const channel = (hex: string, offset: number) => {
  const value = parseInt(hex.slice(offset, offset + 2), 16) / 255
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
}

const luminance = (hex: string) =>
  0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5)

const contrast = (a: string, b: string) => {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (high! + 0.05) / (low! + 0.05)
}

const SURFACES = ["bg", "surface-raised", "surface-sunken"]

const PAIRED = [
  "accent-subtle",
  ...["get", "post", "put", "patch", "delete", "other"].map((method) => `method-${method}`),
  ...["success", "redirect", "client-error", "server-error", "warning"].map(
    (status) => `status-${status}`,
  ),
  "deprecated",
  "required",
]

const CODE = ["text", "key", "string", "number", "muted", "missing"].map((name) => `code-${name}`)

/** [foreground, background, minimum ratio] */
const PAIRS: [string, string, number][] = [
  ...["text", "text-secondary", "link", "status-warning", "status-server-error"].flatMap((text) =>
    SURFACES.map((surface): [string, string, number] => [text, surface, 4.5]),
  ),
  ["text-on-accent", "accent", 4.5],
  ["text-on-accent", "accent-hover", 4.5],
  ...PAIRED.map((name): [string, string, number] => [name, `${name}-bg`, 4.5]),
  ...CODE.map((name): [string, string, number] => [name, "code-bg", 4.5]),
  ...["border-control-hover", "focus-ring", "accent"].flatMap((edge) =>
    SURFACES.map((surface): [string, string, number] => [edge, surface, 3]),
  ),
  ...SURFACES.map((surface): [string, string, number] => ["border-control", surface, 2]),
]

describe("tokens.css", () => {
  it("gives each paired color a background", () => {
    for (const name of PAIRED) expect(declared).toHaveProperty(`${name}-bg`)
  })

  it.each(["light", "dark"] as Theme[])("meets WCAG AA contrast in the %s theme", (theme) => {
    const failures = PAIRS.flatMap(([foreground, background, minimum]) => {
      const ratio = contrast(
        resolve(declared[foreground]!, theme),
        resolve(declared[background]!, theme),
      )
      return ratio < minimum ? [`${foreground} on ${background}: ${ratio.toFixed(2)}`] : []
    })
    expect(failures).toEqual([])
  })
})
