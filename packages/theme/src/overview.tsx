import type { SecurityScheme, SpecModel } from "@spectile/core"
import { Info, Markdown, useSpectile } from "@spectile/react"
import { DocsLink, Heading, SectionTitle } from "./bits"
import { useTheme } from "./context"

/** A spec with something to say before its operations: a description, or how to authenticate. */
export const hasOverview = ({ info, securitySchemes }: SpecModel) =>
  Boolean(info.description) || securitySchemes.length > 0

const HTTP_SCHEMES: Record<string, string> = { bearer: "Bearer token", basic: "Basic auth" }

export const schemeLabel = (scheme: SecurityScheme) => {
  switch (scheme.type) {
    case "apiKey":
      return `API key in the ${scheme.paramName} ${scheme.in === "query" ? "query parameter" : scheme.in}`
    case "http":
      return HTTP_SCHEMES[scheme.scheme.toLowerCase()] ?? `HTTP ${scheme.scheme}`
    case "oauth2":
      return "OAuth 2.0"
    case "openIdConnect":
      return "OpenID Connect"
    case "mutualTLS":
      return "Mutual TLS"
  }
}

const Servers = () => {
  const { servers } = useSpectile().model
  if (servers.length === 0) return null
  return (
    <section className="spectile-section">
      <SectionTitle>Servers</SectionTitle>
      <div role="list" className="spectile-rows">
        {servers.map(({ url, description }) => (
          <div key={url} role="listitem" className="spectile-row">
            <div className="spectile-row-line">
              <code className="spectile-name">{url}</code>
            </div>
            <Markdown source={description} className="spectile-description spectile-prose" />
          </div>
        ))}
      </div>
    </section>
  )
}

const Authentication = () => {
  const { securitySchemes } = useSpectile().model
  if (securitySchemes.length === 0) return null
  return (
    <section className="spectile-section">
      <SectionTitle>Authentication</SectionTitle>
      <div role="list" className="spectile-rows">
        {securitySchemes.map((scheme) => (
          <div key={scheme.name} role="listitem" className="spectile-row">
            <div className="spectile-row-line">
              <span className="spectile-name">{scheme.name}</span>
              <span className="spectile-type">{schemeLabel(scheme)}</span>
            </div>
            <Markdown source={scheme.description} className="spectile-description spectile-prose" />
          </div>
        ))}
      </div>
    </section>
  )
}

/** What the reference opens on when no operation is picked: the API's description, servers and authentication. */
export const Overview = () => {
  const { model } = useSpectile()
  const Content = useTheme().mainLandmark ? "main" : "div"
  return (
    <div className="spectile-operation-page" data-overview="">
      <Content className="spectile-content">
        <header className="spectile-overview-header">
          <Heading className="spectile-operation-title">
            <Info.Title />
          </Heading>
          <Info.Version className="spectile-version" />
          <Info.Summary className="spectile-muted" />
          <Info.Description className="spectile-operation-description spectile-prose" />
          <DocsLink externalDocs={model.externalDocs} />
        </header>
        <Servers />
        <Authentication />
      </Content>
    </div>
  )
}
