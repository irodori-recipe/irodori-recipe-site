# 彩レシピ公式HPについて（Muse への共有）

最初に1回読んでください。おはVの追加をお願いするときは、あわせて [MUSE_OHAYO_REQUEST.md](MUSE_OHAYO_REQUEST.md) を、
商品の追加をお願いするときは [MUSE_SHOP_REQUEST.md](MUSE_SHOP_REQUEST.md) を使います。

## 概要

- 彩レシピ（IRIAM・VTuber向け素材屋さん）の公式HP
- 公開URL：https://irodori-recipe.github.io/irodori-recipe-site/
- リポジトリ：irodori-recipe/irodori-recipe-site
- main ブランチに反映すると、GitHub Actions（「サイトを公開」）が自動で生成・公開する
- ページは data/ の台帳から自動で作られる。HTMLを直接書き換える必要はない

## フォルダ

- data/ohayo.csv … おはV台帳（1件＝1行）
- data/shop.csv … 商品台帳（BOOTHの商品1件＝1行、新しい商品ほど下）。商品カタログ /shop/ のもとになる
- data/shop_filters.json … 商品の分類と絞り込みの選択肢。shop.csv の分類の列には、ここにある id だけを使う
- data/models.csv … 専属モデル「ルセコロ」8人
- data/site.json … サイト名・紹介文・リンクなど
- assets/ohayo/ … おはVの見本画像（YYYYMMDD_KEY.webp、幅600×高さ800）
- assets/shop/ … 商品画像（「商品ID.webp」、600×600）
- assets/brand/ ・ assets/recette-coloree/ … ロゴ・いろまる・ルセコロのカード（正式原本）
- templates/ ・ static/ ・ scripts/ ・ .github/ … デザインと仕組み
- README.md … 更新手順（「おはVを1件追加する手順」「商品を1件追加する手順」）
- docs/SPEC.md … 仕様書（商品カタログは docs/SPEC_SHOP.md）

## 大事なルール

1. 画像はオーナーから渡された正式原本だけを使う。新しく描く・生成する・描き直すのは禁止。
   やってよい加工は「サイズ変更」と「WebPへの変換」だけ。
2. ページの内容はすべて data/ の台帳から作られる。データをHTMLに直接書かない。
3. おはVの追加で触ってよいのは assets/ohayo/ と data/ohayo.csv の2か所だけ。
   商品の追加で触ってよいのは assets/shop/ と data/shop.csv の2か所だけ。
   それ以外（templates/ static/ scripts/ .github/ site.config.json data/site.json data/models.csv data/shop_filters.json など）は、
   オーナーの指示がない限り変更しない。
4. ファイル名は半角英数字とアンダースコアだけにする（商品画像は商品IDに合わせるため、ハイフンも使ってよい）。
5. 商品の価格・無料期間・在庫は、台帳にもページにも書かない（BOOTHの表示を正とする）。
6. 迷ったら作業を止めて、オーナーに確認する。推測で埋めない。
