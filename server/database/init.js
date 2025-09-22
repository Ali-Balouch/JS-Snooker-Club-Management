import sqlite3 from 'sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';
import bcrypt from 'bcryptjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const dbPath = path.join(__dirname, 'snooker_club.db');
const db = new sqlite3.Database(dbPath);

export const initializeDatabase = async () => {
  return new Promise((resolve, reject) => {
    db.serialize(() => {
      // Users table
      db.run(`
        CREATE TABLE IF NOT EXISTS users (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          email TEXT UNIQUE NOT NULL,
          password_hash TEXT NOT NULL,
          role TEXT CHECK(role IN ('admin', 'manager')) NOT NULL,
          phone TEXT,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
      `);

      // Tables
      db.run(`
        CREATE TABLE IF NOT EXISTS tables (
          id INTEGER PRIMARY KEY,
          name TEXT NOT NULL,
          type TEXT CHECK(type IN ('standard', 'main', 'room')) NOT NULL,
          base_price INTEGER DEFAULT 150,
          hourly_rate INTEGER DEFAULT 500,
          status TEXT CHECK(status IN ('free', 'occupied', 'booked')) DEFAULT 'free',
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
      `);

      // Players
      db.run(`
        CREATE TABLE IF NOT EXISTS players (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          phone TEXT,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
      `);

      // Sessions
      db.run(`
        CREATE TABLE IF NOT EXISTS sessions (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          table_id INTEGER NOT NULL,
          start_time DATETIME NOT NULL,
          end_time DATETIME,
          duration_minutes INTEGER DEFAULT 0,
          games_count INTEGER DEFAULT 1,
          game_type TEXT CHECK(game_type IN ('single', 'double', 'century', 'hourly')) DEFAULT 'single',
          base_amount INTEGER DEFAULT 0,
          canteen_total INTEGER DEFAULT 0,
          discount_amount INTEGER DEFAULT 0,
          discount_percent REAL DEFAULT 0,
          final_amount INTEGER DEFAULT 0,
          received_amount INTEGER DEFAULT 0,
          payment_method TEXT DEFAULT 'cash',
          payment_details TEXT,
          manager_id INTEGER NOT NULL,
          linked_session_id INTEGER,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (table_id) REFERENCES tables (id),
          FOREIGN KEY (manager_id) REFERENCES users (id),
          FOREIGN KEY (linked_session_id) REFERENCES sessions (id)
        )
      `);

      // Session Players (many-to-many)
      db.run(`
        CREATE TABLE IF NOT EXISTS session_players (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          session_id INTEGER NOT NULL,
          player_id INTEGER NOT NULL,
          FOREIGN KEY (session_id) REFERENCES sessions (id) ON DELETE CASCADE,
          FOREIGN KEY (player_id) REFERENCES players (id)
        )
      `);

      // Canteen Items
      db.run(`
        CREATE TABLE IF NOT EXISTS canteen_items (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          session_id INTEGER NOT NULL,
          description TEXT NOT NULL,
          quantity INTEGER NOT NULL,
          unit_price INTEGER NOT NULL,
          total INTEGER NOT NULL,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (session_id) REFERENCES sessions (id) ON DELETE CASCADE
        )
      `);

      // Loans
      db.run(`
        CREATE TABLE IF NOT EXISTS loans (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          borrower_name TEXT NOT NULL,
          phone TEXT,
          total_loan INTEGER NOT NULL,
          amount_paid INTEGER DEFAULT 0,
          remaining_amount INTEGER NOT NULL,
          notes TEXT,
          created_by INTEGER NOT NULL,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (created_by) REFERENCES users (id)
        )
      `);

      // Loan Payments
      db.run(`
        CREATE TABLE IF NOT EXISTS loan_payments (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          loan_id INTEGER NOT NULL,
          amount INTEGER NOT NULL,
          manager_id INTEGER NOT NULL,
          payment_date DATETIME DEFAULT CURRENT_TIMESTAMP,
          notes TEXT,
          FOREIGN KEY (loan_id) REFERENCES loans (id) ON DELETE CASCADE,
          FOREIGN KEY (manager_id) REFERENCES users (id)
        )
      `);

      // Settings
      db.run(`
        CREATE TABLE IF NOT EXISTS settings (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          key TEXT UNIQUE NOT NULL,
          value TEXT NOT NULL,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
      `);

      // Seed data
      seedData(() => {
        resolve();
      });
    });
  });
};

const seedData = (callback) => {
  // Insert default admin user
  const adminPassword = bcrypt.hashSync('admin123', 10);
  db.run(`
    INSERT OR IGNORE INTO users (name, email, password_hash, role, phone) 
    VALUES ('Admin', 'admin@snookerclub.com', ?, 'admin', '+92-300-1234567')
  `, [adminPassword]);

  // Insert manager
  const managerPassword = bcrypt.hashSync('manager123', 10);
  db.run(`
    INSERT OR IGNORE INTO users (name, email, password_hash, role, phone) 
    VALUES ('Manager One', 'manager@snookerclub.com', ?, 'manager', '+92-300-7654321')
  `, [managerPassword]);

  // Insert tables
  const tables = [
    // Standard tables (1-10)
    ...Array.from({length: 10}, (_, i) => [i + 1, `Table ${i + 1}`, 'standard', 150, 0]),
    // Main tables (11-12)
    [11, 'Main Table 1', 'main', 250, 0],
    [12, 'Main Table 2', 'main', 250, 0],
    // Room (13)
    [13, 'Private Room', 'room', 0, 500]
  ];

  tables.forEach(([id, name, type, basePrice, hourlyRate]) => {
    db.run(`
      INSERT OR IGNORE INTO tables (id, name, type, base_price, hourly_rate) 
      VALUES (?, ?, ?, ?, ?)
    `, [id, name, type, basePrice, hourlyRate]);
  });

  // Insert sample players
  const players = [
    ['Ahmed Ali', '+92-301-1111111'],
    ['Muhammad Hassan', '+92-302-2222222'],
    ['Bilal Khan', '+92-303-3333333'],
    ['Usman Sheikh', '+92-304-4444444'],
    ['Faisal Malik', '+92-305-5555555']
  ];

  players.forEach(([name, phone]) => {
    db.run(`
      INSERT OR IGNORE INTO players (name, phone) 
      VALUES (?, ?)
    `, [name, phone]);
  });

  // Insert default settings
  const settings = [
    ['century_multiplier', '2'],
    ['timezone', 'Asia/Karachi'],
    ['currency', 'PKR'],
    ['google_sheets_enabled', 'false'],
    ['google_sheets_id', ''],
    ['google_service_account', '']
  ];

  settings.forEach(([key, value]) => {
    db.run(`
      INSERT OR IGNORE INTO settings (key, value) 
      VALUES (?, ?)
    `, [key, value]);
  });

  callback();
};

export { db };