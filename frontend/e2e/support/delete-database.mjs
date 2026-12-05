// Deletes the end-to-end test database (and SQLite's side files) so the API starts from the seed.
import { rmSync } from 'node:fs';

const database = process.argv[2];
for (const file of [database, `${database}-shm`, `${database}-wal`, `${database}-journal`]) {
  rmSync(file, { force: true });
}
