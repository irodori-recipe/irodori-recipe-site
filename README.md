# 彩レシピ 公式HP

彩レシピ（IRIAM・VTuber向け素材屋さん）の公式ホームページです。
`data/` の台帳（CSV・JSON）と `assets/` の画像から、`scripts/build.mjs` が全ページを自動で作ります。
`main` ブランチに反映すると、GitHub Actions が自動で GitHub Pages に公開します。

- 公開URL：https://irodori-recipe.github.io/irodori-recipe-site/
- 仕様：[docs/SPEC.md](docs/SPEC.md)、商品カタログは [docs/SPEC_SHOP.md](docs/SPEC_SHOP.md)

---

## おはVを1件追加する手順

### 1. 見本画像を用意して置く

1. 見本画像（675×900）を、**幅600px（高さ800px）の WebP** に変換します。
2. ファイル名を `YYYYMMDD_KEY.webp` にします。
   - `YYYYMMDD` … おはVの日付（例：`20261225`）
   - `KEY` … そのおはVの名前を半角英数字で（例：`XMAS`）。使えるのは半角英数字と `_` だけです
   - 例：`20261225_XMAS.webp`
3. `assets/ohayo/` フォルダに入れます。

> GitHub のサイトから追加する場合：`assets/ohayo` フォルダを開く →「Add file」→「Upload files」→ 画像をドロップ →「Commit changes」。

### 2. 台帳に1行足す

`data/ohayo.csv` を開き（GitHub なら鉛筆マークで編集）、**いちばん最後に1行**足します。

```csv
2026-12-25,XMAS,クリスマス,christmas,タイトル,苺森める,3,20261225_XMAS.webp,https://x.com/irodori_recipe/status/0000000000,,,クリスマス・ケーキ,ひとこと
```

| 列 | 入れるもの | 必須 |
| --- | --- | --- |
| date | 日付 `YYYY-MM-DD`（例 `2026-12-25`） | ○ |
| key | 画像ファイル名と同じ KEY（例 `XMAS`） | ○ |
| event | イベント名（例 `クリスマス`） | ○ |
| event_slug | イベントのURL名。半角英小文字・数字・ハイフン（例 `christmas`）。**同じイベントの過去の行とそろえる**（去年が `buri` なら今年も `buri`） | ○ |
| title | テーマ名 | ○ |
| model | モデル名（ルセコロの名前を `data/models.csv` と同じ表記で。いなければ空でOK） | |
| colors | カラー数（数字） | ○ |
| sample | 画像ファイル名（例 `20261225_XMAS.webp`） | ○ |
| x_post | X のメインポストのURL（「Xで素材を受け取る」ボタンの行き先） | ○ |
| x_material | 使いません（空のまま） | |
| booth | BOOTH の商品URL（ある時だけ。あると「BOOTHで見る」ボタンが出ます。2商品以上は `・` で区切ると、商品名つきのボタンが並びます） | |
| tags | タグ。`・` で区切る（例 `冬・ゆず・銭湯`） | |
| note | ひとこと | |

- 空の列も `,` は省略しないでください（列の数をそろえる）。
- 文字の中に `,` を入れたいときは、その欄全体を `"` で囲みます（例 `"ゆず,みかん"`）。
- 同じ日に2件あってもOKです（カレンダーに両方出ます）。

### 3. main に反映して確認する

1. `main` ブランチにコミットすると、自動で生成・公開が始まります。
2. リポジトリの「Actions」タブで「サイトを公開」が緑のチェックになるのを待ちます（数分）。
3. 公開URLの「おはV」カレンダーと、その日の詳細ページ（`/ohayo/YYYY-MM-DD/`）を確認します。

月別ページ（`/ohayo/YYYY-MM/`）・イベント別ページ（`/ohayo/event/<event_slug>/`）・トップの「最新のおはV」も自動で更新されます。

### うまくいかないとき

Actions が赤い × になったら、台帳か画像に問題があります。
「Actions」→ 失敗した実行 →「生成（台帳の検査つき）」→「ページを生成する」を開くと、
`data/ohayo.csv 5行目: 必須の列「x_post」が空です` のように **直す場所** が日本語で出ています。直して再度コミットすれば公開されます。
（エラーの間も、前回公開したページはそのまま表示されています）

主なチェック内容：必須列の空欄、日付の形式、`sample` の画像が `assets/ohayo/` にあるか、URLの形式。

> デザインや仕組みの変更は、台帳の更新とは分けて（別のコミットで）行ってください。

---

## 商品を1件追加する手順

商品カタログ（`/shop/`「素材を探す」）は、`data/shop.csv` と `assets/shop/` の画像から自動で作られます。

### 1. 商品画像を用意して置く

1. 商品画像（1枚目の商品紹介画像、正方形）を、**600×600px の WebP** に変換します。
2. ファイル名を `商品ID.webp` にします（例：`TH-C023_C.webp`）。
3. `assets/shop/` フォルダに入れます。

### 2. 台帳に1行足す

`data/shop.csv` の**いちばん最後に1行**足します（下にあるほど「新しい商品」として先に表示されます）。

```csv
TH-C023_C,商品名,シリーズ名,christmas,thumbnail・text・tag,zatsudan,RD・GN,kawaii,TH-C023_C.webp,https://irodori-recipe.booth.pm/items/0000000,背景・フレーム,ひとこと,1
```

| 列 | 入れるもの | 必須 |
| --- | --- | --- |
| id | 商品ID。半角英数字・`-`・`_`。あとから変更しない | ○ |
| title | HPでの表示名 | ○ |
| series | シリーズ名 | ○ |
| event_slug | イベントの id を1つ（例 `christmas`）。季節を問わない商品は `all-year` | ○ |
| items | アイテムの id（例 `thumbnail・text`） | ○ |
| uses | 配信の用途の id（例 `zatsudan`） | |
| colors | 色の id（例 `RD・GN`） | ○ |
| moods | 雰囲気の id（例 `kawaii`） | ○ |
| image | 画像ファイル名（例 `TH-C023_C.webp`） | ○ |
| booth | BOOTH の商品URL | ○ |
| tags | 検索用の言葉（自由に書いてOK。画面には出ません） | |
| note | ひとこと | |
| sodamas | アプリ「そだててマスコット！」の特典が入っている商品は `1`（「そだマス特典つき」のマークが出ます）。ないときは空 | |

- 複数入れるときは `・` で区切ります。空の列も `,` は省略しないでください。
- `event_slug`・`items`・`uses`・`colors`・`moods` に使えるのは、`data/shop_filters.json` にある `id` だけです。
- **価格・無料期間・在庫は書かない**でください（BOOTH の表示を正とします）。
- おはV台帳と `event_slug` をそろえると、おはVのページに「このイベントの素材（BOOTH）」が、カタログに「このイベントのおはV」が自動で出ます。

### 3. main に反映して確認する

「おはVを1件追加する手順」の3と同じです。公開されたら `/shop/` で画像・BOOTHリンク・絞り込みを確認します。
Actions が赤い × になったら、`data/shop.csv 9行目: …` のように直す場所が日本語で出ています。

### 絞り込みの選択肢を変えるとき

`data/shop_filters.json` を編集します。

- **新しい選択肢を増やす**：そのグループの `options` に `id` と `label` を足す（商品が0件の選択肢は画面に出ません）
- **隠しているグループ（配信の用途・色）を出す**：そのグループの `"show": false` を `"show": true` にする

---

## そのほかの更新

- **ルセコロ**：`data/models.csv`（カード画像は `assets/recette-coloree/`）
- **サイト名・紹介文・リンク・使用報告タグ・生成AIの一文**：`data/site.json`
- **使い方・規約の文章**：`templates/guide.html`
- **アプリの紹介ページ**（`/sodamas/`）：`templates/sodamas.html`（画面の画像は `assets/sodamas/`）
- **お問い合わせページ**（`/contact/`）：`templates/contact.html`。`data/site.json` の `contact_form` にGoogleフォームのURLを入れると、ページとリンクが出ます。空なら、これまでどおりXのDMを案内します

## 公開先URLを変えるとき（独自ドメインなど）

`site.config.json` の `site_url` の1か所だけを書き換えます。

```json
{ "site_url": "https://example.com" }
```

ページ内のリンク・画像の場所・OGP（Xのカード）のURLが、すべてこの値から作られます。

## フォルダ構成

```
data/            台帳（ohayo.csv / shop.csv / models.csv / site.json）と絞り込みの選択肢（shop_filters.json）
assets/          画像の正式原本（加工せずそのまま公開）
templates/       ページのHTMLの型
static/          CSS・JavaScript
scripts/build.mjs  生成スクリプト（依存パッケージなし）
site.config.json   公開先URL（ベースパス）の設定
.github/workflows/deploy.yml  自動公開
dist/            生成結果（コミットしない）
```

## 手元で生成してみる（任意）

Node.js 20 以上で：

```sh
node scripts/build.mjs
```

`dist/` にサイトが出力されます。
