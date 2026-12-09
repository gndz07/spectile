import { act, fireEvent, render, screen } from "@testing-library/react"
import { hydrateRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"
import { model, operation } from "../../headless/test/fixture"
import { Copy, Navigation, Operation, SpectileProvider, TryIt, useOperation } from "../src"

describe("useOperation", () => {
  it("re-renders for a new active operation, not for a search", () => {
    const renders = vi.fn()
    const Page = () => {
      renders()
      return <p data-testid="page">{useOperation()?.id}</p>
    }
    render(
      <SpectileProvider model={model} defaultActiveId="getPet">
        <Navigation.Search data-testid="search" />
        <Navigation.Item operation={operation("listUsers")}>Users</Navigation.Item>
        <Page />
      </SpectileProvider>,
    )
    fireEvent.change(screen.getByTestId("search"), { target: { value: "pet" } })
    expect(renders).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByText("Users"))
    expect(screen.getByTestId("page").textContent).toBe("listUsers")
  })
})

describe("stored credentials", () => {
  it("come in after hydration, so the server's markup matches", async () => {
    const storage = { getItem: () => '{"apiKey":"secret"}', setItem: () => {} }
    const app = (
      <SpectileProvider model={model} tryItOptions={{ storage, storageKey: "k" }}>
        <Operation.Root operation={operation("listUsers")}>
          <TryIt.Root>
            <TryIt.Curl data-testid="curl" />
          </TryIt.Root>
        </Operation.Root>
      </SpectileProvider>
    )
    const container = document.createElement("div")
    container.innerHTML = renderToString(app)
    document.body.append(container)
    const onRecoverableError = vi.fn()
    await act(async () => void hydrateRoot(container, app, { onRecoverableError }))
    expect(onRecoverableError).not.toHaveBeenCalled()
    expect(container.textContent).toContain("X-API-Key: secret")
    container.remove()
  })
})

describe("Navigation.GroupToggle outside a tree", () => {
  it("is a button that opens and closes its group from the keyboard", () => {
    render(
      <SpectileProvider model={model}>
        <Navigation.Groups>
          {(group) => (
            <Navigation.Group group={group}>
              <Navigation.GroupToggle data-testid={`toggle-${group.tag?.name}`}>
                <Navigation.GroupName />
              </Navigation.GroupToggle>
              <Navigation.GroupItems data-testid={`items-${group.tag?.name}`} />
            </Navigation.Group>
          )}
        </Navigation.Groups>
      </SpectileProvider>,
    )
    const toggle = screen.getByTestId("toggle-users")
    expect(toggle.getAttribute("role")).toBe("button")
    expect(toggle.getAttribute("aria-expanded")).toBe("true")
    fireEvent.keyDown(toggle, { key: "Enter" })
    expect(toggle.getAttribute("aria-expanded")).toBe("false")
    expect(screen.queryByTestId("items-users")).toBeNull()
  })
})

describe("Copy", () => {
  it("passes its state to a child function", async () => {
    Object.assign(navigator, { clipboard: { writeText: async () => {} } })
    render(<Copy text="x">{(state) => (state === "copied" ? "Copied" : "Copy")}</Copy>)
    await act(async () => void fireEvent.click(screen.getByText("Copy")))
    expect(screen.getByText("Copied")).toBeTruthy()
  })
})
