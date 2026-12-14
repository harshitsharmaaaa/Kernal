// SPDX-License-Identifier: MIT
// Copyright (C) 2026 Pooya Parsa <pooya@pi0.io>
// /release/<tag>/<file> and /mirror/github/<owner>/<repo>/releases/download/
// <tag>/<file>: a release's files fetched server-side from GitHub, for a
// page built with a relative KW_MIRROR (/release, netlify.toml) or for the
// guest's mirror-routed GitHub downloads (web/src/config.ts DEFAULT_ROUTES).
//
// Why a handler and not a redirect proxy: mirror.unkernel.dev answers 403
// to origins it does not know (unkernel.dev, localhost, LAN, *.vercel.app),
// which includes every Netlify origin, and GitHub serves release assets
// without CORS -- its 302 to a signed Azure URL that a browser following
// it cross-origin cannot read. A Netlify _redirects 200 proxy does not
// fetch the target either: it passes the 302 through. So the server
// fetches here (redirects followed, Range forwarded: the distro images
// are read by 206 ranges whose ETag must not change, js/core/block.ts
// HttpBase) and answers same-origin. Only the page's own files (by name)
// on /release, and only releases/download paths on /mirror/github, are
// proxied -- this is not an open proxy. Release assets are immutable, so
// the answer is cached for a year (the mirror does the same).
import { defineHandler } from "nitro";
import { IMMUTABLE } from "./range.ts";

const RELEASE = "https://github.com/pithings/unkernel/releases/download";
/** The files page.json names for a release (web/scripts/page-assets.ts), plus the bundle itself. */
const FILES = new Set([
	"unkernel.wasm", "unkernel.wasm.gz", "unkernel-up.wasm", "unkernel-up.wasm.gz",
	"unkernel-smp.wasm", "unkernel-smp.wasm.gz", "virgl.mjs", "virgl.wasm", "virgl.wasm.gz",
	"kwvk-naga.wasm", "kwvk-naga.wasm.gz",
]);
const IMAGE = /^[a-z0-9]+\.(?:erofs|ext4)$/;

/** The GitHub URL for a /release or /mirror/github path, or null when it is not one of the proxied files. */
function target(path: string): string | null {
	const rel = /^\/release\/([A-Za-z0-9._-]+)\/([A-Za-z0-9._-]+)$/.exec(path);
	if (rel) return FILES.has(rel[2]!) || IMAGE.test(rel[2]!) ? `${RELEASE}/${rel[1]}/${rel[2]}` : null;
	const gh = /^\/mirror\/github\/([\w.-]+)\/([\w.-]+)\/releases\/download\/([^/]+)\/([^/]+)$/.exec(path);
	return gh ? `https://github.com/${gh[1]}/${gh[2]}/releases/download/${gh[3]}/${gh[4]}` : null;
}

export default defineHandler(async (event) => {
	const url = target(event.url.pathname);
	if (event.req.method !== "GET" && event.req.method !== "HEAD") {
		return new Response("GET or HEAD only\n", { status: 405, headers: { allow: "GET, HEAD", "cache-control": "no-store" } });
	}
	if (!url) return new Response("no such release file\n", { status: 404, headers: { "cache-control": "no-store", "content-type": "text/plain; charset=utf-8" } });
	const headers: Record<string, string> = {};
	for (const h of ["range", "if-range", "if-none-match", "if-modified-since"]) {
		const v = event.req.headers.get(h);
		if (v) headers[h] = v;
	}
	let r: Response;
	try {
		r = await fetch(url, { method: event.req.method === "HEAD" ? "HEAD" : "GET", headers, redirect: "follow" });
	} catch (e) {
		return new Response(`fetching ${url} failed: ${(e as Error).message}\n`, { status: 502, headers: { "cache-control": "no-store", "content-type": "text/plain; charset=utf-8" } });
	}
	const out = new Headers({
		"cross-origin-opener-policy": "same-origin",
		"cross-origin-embedder-policy": "require-corp",
		"cross-origin-resource-policy": "same-origin",
		"cache-control": IMMUTABLE,
		"accept-ranges": "bytes",
	});
	for (const h of ["content-length", "content-range", "etag", "last-modified", "content-type"]) {
		const v = r.headers.get(h);
		if (v !== null) out.set(h, v);
	}
	// GitHub serves virgl.mjs as application/octet-stream; imported as a
	// module (the guest GL renderer, js/core/gl.ts) it must be JavaScript.
	if (event.url.pathname.endsWith("/virgl.mjs")) out.set("content-type", "text/javascript; charset=utf-8");
	return new Response(event.req.method === "HEAD" ? null : r.body, { status: r.status, headers: out });
});
