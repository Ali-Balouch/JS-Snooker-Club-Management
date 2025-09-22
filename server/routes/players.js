import express from 'express';
import { db } from '../database/init.js';
import { authenticateToken } from '../middleware/auth.js';

const router = express.Router();

// Get all players
router.get('/', authenticateToken, (req, res) => {
  db.all(
    'SELECT * FROM players ORDER BY name',
    [],
    (err, players) => {
      if (err) {
        return res.status(500).json({ error: 'Database error' });
      }
      res.json(players);
    }
  );
});

// Create player
router.post('/', authenticateToken, (req, res) => {
  const { name, phone = '' } = req.body;

  if (!name) {
    return res.status(400).json({ error: 'Player name required' });
  }

  db.run(
    'INSERT INTO players (name, phone) VALUES (?, ?)',
    [name, phone],
    function(err) {
      if (err) {
        if (err.code === 'SQLITE_CONSTRAINT') {
          return res.status(400).json({ error: 'Player already exists' });
        }
        return res.status(500).json({ error: 'Failed to create player' });
      }

      res.json({
        id: this.lastID,
        name,
        phone,
        message: 'Player created successfully'
      });
    }
  );
});

// Get player history
router.get('/:id/history', authenticateToken, (req, res) => {
  const playerId = req.params.id;

  const query = `
    SELECT 
      s.*,
      t.name as table_name,
      t.type as table_type,
      u.name as manager_name,
      GROUP_CONCAT(DISTINCT other_players.name) as other_players
    FROM sessions s
    JOIN session_players sp ON s.id = sp.session_id
    JOIN tables t ON s.table_id = t.id
    JOIN users u ON s.manager_id = u.id
    LEFT JOIN session_players other_sp ON s.id = other_sp.session_id AND other_sp.player_id != ?
    LEFT JOIN players other_players ON other_sp.player_id = other_players.id
    WHERE sp.player_id = ?
    GROUP BY s.id
    ORDER BY s.start_time DESC
    LIMIT 50
  `;

  db.all(query, [playerId, playerId], (err, sessions) => {
    if (err) {
      return res.status(500).json({ error: 'Database error' });
    }

    res.json(sessions);
  });
});

// Search players
router.get('/search', authenticateToken, (req, res) => {
  const { q } = req.query;

  if (!q) {
    return res.status(400).json({ error: 'Search query required' });
  }

  db.all(
    `SELECT * FROM players 
     WHERE name LIKE ? OR phone LIKE ? 
     ORDER BY name LIMIT 10`,
    [`%${q}%`, `%${q}%`],
    (err, players) => {
      if (err) {
        return res.status(500).json({ error: 'Database error' });
      }
      res.json(players);
    }
  );
});

export default router;