# 商品追加のお願い（Muse への指示）

先に [MUSE_SHARE.md](MUSE_SHARE.md) を読んでください。商品の追加で触ってよいのは assets/shop/ と data/shop.csv の2か所だけです。

## 今回のデータ（毎回記入）
- id：（商品ID。例 TH-C023_C）
- title：
- series：
- event_slug：（例 christmas／季節を問わないなら all-year）
- items：
- uses：（なければ空）
- colors：
- moods：
- booth：（商品URL）
- tags：（なければ空）
- note：（ひとこと）
- 商品画像：添付のとおり（1枚目の商品紹介画像、正方形）

## 作業
1. 商品画像を600×600のWebPに変換し、「id.webp」の名前で assets/shop/ に置く（サイズ変更と変換以外の加工はしない）
2. data/shop.csv のいちばん最後に1行足す
   - 列の順番：id,title,series,event_slug,items,uses,colors,moods,image,booth,tags,note
   - 複数あるときは「・」で区切る。空の列も「,」を省略しない
   - 分類の列には data/shop_filters.json の id を使う。合うものがなければ、追加せずにオーナーに確認する
   - 価格・無料期間は書かない
3. コミットメッセージは「商品追加：id」。main に反映し、Actions が緑のチェックになるまで確認する
4. /shop/ を開き、画像・リンク・絞り込みに出ることを確かめて報告する
