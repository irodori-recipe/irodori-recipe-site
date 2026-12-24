# おはV追加のお願い（Muse への指示）

先に [MUSE_SHARE.md](MUSE_SHARE.md) を読んでください。
オーナーが毎回「今回のデータ」を記入して、見本画像と一緒に渡します。

README.md の「おはVを1件追加する手順」に沿って、おはVを1件追加してください。

## 今回のデータ（毎回記入）

- date：（例 2026-12-25）
- key：（例 XMAS／半角英数字と_だけ）
- event：（例 クリスマス）
- event_slug：（例 christmas／過去に同じイベントがあれば同じものに）
- title：
- model：（ルセコロの名前。いなければ空）
- colors：（数字）
- x_post：（XのメインポストのURL）
- booth：（あれば。なければ空）
- tags：（「・」区切り）
- note：（ひとこと）
- 見本画像：添付のとおり（675×900）

## 作業

1. 添付の見本画像を、幅600×高さ800のWebPに変換する（変換とサイズ変更以外の加工はしない）
2. ファイル名を「dateの数字8桁_key.webp」にして assets/ohayo/ に置く（例 20261225_XMAS.webp）
3. data/ohayo.csv のいちばん最後に1行足す
   - 列の順番：date,key,event,event_slug,title,model,colors,sample,x_post,x_material,booth,tags,note
   - sample は2のファイル名、x_material は空
   - 空の列も「,」を省略しない。文字に「,」が入るときはその欄を "" で囲む
   - event_slug は、data/ohayo.csv に同じイベントの過去の行があれば、それと同じにする
   - model は data/models.csv の name と同じ表記にする
4. 変更するのは 2 と 3 の2つのファイルだけ。コミットメッセージは「おはV追加：date event」
5. main に反映し、Actions の「サイトを公開」が緑のチェックになるまで確認する
   - 赤い×のときは、ログ（「生成（台帳の検査つき）」→「ページを生成する」）に日本語で書いてある場所を直す
   - 直し方が分からないときは、何も変えずにログをそのままオーナーに報告する
6. 公開されたら次の2つを開いて、表示を確かめる
   - https://irodori-recipe.github.io/irodori-recipe-site/ohayo/（dateの日付）/
   - https://irodori-recipe.github.io/irodori-recipe-site/ohayo/
     （カレンダーのその日に見本が出ているか）

## 報告してほしいこと

- 追加した画像ファイル名と、足した1行
- 詳細ページのURL
- 気になった点（event_slug が新しいイベントになった、model が models.csv にいない名前、など）
