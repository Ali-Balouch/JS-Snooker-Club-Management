import express from 'express';
import bcrypt from 'bcryptjs';
import { db } from '../database/init.js';
import { authenticateToken, requireAdmin } from '../middleware/auth.js';

const router = express.Router();

// Get all managers
router.get('/managers', authenticateToken, requireAdmin, (req, res) => {
  db.all(
    'SELECT id, name, email, phone, role, created_at FROM users ORDER BY created_at DESC',
    [],
    (err, managers) => {
      if (err) {
        return res.status(500).json({ error: 'Database error' });
      }
      res.json(managers);
    }
  );
});

// Create manager
router.post('/managers', authenticateToken, requireAdmin, (req, res) => {
  const { name, email, password, phone, role = 'manager' } = req.body;

  if (!name || !email || !password) {
    return res.status(400).json({ error: 'Name, email, and password required' });
  }

  if (!['admin', 'manager'].includes(role)) {
    return res.status(400).json({ error: 'Invalid role' });
  }

  const hashedPassword = bcrypt.hashSync(password, 10);

  db.run(
    'INSERT INTO users (name, email, password_hash, phone, role) VALUES (?, ?, ?, ?, ?)',
    [name, email, hashedPassword, phone || '', role],
    function(err) {
      if (err) {
        if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
          return res.status(400).json({ error: 'Email already exists' });
        }
        return res.status(500).json({ error: 'Failed to create manager' });
      }

      res.json({
        id: this.lastID,
        name,
        email,
        role,
        message: 'Manager created successfully'
      });
    }
  );
});

// Update manager
router.put('/managers/:id', authenticateToken, requireAdmin, (req, res) => {
  const managerId = req.params.id;
  const { name, email, phone, role } = req.body;

  if (!name || !email) {
    return res.status(400).json({ error: 'Name and email required' });
  }

  if (role && !['admin', 'manager'].includes(role)) {
    return res.status(400).json({ error: 'Invalid role' });
  }

  db.run(
    `UPDATE users 
     SET name = ?, email = ?, phone = ?, role = ?, updated_at = CURRENT_TIMESTAMP 
     WHERE id = ?`,
    [name, email, phone || '', role || 'manager', managerId],
    function(err) {
      if (err) {
        if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
          return res.status(400).json({ error: 'Email already exists' });
        }
        return res.status(500).json({ error: 'Failed to update manager' });
      }

      if (this.changes === 0) {
        return res.status(404).json({ error: 'Manager not found' });
      }

      res.json({ message: 'Manager updated successfully' });
    }
  );
});

// Delete manager
router.delete('/managers/:id', authenticateToken, requireAdmin, (req, res) => {
  const managerId = req.params.id;

  // Don't allow deleting the current admin
  if (parseInt(managerId) === req.user.id) {
    return res.status(400).json({ error: 'Cannot delete your own account' });
  }

  db.run(
    'DELETE FROM users WHERE id = ?',
    [managerId],
    function(err) {
      if (err) {
        return res.status(500).json({ error: 'Failed to delete manager' });
      }

      if (this.changes === 0) {
        return res.status(404).json({ error: 'Manager not found' });
      }

      res.json({ message: 'Manager deleted successfully' });
    }
  );
});

// Get settings
router.get('/settings', authenticateToken, requireAdmin, (req, res) => {
  db.all(
    'SELECT * FROM settings ORDER BY key',
    [],
    (err, settings) => {
      if (err) {
        return res.status(500).json({ error: 'Database error' });
      }

      const settingsObj = {};
      settings.forEach(setting => {
        settingsObj[setting.key] = setting.value;
      });

      res.json(settingsObj);
    }
  );
});

// Update settings
router.post('/settings', authenticateToken, requireAdmin, (req, res) => {
  const settings = req.body;

  const updatePromises = Object.entries(settings).map(([key, value]) => {
    return new Promise((resolve, reject) => {
      db.run(
        `INSERT OR REPLACE INTO settings (key, value, updated_at) 
         VALUES (?, ?, CURRENT_TIMESTAMP)`,
        [key, value.toString()],
        (err) => err ? reject(err) : resolve()
      );
    });
  });

  Promise.all(updatePromises)
    .then(() => {
      res.json({ message: 'Settings updated successfully' });
    })
    .catch(() => {
      res.status(500).json({ error: 'Failed to update settings' });
    });
});

// Update table pricing
router.post('/tables/:id/pricing', authenticateToken, requireAdmin, (req, res) => {
  const tableId = req.params.id;
  const { basePrice, hourlyRate } = req.body;

  db.run(
    `UPDATE tables 
     SET base_price = COALESCE(?, base_price), 
         hourly_rate = COALESCE(?, hourly_rate)
     WHERE id = ?`,
    [basePrice, hourlyRate, tableId],
    function(err) {
      if (err) {
        return res.status(500).json({ error: 'Failed to update pricing' });
      }

      if (this.changes === 0) {
        return res.status(404).json({ error: 'Table not found' });
      }

      res.json({ message: 'Table pricing updated successfully' });
    }
  );
});

// System stats
router.get('/stats', authenticateToken, requireAdmin, (req, res) => {
  const queries = [
    // Today's stats
    `SELECT 
       COUNT(*) as today_sessions,
       COALESCE(SUM(final_amount), 0) as today_revenue,
       COALESCE(SUM(received_amount), 0) as today_received
     FROM sessions 
     WHERE DATE(start_time) = DATE('now')`,
    
    // This month's stats
    `SELECT 
       COUNT(*) as month_sessions,
       COALESCE(SUM(final_amount), 0) as month_revenue
     FROM sessions 
     WHERE strftime('%Y-%m', start_time) = strftime('%Y-%m', 'now')`,
    
    // Total players
    'SELECT COUNT(*) as total_players FROM players',
    
    // Active loans
    `SELECT 
       COUNT(*) as active_loans,
       COALESCE(SUM(remaining_amount), 0) as total_outstanding
     FROM loans 
     WHERE remaining_amount > 0`
  ];

  const stats = {};

  Promise.all(queries.map(query => 
    new Promise((resolve, reject) => {
      db.get(query, [], (err, result) => {
        if (err) reject(err);
        else resolve(result);
      });
    })
  ))
  .then(results => {
    res.json({
      today: results[0],
      month: results[1],
      players: results[2],
      loans: results[3]
    });
  })
  .catch(() => {
    res.status(500).json({ error: 'Failed to get stats' });
  });
});

export default router;