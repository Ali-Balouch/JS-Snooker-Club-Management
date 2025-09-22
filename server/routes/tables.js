import express from 'express';
import { db } from '../database/init.js';
import { authenticateToken } from '../middleware/auth.js';

const router = express.Router();

// Get all tables with current session info
router.get('/', authenticateToken, (req, res) => {
  const query = `
    SELECT 
      t.*,
      s.id as session_id,
      s.start_time,
      s.games_count,
      s.base_amount,
      s.canteen_total,
      s.game_type,
      GROUP_CONCAT(p.name) as player_names
    FROM tables t
    LEFT JOIN sessions s ON t.id = s.table_id AND s.end_time IS NULL
    LEFT JOIN session_players sp ON s.id = sp.session_id
    LEFT JOIN players p ON sp.player_id = p.id
    GROUP BY t.id
    ORDER BY t.id
  `;

  db.all(query, [], (err, tables) => {
    if (err) {
      return res.status(500).json({ error: 'Database error' });
    }

    const enrichedTables = tables.map(table => ({
      ...table,
      player_names: table.player_names ? table.player_names.split(',') : [],
      elapsed_minutes: table.start_time ? 
        Math.floor((Date.now() - new Date(table.start_time).getTime()) / 60000) : 0,
      current_amount: table.base_amount || 0
    }));

    res.json(enrichedTables);
  });
});

// Get specific table details
router.get('/:id', authenticateToken, (req, res) => {
  const tableId = req.params.id;

  const query = `
    SELECT 
      t.*,
      s.id as session_id,
      s.start_time,
      s.end_time,
      s.games_count,
      s.base_amount,
      s.canteen_total,
      s.game_type,
      s.manager_id,
      u.name as manager_name
    FROM tables t
    LEFT JOIN sessions s ON t.id = s.table_id AND s.end_time IS NULL
    LEFT JOIN users u ON s.manager_id = u.id
    WHERE t.id = ?
  `;

  db.get(query, [tableId], (err, table) => {
    if (err) {
      return res.status(500).json({ error: 'Database error' });
    }

    if (!table) {
      return res.status(404).json({ error: 'Table not found' });
    }

    // Get players for current session
    if (table.session_id) {
      db.all(
        `SELECT p.* FROM players p 
         JOIN session_players sp ON p.id = sp.player_id 
         WHERE sp.session_id = ?`,
        [table.session_id],
        (err, players) => {
          if (err) {
            return res.status(500).json({ error: 'Database error' });
          }

          table.players = players;
          table.elapsed_minutes = table.start_time ? 
            Math.floor((Date.now() - new Date(table.start_time).getTime()) / 60000) : 0;
          
          res.json(table);
        }
      );
    } else {
      table.players = [];
      table.elapsed_minutes = 0;
      res.json(table);
    }
  });
});

// Start session
router.post('/:id/start-session', authenticateToken, (req, res) => {
  const tableId = req.params.id;
  const { players = [], gameType = 'single' } = req.body;

  if (players.length === 0) {
    return res.status(400).json({ error: 'At least one player required' });
  }

  // Check if table is free
  db.get(
    'SELECT * FROM sessions WHERE table_id = ? AND end_time IS NULL',
    [tableId],
    (err, existingSession) => {
      if (err) {
        return res.status(500).json({ error: 'Database error' });
      }

      if (existingSession) {
        return res.status(400).json({ error: 'Table is already occupied' });
      }

      // Get table pricing
      db.get(
        'SELECT * FROM tables WHERE id = ?',
        [tableId],
        (err, table) => {
          if (err) {
            return res.status(500).json({ error: 'Database error' });
          }

          if (!table) {
            return res.status(404).json({ error: 'Table not found' });
          }

          let baseAmount = 0;
          if (table.type === 'room') {
            baseAmount = table.hourly_rate;
          } else {
            baseAmount = table.base_price;
            if (gameType === 'century') {
              baseAmount *= 2; // Century multiplier
            }
          }

          // Create session
          const startTime = new Date().toISOString();
          db.run(
            `INSERT INTO sessions 
             (table_id, start_time, game_type, base_amount, manager_id) 
             VALUES (?, ?, ?, ?, ?)`,
            [tableId, startTime, gameType, baseAmount, req.user.id],
            function(err) {
              if (err) {
                return res.status(500).json({ error: 'Failed to create session' });
              }

              const sessionId = this.lastID;

              // Add players to session
              const playerPromises = players.map(player => {
                return new Promise((resolve, reject) => {
                  // First ensure player exists
                  db.run(
                    'INSERT OR IGNORE INTO players (name, phone) VALUES (?, ?)',
                    [player.name, player.phone || ''],
                    function(err) {
                      if (err) return reject(err);

                      // Get player ID
                      db.get(
                        'SELECT id FROM players WHERE name = ? AND (phone = ? OR phone IS NULL)',
                        [player.name, player.phone || ''],
                        (err, playerRecord) => {
                          if (err) return reject(err);

                          // Link player to session
                          db.run(
                            'INSERT INTO session_players (session_id, player_id) VALUES (?, ?)',
                            [sessionId, playerRecord.id],
                            (err) => {
                              if (err) return reject(err);
                              resolve();
                            }
                          );
                        }
                      );
                    }
                  );
                });
              });

              Promise.all(playerPromises)
                .then(() => {
                  // Update table status
                  db.run(
                    'UPDATE tables SET status = ? WHERE id = ?',
                    ['occupied', tableId],
                    (err) => {
                      if (err) {
                        return res.status(500).json({ error: 'Failed to update table status' });
                      }

                      res.json({
                        sessionId,
                        message: 'Session started successfully'
                      });
                    }
                  );
                })
                .catch(err => {
                  res.status(500).json({ error: 'Failed to add players' });
                });
            }
          );
        }
      );
    }
  );
});

export default router;