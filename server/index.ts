import { createApp } from './app.js';
import { config } from './config.js';
import { openStore } from './db.js';

const store = openStore(config.dataDir);
const server = createApp(store).listen(config.port, '127.0.0.1', () =>
  console.log(`Yumo-RAG API: http://127.0.0.1:${config.port}`),
);
function shutdown() {
  server.close(() => {
    store.close();
    process.exit(0);
  });
}
process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
