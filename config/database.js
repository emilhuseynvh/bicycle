import sqlite3 from 'sqlite3';

const db = new sqlite3.Database('./bicycle_diagnostics.db', (err) => {
  if (err) {
    console.error('Database error:', err);
  } else {
    console.log('✅ Verilənlər bazası bağlandı');
  }
});

// Cədvəl yarat
db.run(`
  CREATE TABLE IF NOT EXISTS diagnostics (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    image_path TEXT NOT NULL,
    health_percentage INTEGER NOT NULL,
    frame_condition TEXT,
    wheel_condition TEXT,
    brake_condition TEXT,
    chain_condition TEXT,
    tire_condition TEXT,
    issues TEXT,
    recommendations TEXT,
    brightness REAL,
    contrast REAL,
    sharpness REAL,
    rust_percentage REAL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )
`, (err) => {
  if (err) {
    console.error('Table creation error:', err);
  } else {
    console.log('✅ Table ready');
  }
});

export default db;