#!/usr/bin/env node
// Generates the "Social API" tab navigation for docs.json from the live
// OpenAPI spec — one icon-bearing group per tag, platform brand marks for
// platform tags. Re-run after the API adds endpoints so the reference stays
// in sync.
//
//   node scripts/build-api-nav.mjs            # fetch the live spec
//   node scripts/build-api-nav.mjs <file>     # use a local spec file
//
// Prints the JSON for the Social API tab to stdout.

import { readFileSync } from 'node:fs';

const SPEC_URL = 'https://api.postrun.ai/v1/openapi.json';

// tag → group label + icon + order. Platform groups use official self-hosted
// brand SVGs (logos/*.svg); the rest use Font Awesome names. Tokens is FIRST —
// minting a token is step zero.
const TAGS = {
  Tokens: { label: 'Tokens', icon: 'key', order: 0 },
  Profiles: { label: 'Profiles', icon: 'user', order: 1 },
  Connections: { label: 'Connections', icon: 'plug', order: 2 },
  Posts: { label: 'Posts', icon: 'paper-plane', order: 3 },
  Comments: { label: 'Comments', icon: 'comment', order: 4 },
  'Approval links': { label: 'Approval links', icon: 'circle-check', order: 5 },
  Media: { label: 'Media', icon: 'image', order: 6 },
  Links: { label: 'Links', icon: 'link', order: 7 },
  Analytics: { label: 'Analytics', icon: 'chart-line', order: 8 },
  TikTok: { label: 'TikTok', icon: '/logos/tiktok.svg', order: 9 },
  YouTube: { label: 'YouTube', icon: 'youtube', order: 10 },
  Webhooks: { label: 'Webhooks', icon: 'bell', order: 11 },
  Logs: { label: 'Logs', icon: 'list-check', order: 12 },
  Operations: { label: 'Operations', icon: 'magnifying-glass', order: 13 },
};

const METHOD_ORDER = { get: 0, post: 1, put: 2, patch: 3, delete: 4 };

async function loadSpec() {
  const arg = process.argv[2];
  if (arg) return JSON.parse(readFileSync(arg, 'utf8'));
  const res = await fetch(SPEC_URL);
  if (!res.ok) throw new Error(`spec fetch failed: ${res.status}`);
  return res.json();
}

function operations(spec) {
  const ops = [];
  for (const [path, methods] of Object.entries(spec.paths ?? {})) {
    for (const [method, op] of Object.entries(methods)) {
      if (!METHOD_ORDER.hasOwnProperty(method)) continue;
      ops.push({ path, method, tag: (op.tags ?? ['(untagged)'])[0] });
    }
  }
  return ops;
}

// Stable order within a group: by path, then by HTTP method.
function sortOps(ops) {
  return [...ops].sort(
    (a, b) =>
      a.path.localeCompare(b.path) ||
      METHOD_ORDER[a.method] - METHOD_ORDER[b.method],
  );
}

const ref = (op) => `${op.method.toUpperCase()} ${op.path}`;

function build(spec) {
  const byTag = new Map();
  for (const op of operations(spec)) {
    if (!byTag.has(op.tag)) byTag.set(op.tag, []);
    byTag.get(op.tag).push(op);
  }

  // Surface any tag we didn't map, so a new domain never silently vanishes.
  const unmapped = [...byTag.keys()].filter((t) => !TAGS[t]);
  if (unmapped.length) console.error('UNMAPPED TAGS (add to TAGS):', unmapped);

  const endpointGroups = Object.entries(TAGS)
    .sort((a, b) => a[1].order - b[1].order)
    .filter(([tag]) => byTag.get(tag)?.length)
    .map(([tag, cfg]) => ({
      group: cfg.label,
      icon: cfg.icon,
      pages: sortOps(byTag.get(tag)).map(ref),
    }));

  // The hand-written intro (`api-reference.mdx`) leads the tab, Stripe-style.
  const groups = [
    { group: 'Overview', icon: 'book', pages: ['api-reference'] },
    ...endpointGroups,
  ];

  return { tab: 'Social API', icon: 'share-nodes', openapi: SPEC_URL, groups };
}

const spec = await loadSpec();
process.stdout.write(JSON.stringify(build(spec), null, 2) + '\n');
