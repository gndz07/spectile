import { Info, Navigation, Operation, useNavigation, useSpectile } from "@spectile/react"
import type { OperationGroup } from "@spectile/headless"
import type { ReactNode } from "react"
import { useTheme } from "./context"
import { useOperationHash } from "./hash"
import { hasOverview } from "./overview"
import { Collapse } from "./presence"
import { Search, SearchResultCount, SearchResults, groupLabel } from "./search"

const GroupItems = ({ children }: { children: ReactNode }) => (
  <Collapse open={Navigation.useGroupOpen()}>
    <Navigation.GroupItems forceMount className="spectile-nav-items">
      {children}
    </Navigation.GroupItems>
  </Collapse>
)

/** The `x-tagGroups` name, above the first group listed in it. */
const SectionLabel = ({ group }: { group: OperationGroup }) => {
  const { groups } = useNavigation()
  const previous = groups[groups.indexOf(group) - 1]
  if (group.section === previous?.section) return null
  return group.section === undefined ? (
    <div role="presentation" className="spectile-nav-section-end" />
  ) : (
    <div role="presentation" className="spectile-nav-section">
      {group.section}
    </div>
  )
}

const OperationTree = ({ onSelect }: { onSelect?: () => void }) => {
  const hash = useOperationHash()
  return (
    <Navigation.Tree className="spectile-nav" aria-label="Operations">
      <Navigation.Groups>
        {(group) => (
          <>
            <SectionLabel group={group} />
            <Navigation.Group group={group} className="spectile-nav-group">
              <Navigation.GroupToggle className="spectile-nav-heading">
                {groupLabel(group)}
              </Navigation.GroupToggle>
              <GroupItems>
                {group.operations.map((operation) => (
                  <Navigation.Item
                    key={operation.id}
                    operation={operation}
                    className="spectile-nav-item"
                    onClick={() => {
                      hash.write(operation.id, { push: true })
                      onSelect?.()
                    }}
                  >
                    <Operation.Method className="spectile-method" />
                    <Navigation.Highlight
                      text={operation.summary ?? operation.path}
                      className="spectile-nav-label"
                      data-mono={operation.summary ? undefined : ""}
                    />
                  </Navigation.Item>
                ))}
              </GroupItems>
            </Navigation.Group>
          </>
        )}
      </Navigation.Groups>
    </Navigation.Tree>
  )
}

/** Back to the API's description; only for specs that have an overview, and hidden while searching. */
const OverviewLink = ({ onSelect }: { onSelect?: () => void }) => {
  const { model } = useSpectile()
  const { active, query, setActive } = useNavigation()
  const hash = useOperationHash()
  if (!hasOverview(model) || query.trim() !== "") return null
  return (
    <button
      type="button"
      className="spectile-nav-item spectile-nav-overview"
      aria-current={active ? undefined : "page"}
      data-state={active ? "inactive" : "active"}
      onClick={() => {
        setActive(undefined)
        hash.clear()
        onSelect?.()
      }}
    >
      Overview
    </button>
  )
}

/** Search, a live result count and the operations grouped by tag. `onSelect` runs after a pick. */
export const OperationNavigation = ({
  onSelect,
  autoFocusSearch,
}: {
  onSelect?: () => void
  autoFocusSearch?: boolean
}) => (
  <>
    <Search placeholder="Search" autoFocus={autoFocusSearch} />
    <SearchResultCount />
    <OverviewLink onSelect={onSelect} />
    <SearchResults>
      <OperationTree onSelect={onSelect} />
    </SearchResults>
  </>
)

export const Logo = () => {
  const { logo } = useTheme()
  return logo ? <span className="spectile-logo">{logo}</span> : null
}

export const ApiHeading = () => (
  <div className="spectile-api-heading">
    <Logo />
    <Info.Title className="spectile-api-title" />
    <Info.Version className="spectile-version" />
  </div>
)

export const Sidebar = () => (
  <nav className="spectile-sidebar" aria-label="API reference">
    <div className="spectile-sidebar-inner">
      <ApiHeading />
      <OperationNavigation />
    </div>
  </nav>
)
