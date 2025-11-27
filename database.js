const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('./data.db');

db.serialize(() => {
    db.run(`CREATE TABLE IF NOT EXISTS users (
        token TEXT PRIMARY KEY,
        is_premium INTEGER DEFAULT 0
    )`);
    
    db.run(`CREATE TABLE IF NOT EXISTS gastos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        token TEXT,
        valor REAL,
        categoria TEXT,
        data TEXT
    )`);
});

module.exports = db;
