import express from 'express';
import { db } from '../database/init.js';
import { authenticateToken } from '../middleware/auth.js';

const router = express.Router();

// End session
router.post('/:id/end', authenticateToken, (req, res) => {
  const sessionId = req.params.id;
  const { 
    discountAmount = 0, 
    discountPercent = 0,
    receivedAmount = 0, 
    paymentMethod = 'cash',
    paymentDetails = ''
  } = req.body;

  // Get session details
  db.get(
    `SELECT s.*, t.type as table_type, t.hourly_rate 
     FROM sessions s 
     JOIN tables t ON s.table_id = t.id 
     WHERE s.id = ? AND s.end_time IS NULL`,
    [sessionId],
    (err, session) => {
      if (err) {
        return res.status(500).json({ error: 'Database error' });
      }

      if (!session) {
        return res.status(404).json({ error: 'Active session not found' });
      }

      const endTime = new Date().toISOString();
      const startTime = new Date(session.start_time);
      const durationMinutes = Math.floor((Date.now() - startTime.getTime()) / 60000);

      // Calculate final amount
      let finalAmount = session.base_amount;
      
      // For room bookings, calculate by hours
      if (session.table_type === 'room') {
        const hours = Math.ceil(durationMinutes / 60);
        finalAmount = session.hourly_rate * hours;
      } else {
        finalAmount = session.base_amount * session.games_count;
      }

      // Add canteen total
      finalAmount += session.canteen_total;

      // Apply discount
      let discountApplied = 0;
      if (discountPercent > 0) {
        discountApplied = Math.floor((finalAmount * discountPercent) / 100);
      } else {
        discountApplied = discountAmount;
      }

      finalAmount -= discountApplied;

      // Update session
      db.run(
        `UPDATE sessions SET 
         end_time = ?, 
         duration_minutes = ?, 
         discount_amount = ?,
         discount_percent = ?,
         final_amount = ?, 
         received_amount = ?,
         payment_method = ?,
         payment_details = ?,
         updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [
          endTime, durationMinutes, discountApplied, discountPercent,
          finalAmount, receivedAmount, paymentMethod, paymentDetails, sessionId
        ],
        (err) => {
          if (err) {
            return res.status(500).json({ error: 'Failed to end session' });
          }

          // Update table status
          db.run(
            'UPDATE tables SET status = ? WHERE id = ?',
            ['free', session.table_id],
            (err) => {
              if (err) {
                return res.status(500).json({ error: 'Failed to update table status' });
              }

              // Create loan if underpayment
              if (receivedAmount < finalAmount) {
                const loanAmount = finalAmount - receivedAmount;
                
                // Get first player name for loan
                db.get(
                  `SELECT p.name, p.phone FROM players p 
                   JOIN session_players sp ON p.id = sp.player_id 
                   WHERE sp.session_id = ? LIMIT 1`,
                  [sessionId],
                  (err, player) => {
                    if (!err && player) {
                      db.run(
                        `INSERT INTO loans 
                         (borrower_name, phone, total_loan, remaining_amount, created_by, notes) 
                         VALUES (?, ?, ?, ?, ?, ?)`,
                        [
                          player.name, player.phone, loanAmount, loanAmount,
                          req.user.id, `Session #${sessionId} - Table ${session.table_id}`
                        ]
                      );
                    }
                  }
                );
              }

              res.json({
                message: 'Session ended successfully',
                sessionId,
                finalAmount,
                receivedAmount,
                durationMinutes
              });
            }
          );
        }
      );
    }
  );
});

// Next game (same table, same players)
router.post('/:id/next-game', authenticateToken, (req, res) => {
  const sessionId = req.params.id;

  // Get current session
  db.get(
    'SELECT * FROM sessions WHERE id = ? AND end_time IS NULL',
    [sessionId],
    (err, session) => {
      if (err) {
        return res.status(500).json({ error: 'Database error' });
      }

      if (!session) {
        return res.status(404).json({ error: 'Active session not found' });
      }

      // End current game
      const endTime = new Date().toISOString();
      const startTime = new Date(session.start_time);
      const durationMinutes = Math.floor((Date.now() - startTime.getTime()) / 60000);

      db.run(
        `UPDATE sessions SET 
         end_time = ?, 
         duration_minutes = ?,
         final_amount = ?,
         updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [endTime, durationMinutes, session.base_amount * session.games_count, sessionId],
        (err) => {
          if (err) {
            return res.status(500).json({ error: 'Failed to end current game' });
          }

          // Create new session
          const newStartTime = new Date().toISOString();
          db.run(
            `INSERT INTO sessions 
             (table_id, start_time, game_type, base_amount, manager_id, linked_session_id) 
             VALUES (?, ?, ?, ?, ?, ?)`,
            [
              session.table_id, newStartTime, session.game_type, 
              session.base_amount, req.user.id, sessionId
            ],
            function(err) {
              if (err) {
                return res.status(500).json({ error: 'Failed to create new session' });
              }

              const newSessionId = this.lastID;

              // Copy players from previous session
              db.all(
                'SELECT player_id FROM session_players WHERE session_id = ?',
                [sessionId],
                (err, players) => {
                  if (err) {
                    return res.status(500).json({ error: 'Failed to get players' });
                  }

                  const playerPromises = players.map(p => {
                    return new Promise((resolve, reject) => {
                      db.run(
                        'INSERT INTO session_players (session_id, player_id) VALUES (?, ?)',
                        [newSessionId, p.player_id],
                        (err) => err ? reject(err) : resolve()
                      );
                    });
                  });

                  Promise.all(playerPromises)
                    .then(() => {
                      res.json({
                        message: 'Next game started',
                        sessionId: newSessionId,
                        previousSessionId: sessionId
                      });
                    })
                    .catch(() => {
                      res.status(500).json({ error: 'Failed to add players to new session' });
                    });
                }
              );
            }
          );
        }
      );
    }
  );
});

// Add player to session
router.post('/:id/add-player', authenticateToken, (req, res) => {
  const sessionId = req.params.id;
  const { name, phone = '' } = req.body;

  if (!name) {
    return res.status(400).json({ error: 'Player name required' });
  }

  // Ensure player exists
  db.run(
    'INSERT OR IGNORE INTO players (name, phone) VALUES (?, ?)',
    [name, phone],
    function(err) {
      if (err) {
        return res.status(500).json({ error: 'Failed to create player' });
      }

      // Get player ID
      db.get(
        'SELECT id FROM players WHERE name = ? AND (phone = ? OR (phone IS NULL AND ? = ""))',
        [name, phone, phone],
        (err, player) => {
          if (err) {
            return res.status(500).json({ error: 'Database error' });
          }

          if (!player) {
            return res.status(500).json({ error: 'Failed to find player' });
          }

          // Add to session
          db.run(
            'INSERT OR IGNORE INTO session_players (session_id, player_id) VALUES (?, ?)',
            [sessionId, player.id],
            (err) => {
              if (err) {
                return res.status(500).json({ error: 'Failed to add player to session' });
              }

              res.json({ message: 'Player added successfully' });
            }
          );
        }
      );
    }
  );
});

// Move players to another table
router.post('/:id/move-players', authenticateToken, (req, res) => {
  const sessionId = req.params.id;
  const { toTableId } = req.body;

  if (!toTableId) {
    return res.status(400).json({ error: 'Destination table ID required' });
  }

  // Check if destination table is free
  db.get(
    'SELECT * FROM sessions WHERE table_id = ? AND end_time IS NULL',
    [toTableId],
    (err, existingSession) => {
      if (err) {
        return res.status(500).json({ error: 'Database error' });
      }

      if (existingSession) {
        return res.status(400).json({ error: 'Destination table is occupied' });
      }

      // Get current session details
      db.get(
        `SELECT s.*, t.base_price, t.type 
         FROM sessions s 
         JOIN tables t ON s.table_id = t.id 
         WHERE s.id = ? AND s.end_time IS NULL`,
        [sessionId],
        (err, session) => {
          if (err) {
            return res.status(500).json({ error: 'Database error' });
          }

          if (!session) {
            return res.status(404).json({ error: 'Active session not found' });
          }

          // End current session (mark as transfer)
          const endTime = new Date().toISOString();
          const durationMinutes = Math.floor((Date.now() - new Date(session.start_time).getTime()) / 60000);

          db.run(
            `UPDATE sessions SET 
             end_time = ?, 
             duration_minutes = ?,
             final_amount = 0,
             received_amount = 0,
             payment_method = 'transfer',
             updated_at = CURRENT_TIMESTAMP
             WHERE id = ?`,
            [endTime, durationMinutes, sessionId],
            (err) => {
              if (err) {
                return res.status(500).json({ error: 'Failed to end current session' });
              }

              // Get destination table pricing
              db.get(
                'SELECT * FROM tables WHERE id = ?',
                [toTableId],
                (err, destTable) => {
                  if (err) {
                    return res.status(500).json({ error: 'Database error' });
                  }

                  let baseAmount = destTable.base_price;
                  if (session.game_type === 'century') {
                    baseAmount *= 2;
                  }

                  // Create new session on destination table
                  const newStartTime = new Date().toISOString();
                  db.run(
                    `INSERT INTO sessions 
                     (table_id, start_time, game_type, base_amount, manager_id, linked_session_id) 
                     VALUES (?, ?, ?, ?, ?, ?)`,
                    [toTableId, newStartTime, session.game_type, baseAmount, req.user.id, sessionId],
                    function(err) {
                      if (err) {
                        return res.status(500).json({ error: 'Failed to create new session' });
                      }

                      const newSessionId = this.lastID;

                      // Copy players
                      db.all(
                        'SELECT player_id FROM session_players WHERE session_id = ?',
                        [sessionId],
                        (err, players) => {
                          if (err) {
                            return res.status(500).json({ error: 'Failed to get players' });
                          }

                          const playerPromises = players.map(p => {
                            return new Promise((resolve, reject) => {
                              db.run(
                                'INSERT INTO session_players (session_id, player_id) VALUES (?, ?)',
                                [newSessionId, p.player_id],
                                (err) => err ? reject(err) : resolve()
                              );
                            });
                          });

                          Promise.all(playerPromises)
                            .then(() => {
                              // Update table statuses
                              db.run(
                                'UPDATE tables SET status = ? WHERE id = ?',
                                ['free', session.table_id],
                                (err) => {
                                  if (err) console.error('Failed to free old table');
                                }
                              );

                              db.run(
                                'UPDATE tables SET status = ? WHERE id = ?',
                                ['occupied', toTableId],
                                (err) => {
                                  if (err) console.error('Failed to occupy new table');
                                }
                              );

                              res.json({
                                message: 'Players moved successfully',
                                oldSessionId: sessionId,
                                newSessionId,
                                toTableId
                              });
                            })
                            .catch(() => {
                              res.status(500).json({ error: 'Failed to move players' });
                            });
                        }
                      );
                    }
                  );
                }
              );
            }
          );
        }
      );
    }
  );
});

export default router;