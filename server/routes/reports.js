import express from 'express';
import { db } from '../database/init.js';
import { authenticateToken } from '../middleware/auth.js';
import { Parser } from 'json2csv';

const router = express.Router();

// Daily report
router.get('/daily', authenticateToken, (req, res) => {
  const { date = new Date().toISOString().split('T')[0] } = req.query;

  const startDate = `${date} 00:00:00`;
  const endDate = `${date} 23:59:59`;

  const query = `
    SELECT 
      s.*,
      t.name as table_name,
      t.type as table_type,
      u.name as manager_name,
      GROUP_CONCAT(p.name) as player_names,
      (SELECT COALESCE(SUM(total), 0) FROM canteen_items WHERE session_id = s.id) as canteen_total_calc
    FROM sessions s
    JOIN tables t ON s.table_id = t.id
    JOIN users u ON s.manager_id = u.id
    LEFT JOIN session_players sp ON s.id = sp.session_id
    LEFT JOIN players p ON sp.player_id = p.id
    WHERE s.start_time BETWEEN ? AND ?
    GROUP BY s.id
    ORDER BY s.start_time DESC
  `;

  db.all(query, [startDate, endDate], (err, sessions) => {
    if (err) {
      return res.status(500).json({ error: 'Database error' });
    }

    // Calculate summary
    const summary = {
      date,
      totalSessions: sessions.length,
      totalRevenue: sessions.reduce((sum, s) => sum + (s.final_amount || 0), 0),
      totalReceived: sessions.reduce((sum, s) => sum + (s.received_amount || 0), 0),
      totalCanteen: sessions.reduce((sum, s) => sum + (s.canteen_total || 0), 0),
      totalDiscounts: sessions.reduce((sum, s) => sum + (s.discount_amount || 0), 0),
      tableBreakdown: {}
    };

    // Table-wise breakdown
    sessions.forEach(session => {
      const tableKey = `Table ${session.table_id}`;
      if (!summary.tableBreakdown[tableKey]) {
        summary.tableBreakdown[tableKey] = {
          sessions: 0,
          revenue: 0,
          totalMinutes: 0
        };
      }

      summary.tableBreakdown[tableKey].sessions++;
      summary.tableBreakdown[tableKey].revenue += session.final_amount || 0;
      summary.tableBreakdown[tableKey].totalMinutes += session.duration_minutes || 0;
    });

    res.json({
      summary,
      sessions: sessions.map(s => ({
        ...s,
        player_names: s.player_names ? s.player_names.split(',') : []
      }))
    });
  });
});

// Export daily report as CSV
router.get('/daily/export', authenticateToken, (req, res) => {
  const { date = new Date().toISOString().split('T')[0] } = req.query;

  const startDate = `${date} 00:00:00`;
  const endDate = `${date} 23:59:59`;

  const query = `
    SELECT 
      s.id,
      s.start_time,
      s.end_time,
      s.duration_minutes,
      s.games_count,
      s.game_type,
      t.name as table_name,
      GROUP_CONCAT(p.name) as players,
      s.base_amount,
      s.canteen_total,
      s.discount_amount,
      s.final_amount,
      s.received_amount,
      s.payment_method,
      u.name as manager
    FROM sessions s
    JOIN tables t ON s.table_id = t.id
    JOIN users u ON s.manager_id = u.id
    LEFT JOIN session_players sp ON s.id = sp.session_id
    LEFT JOIN players p ON sp.player_id = p.id
    WHERE s.start_time BETWEEN ? AND ?
    GROUP BY s.id
    ORDER BY s.start_time
  `;

  db.all(query, [startDate, endDate], (err, sessions) => {
    if (err) {
      return res.status(500).json({ error: 'Database error' });
    }

    try {
      const parser = new Parser({
        fields: [
          'id', 'start_time', 'end_time', 'duration_minutes', 'games_count',
          'game_type', 'table_name', 'players', 'base_amount', 'canteen_total',
          'discount_amount', 'final_amount', 'received_amount', 'payment_method', 'manager'
        ]
      });

      const csv = parser.parse(sessions);

      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="daily_report_${date}.csv"`);
      res.send(csv);
    } catch (error) {
      res.status(500).json({ error: 'Failed to generate CSV' });
    }
  });
});

// Manager performance report
router.get('/manager/:managerId', authenticateToken, (req, res) => {
  const managerId = req.params.managerId;
  const { startDate, endDate } = req.query;

  let dateFilter = '';
  const params = [managerId];

  if (startDate && endDate) {
    dateFilter = ' AND s.start_time BETWEEN ? AND ?';
    params.push(`${startDate} 00:00:00`, `${endDate} 23:59:59`);
  }

  const query = `
    SELECT 
      s.*,
      t.name as table_name,
      COUNT(DISTINCT DATE(s.start_time)) as days_worked,
      COUNT(*) as total_sessions,
      SUM(s.final_amount) as total_revenue,
      SUM(s.received_amount) as total_received,
      AVG(s.duration_minutes) as avg_duration
    FROM sessions s
    JOIN tables t ON s.table_id = t.id
    WHERE s.manager_id = ? ${dateFilter}
    GROUP BY DATE(s.start_time)
    ORDER BY s.start_time DESC
  `;

  db.all(query, params, (err, dailyStats) => {
    if (err) {
      return res.status(500).json({ error: 'Database error' });
    }

    // Get manager details
    db.get(
      'SELECT name, email, phone FROM users WHERE id = ?',
      [managerId],
      (err, manager) => {
        if (err) {
          return res.status(500).json({ error: 'Database error' });
        }

        const summary = {
          manager,
          totalDays: dailyStats.length,
          totalSessions: dailyStats.reduce((sum, day) => sum + day.total_sessions, 0),
          totalRevenue: dailyStats.reduce((sum, day) => sum + day.total_revenue, 0),
          totalReceived: dailyStats.reduce((sum, day) => sum + day.total_received, 0),
          avgSessionDuration: dailyStats.length > 0 ? 
            dailyStats.reduce((sum, day) => sum + day.avg_duration, 0) / dailyStats.length : 0
        };

        res.json({
          summary,
          dailyBreakdown: dailyStats
        });
      }
    );
  });
});

// Player activity report
router.get('/player/:playerId', authenticateToken, (req, res) => {
  const playerId = req.params.playerId;
  const { limit = 50 } = req.query;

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
    LIMIT ?
  `;

  db.all(query, [playerId, playerId, limit], (err, sessions) => {
    if (err) {
      return res.status(500).json({ error: 'Database error' });
    }

    // Get player details
    db.get(
      'SELECT * FROM players WHERE id = ?',
      [playerId],
      (err, player) => {
        if (err) {
          return res.status(500).json({ error: 'Database error' });
        }

        const summary = {
          player,
          totalSessions: sessions.length,
          totalMinutesPlayed: sessions.reduce((sum, s) => sum + (s.duration_minutes || 0), 0),
          totalAmountPaid: sessions.reduce((sum, s) => sum + (s.received_amount || 0), 0),
          favoriteTable: getFavoriteTable(sessions),
          preferredGameType: getPreferredGameType(sessions)
        };

        res.json({
          summary,
          recentSessions: sessions
        });
      }
    );
  });
});

// Revenue trends
router.get('/trends', authenticateToken, (req, res) => {
  const { days = 30 } = req.query;

  const query = `
    SELECT 
      DATE(start_time) as date,
      COUNT(*) as sessions,
      SUM(final_amount) as revenue,
      SUM(received_amount) as received,
      SUM(canteen_total) as canteen,
      AVG(duration_minutes) as avg_duration
    FROM sessions
    WHERE start_time >= datetime('now', '-${parseInt(days)} days')
    GROUP BY DATE(start_time)
    ORDER BY date DESC
  `;

  db.all(query, [], (err, trends) => {
    if (err) {
      return res.status(500).json({ error: 'Database error' });
    }

    res.json(trends);
  });
});

// Helper functions
const getFavoriteTable = (sessions) => {
  const tableCounts = {};
  sessions.forEach(session => {
    const tableName = session.table_name;
    tableCounts[tableName] = (tableCounts[tableName] || 0) + 1;
  });

  return Object.keys(tableCounts).reduce((a, b) => 
    tableCounts[a] > tableCounts[b] ? a : b, 'N/A'
  );
};

const getPreferredGameType = (sessions) => {
  const gameTypeCounts = {};
  sessions.forEach(session => {
    const gameType = session.game_type;
    gameTypeCounts[gameType] = (gameTypeCounts[gameType] || 0) + 1;
  });

  return Object.keys(gameTypeCounts).reduce((a, b) => 
    gameTypeCounts[a] > gameTypeCounts[b] ? a : b, 'N/A'
  );
};

export default router;