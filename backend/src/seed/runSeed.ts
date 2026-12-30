import { initDatabase } from '../db.js';
import { runSeed } from './seedData.js';

initDatabase();
await runSeed();
process.exit(0);
