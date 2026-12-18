# @spectile/core

Turns an OpenAPI document into a simple, render-ready model. No UI, no framework.

```sh
npm install @spectile/core
```

## Quick start

```ts
import { normalize } from "@spectile/core"
import { loadSpec } from "@spectile/core/loader"

const { document, warnings } = await loadSpec("https://petstore3.swagger.io/api/v3/openapi.json")
const model = normalize(document)

model.operations // every endpoint, ready to render
model.webhooks // requests the API sends to you (OpenAPI 3.1)
```

Webhooks have the same shape as operations, with `kind: "webhook"` and their name in `path`. They don't inherit the document's `security` or `servers`, since the API sends them. Ids are unique across both lists; `findOperation(model, id)` looks in both.

## The two entry points

| Import                  | What it does                                        | Size    |
| ----------------------- | --------------------------------------------------- | ------- |
| `@spectile/core`        | `normalize`, `getSchema` and the model types        | small   |
| `@spectile/core/loader` | `loadSpec`: parses, bundles, upgrades and validates | ~390 KB |

The loader is separate because the parser is large. If you build the model ahead of time (on the server or at build time), the browser never needs it. In the browser you can load it on demand:

```ts
const { loadSpec } = await import("@spectile/core/loader")
```

## `loadSpec(input, options?)`

Reads a spec and returns one bundled OpenAPI 3.1 document.

- `input`: YAML or JSON text, a URL (string or `URL`), or an object. File paths aren't supported; in Node, read the file and pass the text.
- `options.validate`: check the document against the OpenAPI schema. Default `true`. Turn it off for large specs to save time.
- `options.fetch`: used for the spec's URL and for every URL it refers to. Pass your own to add headers or to allow only some hosts.
- `options.resolveExternal`: `false` fetches nothing. The input then has to be text or an object, and `$ref`s to URLs stay unresolved.
- A spec can make the loader fetch any URL it names. When you load specs you don't trust on a server, pass `resolveExternal: false` or a `fetch` that checks the host, so a spec can't reach your internal network.
- Swagger 2.0 and OpenAPI 3.0 are upgraded to 3.1 automatically.
- Returns `{ document, warnings }`. Validation problems become warnings; it throws when a spec URL can't be fetched (the error says why: the status, or the network failure) or when the input isn't an API description at all.
- Never changes the object you pass in.

## `normalize(document)`

Builds the `SpecModel`:

```ts
{
  info,            // { title, version, summary?, description? }
  externalDocs,    // { url, description? }, also on tags, operations and schemas
  operations,      // NormalizedOperation[]
  webhooks,        // NormalizedOperation[], with kind: "webhook"
  tags,            // [{ name, displayName?, description?, externalDocs? }]
  tagGroups,       // [{ name, tags }], from x-tagGroups
  securitySchemes, // apiKey, http, oauth2, openIdConnect, mutualTLS
  servers,         // [{ url, description?, variables }]
  warnings,        // problems found while normalizing
  document,        // the original document
}
```

Each operation is complete on its own, so you don't need to look anything up:

- `id`: the `operationId`, or a slug like `get-users-id` when there isn't one. Always unique.
- `method`, `path`, `summary`, `description`, `externalDocs`, `tags`, `deprecated`
- `parameters`: path-level and operation-level parameters, merged (the operation's win).
- `requestBody`, `responses`: each with its content types, schemas and examples, and for form bodies, the `encoding` of each property.
- `security`, `servers`: inherited from the top level when the operation doesn't set its own. `security: []` means "no auth".
- `callbacks`: the requests the API sends back later, each with its `name`, URL `expression`, `method`, `parameters`, `requestBody` and `responses`. Each response also lists its `links`.
- `codeSamples`: `{ lang, label?, source }` for each entry of `x-codeSamples`.

The model is plain JSON. You can `JSON.stringify` it, cache it, or send it from a server to the browser.

## `getSchema(model, ref)`

`listSchemas(model)` returns a `SchemaRef` for each schema under `components.schemas`, for a models page.

Schemas aren't expanded up front. Operations hold a `SchemaRef`:

```ts
{ pointer: "#/components/schemas/Pet", refName: "Pet", circular: false }
```

Call `getSchema` with it (or with a pointer string) to read one level:

```ts
const pet = getSchema(model, ref)
pet.types // ["object"]
pet.properties // [{ name, required, schema: SchemaRef }]
```

Children are `SchemaRef`s too, so you only resolve what you show. This is what makes circular schemas (a `User` with `friends: User[]`) safe: `circular: true` marks a reference back to a schema that's already being resolved.

Along the way it also:

- Keeps the schema's name in `refName`, so you can show `Pet` instead of `object`.
- Turns 3.0 `nullable: true` into `types: [..., "null"]`. Beside an `allOf` or `$ref`, where the types come from elsewhere, `getMergedSchema` adds it.
- Collects limits like `minLength` and `pattern` under `constraints`.
- Applies what's written next to a `$ref`, as OpenAPI 3.1 says: a property `{ "$ref": "#/…/Pet", "description": "The owner's pet" }` gets that description instead of `Pet`'s. The `SchemaRef` carries these in `annotations`, so pass the ref itself rather than `ref.pointer`. Parameters, responses and other referenced objects get the same for `summary` and `description`.
- Treats a `$ref` with keywords of its own, like `{ "$ref": "#/…/Pet", "properties": { "age": … } }`, as that schema plus `allOf: [Pet]`, which is what it means in OpenAPI 3.1.

## Building requests

Pure helpers for a "try it" feature or code samples. They build requests but never send them.

```ts
import { buildRequest, missingParameters, resolveServerUrl, toCurl } from "@spectile/core"

const request = buildRequest(model, operation, {
  serverUrl: resolveServerUrl(model.servers[0]), // fills in {variables} with their defaults
  parameters: { "path.petId": "7", "query.tags": ["a", "b"] },
  body: '{"name":"Rex"}',
  mediaType: "application/json",
  credentials: { apiKey: "secret" },
})
// { method: "POST", url: "https://…/pets/7?tags=a&tags=b", headers: {…}, body: "…" }

toCurl(request) // curl 'https://…' -H '…' --data-raw '…' (-X only when curl wouldn't pick the method itself, --globoff when the URL has [] or {})
toFetch(request) // JavaScript: const response = await fetch("https://…", { … })
toPython(request) // Python: response = requests.post("https://…", …)
```

- **Parameters** are keyed by `parameterKey(parameter)`, which is `"<in>.<name>"`. Arrays and objects follow the parameter's `style` and `explode`, as the OpenAPI spec says; a parameter defined with `content` is sent as one value in that media type. Empty values are left out. A required parameter without a value is written as `{name}` and listed in `request.placeholders`, so check `missingParameters` before sending.
- **Body** is text, or a `File` for a binary body, sent as is, except for form bodies. Without a `mediaType`, the body's first one is used. For `application/x-www-form-urlencoded` and `multipart/form-data`, pass an object of values (or JSON text) and it's encoded for you, following the media type's `encoding` (`contentType`, `style`, `explode`, `allowReserved`). Arrays become repeated fields. Objects become JSON in a multipart body, and are spread into fields of their own in a urlencoded one, as its default `form` style says.
- **Files**: in a multipart body, a value can be a `File` (or an array of them). Without files, `request.body` is text. With files, it's a list of text and files: send `new Blob(request.body)`, which keeps the boundary in the `Content-Type` header correct. Multipart requests also list their parts in `request.form`, which `toCurl` turns into `-F` / `--form-string` arguments.
- **One input per field**: `bodyFields(model, media)` lists a form or multipart body's properties: `{ name, required, schema, file, multiple, accept }`. A field is a file when its schema is binary (`format: binary`, or a `contentMediaType` without a `contentEncoding`) or its encoding names a non-text type. `fieldExamples(model, media)` gives starting text for the typed ones, `parseSchemaInput(model, field.schema, text)` turns text back into a value, and `missingFields(fields, values)` lists required ones still empty.
- **Credentials** are keyed by security scheme name. A token or API key is a string; HTTP Basic is `{ username, password }`. The first security requirement with every credential filled in is used.
- `missingParameters(operation, values)` lists required parameters that have no value.

`exampleFromSchema(model, schemaRef)` creates a sample value, e.g. to pre-fill a request body. It uses the schema's own examples and defaults first, then makes one up from the types and formats. It stops at circular references, and leaves out `readOnly` properties (or `writeOnly` ones with `{ usage: "response" }`).

## Warnings instead of errors

Broken references, duplicate operation ids and invalid parameters don't stop rendering. Each one becomes an `Issue`:

```ts
{ code: "unresolved-ref", message: "...", pointer: "#/paths/~1pets/get" }
```

Show them, log them or ignore them.

## Types

All model types are exported: `SpecModel`, `NormalizedOperation`, `SchemaNode`, `SchemaRef`, `Parameter`, `Response`, `SecurityScheme`, `Issue` and more.

```ts
import type { NormalizedOperation } from "@spectile/core"
```
