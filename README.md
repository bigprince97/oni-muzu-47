# 鬼ムズ！47都道府県 3マッチ

99%が第2ステージで詰む!? 毎日 0:00（日本時間）に更新される、都道府県対抗の3マッチパズルです。

## 遊び方

1. 都道府県を選ぶ
2. 第1ステージでルールをつかむ（同じ絵を3つ）
3. 第2ステージは全国共通の当日問題。トレイが7マス埋まったらゲームオーバー
4. 3枚退避・1手戻す・シャッフルは第2ステージで1回ずつ
5. 詰んだら「動画を見て復活」か、もう一回

## 開発

```bash
npm install
npm test
npm run dev      # http://127.0.0.1:5173
npm run build
npm start        # http://127.0.0.1:8787
```

Node.js 22 以上。`npm run dev` / `npm start` は成績を `data/leaderboard.sqlite` に保存します。

Cloudflare では同じ API を Workers + Static Assets + D1（`oni-muzu-47-db`）で動かします。

```bash
npm run build
npm run cf:migrate:local   # 手元の D1
npm run cf:dev             # http://127.0.0.1:8787
npm run cf:migrate:remote  # APAC の本番 D1 にマイグレーション
npm run cf:deploy
```

- 当日の問題は `Asia/Tokyo` の日付を種にした決定的な生成です
- 排行榜 API: `GET /api/leaderboard`、`POST /api/player`、`POST /api/runs`
- 広告の差し込み口は `src/game/ads.ts` の `requestRewardedAd`

配信・収益化はゲーム内のガイドラインどおり歓迎しています。
