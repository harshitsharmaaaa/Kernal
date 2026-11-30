# Netlify apt/Ladybird install fix

## Symptom

On `https://nonkernal.netlify.app/`, `sudo apt-get update` and the Ladybird
installer failed with lines like:

```
Err:2 http://apt.ladybird.org noble InRelease
  403  Forbidden [IP: 198.51.100.3 80]
```

The original `https://unkernel.dev/` succeeded.

## Cause

The guest's plain-HTTP routes are answered in the page with `fetch()`
(`js/core/net-fetch.ts`, `web/src/config.ts`). They previously targeted
`https://mirror.unkernel.dev/...` directly. That mirror returns
`403 Origin not allowed` for:

- any CORS preflight (`OPTIONS`) from an origin other than `unkernel.dev`
  (apt triggers this with `If-Modified-Since` / `If-None-Match`), and
- uncached mirror paths requested without an allowed `Origin` header.

Cached files such as `InRelease` sometimes still loaded, which made the
failure look intermittent. The `198.51.100.x` address is the reserved address
that `fetchRoutes()` assigns to the routed host name, not a real server.

## Fix

Route the apt hosts through the deployment's own origin, then proxy to the
real upstream repositories server-side so no browser CORS check is involved:

- `web/src/config.ts`: `DEFAULT_ROUTES` uses same-origin paths `/deb`,
  `/ladybird`, `/mirror`.
- `web/vite.config.ts`: an early dev-server middleware proxies those paths to
  `https://deb.debian.org`, `https://apt.ladybird.org` and the mirror.
- `web/public/_redirects`: Netlify proxies the same paths to those upstreams
  with `200` rewrites.

`/mirror` sends `Origin: https://unkernel.dev` to satisfy the mirror's
allowlist. Wisp settings are unchanged; apt only uses the routed hosts.
The dev middleware buffers each upstream response instead of piping a stream,
so an aborted upstream response cannot emit an unhandled error and crash Vite.

## Validation

From `http://localhost:8082/` (a non-`unkernel.dev` origin):

- `sudo apt-get update`: fetched 10.2 MB of Debian indexes successfully.
- Ladybird installer: installed all 57 packages and launched a
  `Welcome - Ladybird Alpha` Wayland window. No failed requests or console
  errors.

Redeploy after pulling this change so Netlify picks up `_redirects`.
