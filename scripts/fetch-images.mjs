// Amazon Creators API で商品画像のURLを取ってきて data/<genre>/items.json に書き込む
// GitHub Actions から1日1回実行する。認証情報は GitHub Secrets から環境変数で受け取る
import { readFile, writeFile, readdir } from "node:fs/promises";

const { CREATORS_CLIENT_ID, CREATORS_CLIENT_SECRET, CREATORS_VERSION = "3.3", PARTNER_TAG } = process.env;
if (!CREATORS_CLIENT_ID || !CREATORS_CLIENT_SECRET || !PARTNER_TAG) {
  console.error("Secrets（CREATORS_CLIENT_ID / CREATORS_CLIENT_SECRET / PARTNER_TAG）が設定されていません");
  process.exit(1);
}

// 認証情報のバージョンでトークンの取得先が変わる（日本は 3.3）
const TOKEN_HOSTS = { "3.1": "api.amazon.com", "3.2": "api.amazon.co.uk", "3.3": "api.amazon.co.jp" };
const tokenHost = TOKEN_HOSTS[CREATORS_VERSION];
if (!tokenHost) {
  console.error(`認証情報のバージョン ${CREATORS_VERSION} には未対応です（3.1〜3.3）`);
  process.exit(1);
}
const MARKETPLACE = "www.amazon.co.jp";
const API = "https://creatorsapi.amazon/catalog/v1/getItems";

async function getToken() {
  const res = await fetch(`https://${tokenHost}/auth/o2/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      grant_type: "client_credentials",
      client_id: CREATORS_CLIENT_ID,
      client_secret: CREATORS_CLIENT_SECRET,
      scope: "creatorsapi::default"
    })
  });
  if (!res.ok) throw new Error(`トークン取得に失敗: ${res.status} ${await res.text()}`);
  return (await res.json()).access_token;
}

// レスポンスの中から画像URLを探す（大→中→小の順）
function pickImage(item) {
  const p = item?.images?.primary ?? item?.Images?.Primary ?? {};
  for (const size of ["large", "medium", "small", "Large", "Medium", "Small"]) {
    const url = p[size]?.url ?? p[size]?.URL;
    if (url) return url;
  }
  return null;
}
const asinOf = item => item?.asin ?? item?.ASIN;

async function getItems(token, asins) {
  const res = await fetch(API, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", "x-marketplace": MARKETPLACE },
    body: JSON.stringify({
      itemIds: asins,
      itemIdType: "ASIN",
      marketplace: MARKETPLACE,
      partnerTag: PARTNER_TAG,
      resources: ["images.primary.large", "images.primary.medium"]
    })
  });
  if (!res.ok) throw new Error(`GetItems に失敗: ${res.status} ${await res.text()}`);
  const body = await res.json();
  return body?.itemsResult?.items ?? body?.ItemsResult?.Items ?? [];
}

const token = await getToken();
const genres = (await readdir("data", { withFileTypes: true })).filter(d => d.isDirectory()).map(d => d.name);
let failed = 0;

for (const genre of genres) {
  const path = `data/${genre}/items.json`;
  const data = JSON.parse(await readFile(path, "utf8"));
  const asins = [...new Set(data.items.map(i => i.asin).filter(Boolean))];
  const found = {};
  for (let i = 0; i < asins.length; i += 10) { // 1回10件まで
    for (const item of await getItems(token, asins.slice(i, i + 10))) {
      const url = pickImage(item);
      if (asinOf(item) && url) found[asinOf(item)] = url;
    }
  }
  for (const it of data.items) {
    if (found[it.asin]) it.image = found[it.asin];
    else { delete it.image; failed++; console.warn(`画像なし: ${genre} ${it.id} ${it.asin}`); }
  }
  data.imagesUpdatedAt = new Date().toISOString();
  await writeFile(path, JSON.stringify(data, null, 1) + "\n");
  console.log(`${genre}: ${Object.keys(found).length}/${asins.length} 件の画像を取得`);
}
if (failed) console.warn(`画像が取れなかった商品: ${failed} 件（ASINが販売終了の可能性）`);
