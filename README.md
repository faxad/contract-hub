# Contract Hub

Drop WSDL and XSD files into a folder. Contract Hub lists every service and operation with sample SOAP request and response payloads, and shows an auto-generated OpenAPI 3.0 spec beside them.

![Contract Hub operation view: SOAP request sample on the left, OpenAPI JSON sample on the right](docs/screenshot.png)

## Quick start

Requires Docker.

```bash
docker compose up --build -d
```

Open **http://localhost:8090**.

To stop it:

```bash
docker compose down
```

## Add a service

Copy the service folder (the WSDL plus its XSDs) into `catalogue/`:

```bash
cp -R ~/path/to/MyService catalogue/
```

It shows up in the browser within a few seconds, with no refresh needed. You can also drag files or folders onto the browser window, or click **Add files**.

- Keep each WSDL next to the XSDs it imports. Relative `schemaLocation` paths must resolve.
- Shared schemas can live in their own folder, for example `catalogue/shared/`.
- An XSD that nothing imports is listed as its own entry.
- To remove a service, delete its folder.

## Try the sample

```bash
cp -R examples/* catalogue/
```

This adds **ShippingService** (4 operations) and the shared schema it uses.

## Find things

Type in the search bar, or press `/` to focus it. Narrow the search with prefixes:

| Prefix | Example | Finds |
|---|---|---|
| `svc:` | `svc:shipping` | Services |
| `op:` | `op:track` | Operations |
| `field:` | `field:postal` | Fields by name or path |
| `type:` | `type:date` | Fields of a type, and schema types |
| `dir:` | `dir:response` | Fields in requests, responses or faults |

Combine them freely, e.g. `op:create field:weight`. The sidebar also filters by folder and protocol.

## Logged examples

Drop CSV (or TSV) exports of real calls into `logs/`. Each row is matched to an operation and shown in an **Examples** section under that operation: the logged SOAP XML next to the OpenAPI JSON, in the same layout as the samples. Files reload automatically when they're added, changed or removed.

- **Required columns:** `Service`, `Operation`, and `Request` and/or `Response`. Header names are case-insensitive. `Request Extra`, `Request Extra 2`… are appended to `Request` (the same for `Response`) for payloads split across cells.
- **Optional columns:** `Request Timestamp`, `Response Timestamp`, `Channel`, `Server`, `Error Type`, `Error Message`, `Error Number`. These are shown with each example.
- **Matching:** a row is matched by service and operation name. If that fails, it's matched by the request's root element. Rows that match nothing are listed under Problems.
- A bare SOAP body is wrapped in an envelope for display, and JSON is converted using the operation's schema, so lists are arrays and numbers are numbers.
- Use ◀ ▶ or the picker to step through examples; the newest is shown first.
- **Search** an operation's examples with the box above them. Every keyword must appear somewhere in the call (request, response, channel, server, status or error). Use `"quoted phrases"` for exact text and `field: value` (or `field=value`) to match the value of an element, attribute or JSON property. The value matches partially and ignores case, so `CurrentStatus: deliv` finds `DELIVERED`; quote values with spaces: `City: "Dubai Hub"`. Tick **Exact match** to require whole words and whole field values (with or without quotes), so `deliv` no longer finds `DELIVERED`; case is still ignored. Matches are highlighted in both panes. The status filter narrows to OK, SOAP fault or error calls.

Columns such as user, customer, IP and session IDs are never shown or sent to the browser. The payloads themselves are shown as logged, though, so anyone who can open Contract Hub can read them. `logs/` is ignored by git.

## Try it

Every operation has a **Try it** section under its examples, for sending a real request.

- **Server URI:** set up environments once on the **Settings** page: click the environment button in the top bar. Each environment has a name, a server URI and headers sent with every call, such as `Authorization`. Pick the active one there or in Try it. Environments are saved in your browser only.
- **URL:** by default the server URI replaces the host of the WSDL's `soap:address` and keeps its path. For example, `https://sit:8443` with `https://soa.acme-commerce.com/shipping/v1` gives `https://sit:8443/shipping/v1`. Untick **Append each service's WSDL endpoint path** to use the URI as is. **No environment** calls the WSDL address unchanged.
- **Payload:** **SOAP** sends the sample envelope generated from the spec, with `Content-Type` and `SOAPAction` set. **JSON** posts the sample JSON to the REST facade path, for services behind a REST gateway. The URL, headers and body can all be edited. **Use selected example** loads the request of the example picked above, and **Reset to sample** starts again.
- **Send** (or Ctrl/⌘ + Enter) shows the status, time, size and headers. The response appears as XML and JSON side by side, like the examples.
- **Built-in mock:** on Settings, **Add built-in mock** adds an environment that answers every operation with its sample response. Use it to try things without a backend.

Calls are sent by the Contract Hub server, not your browser, so CORS doesn't get in the way. Anyone who can open Contract Hub can make it call any host it can reach, so set `INVOKE_ALLOWED_HOSTS` on shared installs. In Docker, use `host.docker.internal` instead of `localhost` for services on your machine. Tick **Allow self-signed certificates** for test servers with their own certificates.

## Favorites

Click the ☆ next to any service, operation, element or logged example to pin it. Favorites appear at the top of the sidebar and on the dashboard. They are saved in your browser, so each person keeps their own list.

## Operation view

- **Left:** a sample SOAP envelope and a field table with types, occurrence and constraints.
- **Right:** a sample JSON body and the OpenAPI spec for that operation.
- Switch between **Request**, **Response** and each **Fault**, and between SOAP 1.1 and 1.2.

The service page links to **Swagger UI** and to the full spec as YAML or JSON.

## Run without Docker

Requires Node 20+.

```bash
npm install
npm start          # watches ./catalogue on port 8090
npm run demo       # serves ./examples instead
```

## Settings

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `8090` | HTTP port |
| `CATALOGUE_DIR` | `./catalogue` | Folder to watch |
| `LOGS_DIR` | `./logs` | Folder of CSV/TSV call logs shown as examples |
| `WATCH_INTERVAL` | `2000` | Fallback folder scan interval, in ms |
| `MAX_UPLOAD_MB` | `20` | Upload size limit per file |
| `INVOKE_ENABLED` | `true` | Set to `false` to turn off Try it |
| `INVOKE_ALLOWED_HOSTS` | any | Hosts Try it may call, comma-separated; `*.example.com` covers subdomains |
| `INVOKE_TIMEOUT_MS` | `30000` | Longest a Try it call may take |

To use another port with Docker, change `"8090:8090"` in `docker-compose.yml` to, for example, `"9000:8090"`.

## Troubleshooting

| Problem | Fix |
|---|---|
| `port is already allocated` | Another app is using 8090. Stop it or change the port as shown above. |
| A dropped service doesn't appear | Check that it's inside *this project's* `catalogue/` folder, then click **Rescan** on the dashboard. |
| The footer shows problems | Open the dashboard to see which file failed: usually invalid XML or a missing imported XSD. |
| Remote imports (`http://…`) are reported | They are not downloaded. Save those schemas into the folder and point `schemaLocation` at them. |

## API

| Endpoint | Returns |
|---|---|
| `GET /api/catalogue` | All services and problems |
| `GET /api/services/:id` | Operations, samples and field tables |
| `GET /api/services/:id/openapi.yaml` (or `.json`) | Full OpenAPI spec |
| `GET /api/search?q=…&kind=field` | Search results |
| `GET /api/services/:id/operations/:op/examples?q=…&status=…` | Logged examples (metadata), optionally filtered |
| `GET /api/services/:id/operations/:op/examples/:n` | One example, rendered as XML and JSON |
| `POST /api/services/:id/operations/:op/invoke` | Send a request: `{url, headers, body}`. Returns status, headers, body and XML/JSON views |
| `GET /api/invoke/config` | Whether Try it is enabled, and the allowed hosts |
| `POST /mock/…` | Built-in mock: the sample response for the operation the request targets |
| `POST /api/upload` | Upload files (multipart `files`) |
| `POST /api/rescan` | Force a rescan |
