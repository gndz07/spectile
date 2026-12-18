import { describe, expect, it } from "vitest"
import { type HttpRequest, listSchemas, normalize, toFetch, toPython } from "../src"

const json: HttpRequest = {
  method: "POST",
  url: "https://api.example.com/pets?limit=2",
  headers: { Authorization: "Bearer t", "Content-Type": "application/json" },
  body: '{"name":"Rex","tags":[true,null]}',
}

const file = { name: "me.png", type: "image/png", size: 3, slice: () => "" }

const upload: HttpRequest = {
  method: "PUT",
  url: "/upload",
  headers: { "Content-Type": "multipart/form-data; boundary=x" },
  body: ["--x", file],
  form: [
    { name: "photo", value: file, contentType: "image/png" },
    { name: "note", value: "hi" },
  ],
}

describe("toFetch", () => {
  it("writes a bare call for a plain GET", () => {
    expect(toFetch({ method: "GET", url: "/pets", headers: {} })).toBe(
      'const response = await fetch("/pets")',
    )
  })

  it("writes JSON bodies as a literal", () => {
    expect(toFetch(json)).toBe(
      [
        'const response = await fetch("https://api.example.com/pets?limit=2", {',
        '  method: "POST",',
        "  headers: {",
        '    "Authorization": "Bearer t",',
        '    "Content-Type": "application/json"',
        "  },",
        "  body: JSON.stringify({",
        '    "name": "Rex",',
        '    "tags": [',
        "      true,",
        "      null",
        "    ]",
        "  }),",
        "})",
      ].join("\n"),
    )
  })

  it("keeps the commas when a value holds a URL", () => {
    expect(
      toFetch({
        method: "POST",
        url: "/hooks",
        headers: { Origin: "https://example.com" },
        body: "https://example.com/done",
      }),
    ).toBe(
      [
        'const response = await fetch("/hooks", {',
        '  method: "POST",',
        "  headers: {",
        '    "Origin": "https://example.com"',
        "  },",
        '  body: "https://example.com/done",',
        "})",
      ].join("\n"),
    )
  })

  it("names a file sent as the whole body in a comment", () => {
    expect(
      toFetch({ method: "PUT", url: "/avatar", headers: {}, body: [file] }).split("\n")[2],
    ).toBe("  body: file, // me.png")
  })

  it("builds form data and leaves the content type to the browser", () => {
    expect(toFetch(upload)).toBe(
      [
        "const form = new FormData()",
        'form.append("photo", file) // me.png',
        'form.append("note", "hi")',
        "",
        'const response = await fetch("/upload", {',
        '  method: "PUT",',
        "  body: form,",
        "})",
      ].join("\n"),
    )
  })
})

describe("toPython", () => {
  it("writes JSON bodies as a Python literal", () => {
    expect(toPython(json)).toBe(
      [
        "import requests",
        "",
        "response = requests.post(",
        '    "https://api.example.com/pets?limit=2",',
        "    headers={",
        '        "Authorization": "Bearer t",',
        "    },",
        "    json={",
        '        "name": "Rex",',
        '        "tags": [',
        "            True,",
        "            None,",
        "        ],",
        "    },",
        ")",
      ].join("\n"),
    )
  })

  it("sends multipart parts as files and unusual methods by name", () => {
    expect(toPython(upload)).toContain('("photo", ("me.png", open("me.png", "rb"), "image/png")),')
    expect(toPython(upload)).toContain('("note", (None, "hi")),')
    expect(toPython({ method: "TRACE", url: "/x", headers: {} })).toBe(
      'import requests\n\nresponse = requests.request(\n    "TRACE",\n    "/x",\n)',
    )
  })
})

describe("x-tagGroups", () => {
  it("are read as sections of tag names", () => {
    const model = normalize({
      openapi: "3.1.0",
      info: { title: "t", version: "1" },
      "x-tagGroups": [{ name: "People", tags: ["users", 3] }, { tags: ["x"] }],
    })
    expect(model.tagGroups).toEqual([{ name: "People", tags: ["users"] }])
  })
})

describe("listSchemas", () => {
  it("lists the named schemas in order", () => {
    const model = normalize({
      openapi: "3.1.0",
      info: { title: "t", version: "1" },
      components: { schemas: { Pet: { type: "object" }, Owner: { type: "object" } } },
    })
    expect(listSchemas(model)).toEqual([
      { pointer: "#/components/schemas/Pet", refName: "Pet", circular: false },
      { pointer: "#/components/schemas/Owner", refName: "Owner", circular: false },
    ])
    expect(listSchemas(normalize({ openapi: "3.1.0" }))).toEqual([])
  })
})

describe("callbacks and links", () => {
  it("are read with their requests and targets", () => {
    const [operation] = normalize({
      openapi: "3.1.0",
      info: { title: "t", version: "1" },
      paths: {
        "/subscriptions": {
          post: {
            callbacks: {
              onEvent: {
                "{$request.body#/url}": {
                  post: {
                    summary: "Event",
                    requestBody: {
                      content: { "application/json": { schema: { type: "object" } } },
                    },
                    responses: { "200": { description: "Received" } },
                  },
                },
              },
            },
            responses: {
              "201": {
                description: "Created",
                links: {
                  get: { operationId: "getSubscription", parameters: { id: "$response.body#/id" } },
                },
              },
            },
          },
        },
      },
    }).operations
    expect(operation!.callbacks).toMatchObject([
      {
        name: "onEvent",
        expression: "{$request.body#/url}",
        method: "post",
        summary: "Event",
        requestBody: { content: [{ mediaType: "application/json" }] },
        responses: [{ status: "200" }],
      },
    ])
    expect(operation!.responses[0]!.links).toEqual([
      {
        name: "get",
        operationId: "getSubscription",
        operationRef: undefined,
        description: undefined,
        parameters: { id: "$response.body#/id" },
      },
    ])
  })
})

describe("x-codeSamples", () => {
  it("are read from either spelling", () => {
    const sample = { lang: "Go", label: "Go SDK", source: "client.Pets()" }
    const model = normalize({
      openapi: "3.1.0",
      info: { title: "t", version: "1" },
      paths: {
        "/a": { get: { "x-codeSamples": [sample, { lang: "none" }], responses: {} } },
        "/b": { get: { "x-code-samples": [{ label: "Ruby", source: "x" }], responses: {} } },
      },
    })
    expect(model.operations.map(({ codeSamples }) => codeSamples)).toEqual([
      [sample],
      [{ lang: "Ruby", label: "Ruby", source: "x" }],
    ])
  })
})
