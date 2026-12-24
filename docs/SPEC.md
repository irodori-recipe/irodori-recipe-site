# 彩レシピ 公式HP 作成指示書 v0.1

更新日：2026-12-22
原本：claude.ai の Docs「彩レシピ 公式HP 作成指示書 v0.1」。このファイルはその要約で、実装はこのファイルに従う。

## 1. 目的
彩レシピ（IRIAM・VTuber向け素材屋さん）の公式HP。X の固定ポストと BOOTH の間をつなぐ「入口と目録」。
- 初見の人が1分で彩レシピを理解できる
- 日付からおはV（おはようVtuber）素材を探せる
- 専属モデル8人組「ルセコロ」の情報がまとまっている
- 主な閲覧はスマートフォン（幅375pxで崩れないこと）
- 素材ファイルはHPに置かない。おはVは X のメインポストへ、商品は BOOTH へリンクする

## 2. ページ構成（初回公開）
| ページ | URL | 内容 |
| --- | --- | --- |
| トップ | / | ロゴ、コンセプト、3行紹介、最新のおはV 3件、ルセコロへの入口、使用報告タグの案内、BOOTH・Xへのリンク |
| おはVカレンダー | /ohayo/ | 月のカレンダー（前月・次月・年の切り替え）。おはVがある日は見本の小さなサムネを表示し、押すと詳細へ。下にその月の一覧（カード） |
| おはV詳細 | /ohayo/YYYY-MM-DD/ | 見本画像（大）、日付、イベント名、テーマ名、モデル名、ひとこと、「Xで素材を受け取る」ボタン（x_post）、BOOTHボタン（booth がある時だけ）、前後の日へのリンク、同じイベントの別の年へのリンク |
| ルセコロ | /recette-coloree/ | 表紙カード、グループ説明、8人のカード一覧（押すと拡大）。担当カラーをカードの縁取りに使う |
| 使い方・規約 | /guide/ | 簡易利用規約（テキスト）、使用報告タグ、対応アプリ例（IRIAM、CLIP STUDIO PAINT、ibisPaint）、問い合わせ（XのDM） |

台帳から自動生成するページ（データが増えたら自動で出る）：
- 月別アーカイブ /ohayo/YYYY-MM/
- イベント別 /ohayo/event/<event_slug>/（同じイベントの年ごとの一覧）

商品カタログ /shop/：実装済み（仕様は docs/SPEC_SHOP.md）

ヘッダーメニュー：トップ／おはV／ルセコロ／使い方・規約／BOOTH（外部リンク）
フッター：X、BOOTH、コピーライト「© 彩レシピ」、site.json の ai_notice

## 3. データ
- data/ohayo.csv：おはV台帳。1回のおはV＝1行。列：date,key,event,event_slug,title,model,colors,sample,x_post,x_material,booth,tags,note
  - 必須：date（YYYY-MM-DD）,key,event,event_slug,title,colors,sample,x_post
  - x_material は使わない（予備の列）。リンクは x_post に集める
  - tags は「・」区切り
  - 同じ日に2行あってもよい（カレンダーでは両方表示）
- data/models.csv：ルセコロ8人（no,key,name,color,card,hitokoto）
- data/site.json：サイト名、紹介文、リンク、使用報告タグ、グループ情報、生成AI使用の一文
- 画像：assets/ohayo/（YYYYMMDD_KEY.webp、幅600px）、assets/recette-coloree/（card_NN_name.webp）、assets/brand/（logo_main.webp、iromaru_*.webp）

## 4. デザイン
ルセコロの紹介カードと同じ「レシピ帳」の世界観。明るくやわらかい紙ものデザイン。
- 背景：生成り #FFF8EB に方眼 #F0E4D2（CSSで描く）
- 文字：こげ茶 #58443C
- アクセント：ブランド12色 RD #D95160 / PK #EE91BC / OR #EF9B52 / YL #E7C84B / LM #A3C65A / GN #54A77F / TQ #44B5B4 / LB #83C5ED / BL #506EBB / PU #9B77C8 / WH #EAE7E3 / BK #353640。見出しの下線、タグ、ボタンに少しずつ
- マスキングテープ・ステッチ・手描き風の線はCSSで表現し、装飾画像を増やさない
- 書体：無料で商用利用できる丸ゴシックのWebフォント（例：Zen Maru Gothic または M PLUS Rounded 1c）
- カードは1列（スマホ）、タブレット以上で2〜3列
- 画像には代替テキスト。文字と背景のコントラストを確保
- 重要：ロゴ・いろまる・ルセコロのカード・おはVの見本は、assets の正式原本をそのまま使う。新しいイラストや代わりの画像を描かない・生成しない。足りない画像があれば空けておき、報告する

## 5. 技術
- GitHub Pages で公開。GitHub Actions で main への更新ごとに生成と公開
- 生成：Node.js のスクリプト1本（scripts/build.mjs）。フレームワークは使わない。依存は最小限（CSV読み込み程度）
- CSV と JSON を読み、templates/ のHTMLの型から全ページを書き出す
- 各ページにOGP（タイトル・説明・画像）。おはV詳細は見本画像をOGP画像に
- 台帳の検査：必須列の欠け、日付の形式、sample の画像が存在しない場合は、ビルドを失敗させてエラー内容を出す
- データベース・ログイン・決済・外部の解析タグはなし
- ファイル名は半角英数字とアンダースコア。URLになるフォルダ名は半角英小文字とハイフン
- GitHub Pages のサブパス（https://<user>.github.io/irodori-recipe-site/）でも独自ドメインでも動くよう、ベースパスは設定1か所で切り替えられるようにする

## 6. 更新手順（README.md に書く）
1. 見本画像（675×900）を幅600pxのWebPにして assets/ohayo/YYYYMMDD_KEY.webp に置く
2. data/ohayo.csv の最後に1行足す（同じイベントの過去の行と event_slug をそろえる）
3. main に反映すると自動で公開。数分後にカレンダーと詳細ページを確認する
デザインや仕組みの変更は、台帳の更新とは分けて行う。

## 7. 公開前の検品
- 幅375pxで全ページが崩れない
- カレンダーの日付から正しい詳細ページに移動する
- X・BOOTHのリンクがすべて開く
- Xにページのリンクを貼るとOGPカードが出る
- 画像に代替テキストがあり、誤字がない
- 台帳の必須列を空にするとビルドがエラーで止まる
- 正式原本の画像が描き直されず、そのまま使われている
