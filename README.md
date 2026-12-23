# 擬似アキネーター

質問に答えてもらい、ルールで候補を絞り込み、梅・竹・松の3商品をAmazonアソシエイトリンク付きで出す仕組み。AIもサーバーも使わないので、GitHub Pagesでそのまま動く。

## ファイル

| ファイル | 役割 |
| --- | --- |
| `index.html` | 画面（質問→結果） |
| `engine.js` | 判定ロジック（全ジャンル共通） |
| `config.js` | トラッキングタグ・ジャンル・質問数などの設定 |
| `style.css` | 見た目 |
| `data/<ジャンル>/items.json` | 商品（属性・梅竹松・ASIN・検索キーワード） |
| `data/<ジャンル>/questions.json` | 質問と、各質問がどの属性に効くか |

## 公開手順

1. このフォルダの中身をリポジトリに入れる
2. `config.js` の `associateTag` を自分のトラッキングIDにする
3. Settings → Pages → Branch を `main` / `(root)` にして保存
4. 表示された `https://ユーザー名.github.io/リポジトリ名/` をAmazonアソシエイトのサイト情報に登録

## 判定のしくみ

- 回答：はい +2 ／ たぶんそう +1 ／ わからない 0 ／ たぶん違う −1 ／ いいえ −2
- 候補は「系統×重さ」の組み合わせ（香水なら10通り）。属性は梅竹松3本の平均
- 質問の効き方 × (属性 − 3) で点数を足していく。`core: true` の質問は1.5倍で、最初に聞く
- 次の質問は「いま上位にいる候補同士を一番よく分ける質問」を自動で選ぶ
- 最低5問、最大10問。1位と2位の差が `stopGap` 以上になったら打ち切り

## リンク

- `"link": "dp"` … 商品ページへ直接（公式店・正規品など欠品しにくいもの）
- `"link": "search"` … `keyword` でAmazon検索結果へ（並行輸入品頼みのもの。欠品で張り替えずに済む）

## 新しいジャンルを足す

`data/` に新しいフォルダを作り、`items.json` と `questions.json` を同じ形式で置いて、`config.js` の `genre` を変える。

## 商品画像（Amazon Creators API）

画像はAmazonから正規に取得したURLだけを表示する。画像ファイルを保存してリポジトリに置くのは規約違反なのでしない。

1. アソシエイト・セントラルで Creators API に登録し、認証情報（Client ID / Client Secret / Version）を発行する
2. リポジトリの Settings → Secrets and variables → Actions → New repository secret で次の4つを登録する

   | 名前 | 中身 |
   | --- | --- |
   | `CREATORS_CLIENT_ID` | Client ID |
   | `CREATORS_CLIENT_SECRET` | Client Secret |
   | `CREATORS_VERSION` | Version（日本で発行したものは `3.3` のはず） |
   | `PARTNER_TAG` | トラッキングID（`urano_fukushima_aki-22`） |

3. Actions タブ →「商品画像を更新」→ Run workflow で一度手動実行する
4. 以後は毎日 日本時間4:17 に自動で画像URLを更新し、`items.json` にコミットする

取得できなかった商品は画像なしで表示される（販売終了したASINなど）。Actionsのログに「画像なし」として出るので、そのASINを差し替える。
