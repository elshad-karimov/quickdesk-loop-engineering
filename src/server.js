// Start QuickDesk on http://localhost:3000
import { openDb, seed } from './db.js';
import { createApp } from './app.js';

const db = openDb();
seed(db);
const port = Number(process.env.PORT || 3000);
createApp(db).listen(port, () => {
  console.log(`QuickDesk running at http://localhost:${port}`);
});
