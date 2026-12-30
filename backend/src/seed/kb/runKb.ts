import { initDatabase } from '../../db.js';
import { loadCompleteKnowledgeBase } from './loader.js';

initDatabase();
const stats = loadCompleteKnowledgeBase();
console.log('INFO ENT COMPLETE KB LOADED:', stats);
process.exit(0);
