import express from 'express';
import { db } from '../database/init.js';
import { authenticateToken } from '../middleware/auth.js';

const router = express.Router();

// Add canteen item to session
router.post('/session/:sessionId', authenticateToken, (req, res) => {
  const sessionId = req.params.sessionId;
  const { description, quantity, unitPrice } = req.body;

  if (!description || !quantity || !unitPrice) {
    return res.status(400).json({ error: 'Description, quantity, and unit price required' });
  }

  const total = quantity * unitPrice;

  db.run(
    `INSERT INTO canteen_items (session_id, description, quantity, unit_price, total) 
     VALUES (?, ?, ?, ?, ?)`,
    [sessionId, description, quantity, unitPrice, total],
    function(err) {
      if (err) {
        return res.status(500).json({ error: 'Failed to add canteen item' });
      }

      // Update session canteen total
      db.run(
        `UPDATE sessions 
         SET canteen_total = (
           SELECT COALESCE(SUM(total), 0) 
           FROM canteen_items 
           WHERE session_id = ?
         ),
         updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [sessionId, sessionId],
        (err) => {
          if (err) {
            return res.status(500).json({ error: 'Failed to update session total' });
          }

          res.json({
            id: this.lastID,
            description,
            quantity,
            unitPrice,
            total,
            message: 'Canteen item added successfully'
          });
        }
      );
    }
  );
});

// Get canteen items for session
router.get('/session/:sessionId', authenticateToken, (req, res) => {
  const sessionId = req.params.sessionId;

  db.all(
    'SELECT * FROM canteen_items WHERE session_id = ? ORDER BY created_at DESC',
    [sessionId],
    (err, items) => {
      if (err) {
        return res.status(500).json({ error: 'Database error' });
      }
      res.json(items);
    }
  );
});

// Remove canteen item
router.delete('/:id', authenticateToken, (req, res) => {
  const itemId = req.params.id;

  // Get session ID first
  db.get(
    'SELECT session_id FROM canteen_items WHERE id = ?',
    [itemId],
    (err, item) => {
      if (err) {
        return res.status(500).json({ error: 'Database error' });
      }

      if (!item) {
        return res.status(404).json({ error: 'Canteen item not found' });
      }

      const sessionId = item.session_id;

      db.run(
        'DELETE FROM canteen_items WHERE id = ?',
        [itemId],
        (err) => {
          if (err) {
            return res.status(500).json({ error: 'Failed to delete canteen item' });
          }

          // Update session canteen total
          db.run(
            `UPDATE sessions 
             SET canteen_total = (
               SELECT COALESCE(SUM(total), 0) 
               FROM canteen_items 
               WHERE session_id = ?
             ),
             updated_at = CURRENT_TIMESTAMP
             WHERE id = ?`,
            [sessionId, sessionId],
            (err) => {
              if (err) {
                return res.status(500).json({ error: 'Failed to update session total' });
              }

              res.json({ message: 'Canteen item removed successfully' });
            }
          );
        }
      );
    }
  );
});

export default router;