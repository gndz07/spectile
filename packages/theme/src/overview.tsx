import {
  type OAuthFlow,
  type OAuthFlowType,
  type SecurityScheme,
  type SpecModel,
  listSchemas,
} from "@spectile/core"
import { Info, Markdown, useSpectile } from "@spectile/react"
import { DocsLink, Heading, SectionTitle } from "./bits"
import { useMemo } from "react"
import { useTheme } from "./context"
import { Disclosure } from "./presence"
import { SchemaView } from "./schema"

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

const FLOW_LABELS: Record<OAuthFlowType, string> = {
  implicit: "Implicit",
  password: "Password",
  clientCredentials: "Client credentials",
  authorizationCode: "Authorization code",
}

const Detail = ({ name, value }: { name: string; value?: string }) =>
  value === undefined ? null : (
    <div>
      <dt>{name}</dt>
      <dd>{value}</dd>
    </div>
  )

const Flow = ({ flow }: { flow: OAuthFlow }) => {
  const scopes = Object.entries(flow.scopes)
  return (
    <div className="spectile-flow">
      <dl className="spectile-headers">
        <Detail name="Flow" value={FLOW_LABELS[flow.type]} />
        <Detail name="Authorization URL" value={flow.authorizationUrl} />
        <Detail name="Token URL" value={flow.tokenUrl} />
        <Detail name="Refresh URL" value={flow.refreshUrl} />
      </dl>
      {scopes.length > 0 && (
        <ul className="spectile-scopes" aria-label="Scopes">
          {scopes.map(([scope, description]) => (
            <li key={scope}>
              <code className="spectile-value">{scope}</code> {description}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Where to get a token and what it can be scoped to. */
const SchemeDetails = ({ scheme }: { scheme: SecurityScheme }) => {
  if (scheme.type === "oauth2")
    return scheme.flows.map((flow) => <Flow key={flow.type} flow={flow} />)
  const details =
    scheme.type === "openIdConnect"
      ? { name: "Discovery URL", value: scheme.openIdConnectUrl }
      : scheme.type === "http" && scheme.bearerFormat
        ? { name: "Token format", value: scheme.bearerFormat }
        : undefined
  return details ? (
    <dl className="spectile-headers">
      <Detail {...details} />
    </dl>
  ) : null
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
            <SchemeDetails scheme={scheme} />
          </div>
        ))}
      </div>
    </section>
  )
}

/** Every named schema, closed until asked for. */
const Schemas = () => {
  const { model } = useSpectile()
  const schemas = useMemo(() => listSchemas(model), [model])
  if (schemas.length === 0) return null
  return (
    <section className="spectile-section">
      <SectionTitle>Schemas</SectionTitle>
      <div className="spectile-schemas">
        {schemas.map((schema) => (
          <Disclosure
            key={schema.pointer}
            label={<span className="spectile-name">{schema.refName}</span>}
          >
            <SchemaView schema={schema} label={`${schema.refName} schema`} />
          </Disclosure>
        ))}
      </div>
    </section>
  )
}

/** What the reference opens on when no operation is picked: the API's description, servers, authentication and schemas. */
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
        <Schemas />
      </Content>
    </div>
  )
}
