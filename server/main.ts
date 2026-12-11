import { createServer } from './app.ts';

const port = Number(process.env.PORT || 8787);
const host = process.env.HOST || '0.0.0.0';
const { app } = createServer();

app.listen(port, host, () => {
  console.log(`鬼ムズ！47都道府県 3マッチ  http://127.0.0.1:${port}`);
});
