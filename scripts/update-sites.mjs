#!/usr/bin/env node
// 현재 접속 가능한 사이트 주소를 찾아 sites.json 을 갱신한다.
// GitHub Actions 에서 주기적으로 실행되며, 바뀐 내용이 있을 때만 파일을 쓴다.
// 확인에 실패하면(차단·타임아웃 등) 기존 값을 그대로 둔다.

import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const FILE = fileURLToPath(new URL("../sites.json", import.meta.url));
const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
const TIMEOUT_MS = 12000;
const LOOKAHEAD = 3; // 알려진 가장 큰 번호 뒤로 몇 개까지 더 찔러 볼지

async function get(url) {
  try {
    const res = await fetch(url, {
      headers: { "user-agent": UA, "accept-language": "ko-KR,ko;q=0.9" },
      redirect: "follow",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return res;
  } catch {
    return null;
  }
}

const hostOf = (url) => new URL(url).hostname.toLowerCase();
const numOf = (url) => Number(hostOf(url).match(/(\d+)\.[a-z]+$/)?.[1] ?? 0);
const uniq = (list) => [...new Set(list)];

// ── 티비몬 ─────────────────────────────────────────────
// 주소가 tvmon<번호>.com 형태로 바뀐다. 주차(광고) 도메인으로 넘어가는 경우가
// 있으므로, 응답 주소와 본문 내용까지 확인해서 진짜 사이트인지 가린다.
const TVMON_HOST = /^(?:www\.)?tvmon\d*\.(?:com|org)$/;

async function isTvmon(url) {
  const res = await get(url);
  if (!res || !res.ok) return false;
  if (!TVMON_HOST.test(hostOf(res.url))) return false;
  const html = await res.text().catch(() => "");
  return html.includes("티비몬") && html.includes("g5_bbs_url");
}

async function resolveTvmon(prev) {
  const known = uniq([prev.url, ...(prev.candidates ?? [])].filter(Boolean));
  const max = Math.max(1, ...known.map(numOf));
  const guesses = [];
  for (let n = 1; n <= max + LOOKAHEAD; n++) guesses.push(`https://tvmon${n}.com/`);
  const all = uniq([...known, ...guesses]);

  const alive = [];
  await Promise.all(
    all.map(async (url) => {
      if (await isTvmon(url)) alive.push(url);
    }),
  );
  if (alive.length === 0) return null;

  alive.sort((a, b) => numOf(a) - numOf(b));
  // 쓰던 주소가 살아 있으면 유지하고, 죽었으면 그보다 큰 번호 중 가장 가까운 것으로 옮긴다.
  const current = alive.includes(prev.url)
    ? prev.url
    : (alive.find((u) => numOf(u) > numOf(prev.url ?? "https://tvmon0.com/")) ?? alive[0]);
  return { url: current, candidates: [current, ...alive.filter((u) => u !== current)] };
}

// ── 짭플릭스 ───────────────────────────────────────────
// 주소 안내 페이지에 올라온 zzap<번호>.com 중 가장 큰 번호가 최신 주소다.
// 본 사이트는 자동 접속을 막으므로 파비콘이 열리는지로 살아 있는지 본다.
const ZZAP_GUIDE = "https://linkchak.com/index.html";

async function isZzapAlive(url) {
  const res = await get(new URL("favicon.ico", url).href);
  return Boolean(res?.ok && (res.headers.get("content-type") ?? "").startsWith("image/"));
}

async function resolveZzapflix(prev) {
  const found = [];
  const guide = await get(ZZAP_GUIDE);
  if (guide?.ok) {
    const html = await guide.text().catch(() => "");
    for (const m of html.matchAll(/https?:\/\/(zzap\d+\.com)/gi)) {
      found.push(`https://${m[1].toLowerCase()}/`);
    }
  }
  console.log(`  안내 페이지: ${guide ? guide.status : "접속 실패"}, 찾은 주소 ${uniq(found).length}개`);

  // 안내 페이지에 올라온 주소는 그 자체가 공식 안내이므로 그대로 믿는다.
  // (본 사이트가 자동 접속을 막아 여기서는 살아 있는지 확인할 수 없는 경우가 많다.)
  const listed = uniq(found).sort((a, b) => numOf(b) - numOf(a));
  if (listed.length > 0) {
    return { url: listed[0], candidates: listed.slice(0, 3) };
  }

  // 안내 페이지를 못 읽었으면, 알려진 번호와 그다음 번호들 중 살아 있는 것을 찾는다.
  const known = uniq([prev.url, ...(prev.candidates ?? [])].filter(Boolean));
  const max = Math.max(0, ...known.map(numOf));
  const guesses = [];
  if (max > 0) {
    for (let n = max + 1; n <= max + LOOKAHEAD; n++) guesses.push(`https://zzap${n}.com/`);
  }
  const alive = [];
  await Promise.all(
    uniq([...known, ...guesses]).map(async (url) => {
      if (await isZzapAlive(url)) alive.push(url);
    }),
  );
  if (alive.length === 0) return null;

  alive.sort((a, b) => numOf(b) - numOf(a));
  return { url: alive[0], candidates: alive.slice(0, 3) };
}

// ── 실행 ───────────────────────────────────────────────
const before = JSON.parse(await readFile(FILE, "utf8"));
const [tvmon, zzapflix] = await Promise.all([
  resolveTvmon(before.tvmon ?? {}),
  resolveZzapflix(before.zzapflix ?? {}),
]);

const after = {
  ...before,
  tvmon: tvmon ?? before.tvmon,
  zzapflix: zzapflix ?? before.zzapflix,
};

console.log(`티비몬   : ${tvmon ? tvmon.candidates.join(", ") : "확인 실패 — 기존 값 유지"}`);
console.log(`짭플릭스 : ${zzapflix ? zzapflix.candidates.join(", ") : "확인 실패 — 기존 값 유지"}`);

const strip = ({ updated, ...rest }) => JSON.stringify(rest);
if (strip(after) === strip(before)) {
  console.log("변경 없음");
} else {
  after.updated = new Date().toISOString();
  await writeFile(FILE, JSON.stringify(after, null, 2) + "\n");
  console.log("sites.json 갱신");
}
