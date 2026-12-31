import { createApp } from './app.js';
import { Store } from './store.js';

const port = Number(process.env.PORT ?? 5000);
createApp(new Store(process.env.DATABASE ?? 'jobboard.db'), process.env.CLIENT_ORIGIN).listen(port, () => {
  console.log(`API running on http://localhost:${port}/api`);
});
