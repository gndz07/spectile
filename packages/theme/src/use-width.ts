import { type RefObject, useLayoutEffect, useState } from "react"
import { BREAKPOINTS } from "./layout"

const STEPS = [BREAKPOINTS.wide, BREAKPOINTS.medium, BREAKPOINTS.narrow]

/** The breakpoint the width has reached, so resizing within one changes nothing. */
const stepOf = (width: number) => STEPS.find((step) => width >= step) ?? 0

/** The element's width as the breakpoint it has reached (0 below the narrowest). Wide until first measured. */
export const useWidth = (ref: RefObject<HTMLElement | null>) => {
  const [width, setWidth] = useState<number>(BREAKPOINTS.wide)
  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    setWidth(stepOf(element.getBoundingClientRect().width || BREAKPOINTS.wide))
    if (typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(stepOf(entry.contentRect.width))
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [ref])
  return width
}
