import express from 'express';
import { db } from '../database/init.js';
import { authenticateToken } from '../middleware/auth.js';

const router = express.Router();

// Get all loans
router.get('/', authenticateToken, (req, res) => {
  const { status = 'all' } = req.query;

  let query = `
    SELECT 
      l.*,
      u.name as created_by_name,
      (SELECT COUNT(*) FROM loan_payments WHERE loan_id = l.id) as payment_count
    FROM loans l
    JOIN users u ON l.created_by = u.id
  `;

  const params = [];
  
  if (status === 'active') {
    query += ' WHERE l.remaining_amount > 0';
  } else if (status === 'paid') {
    query += ' WHERE l.remaining_amount = 0';
  }

  query += ' ORDER BY l.created_at DESC';

  db.all(query, params, (err, loans) => {
    if (err) {
      return res.status(500).json({ error: 'Database error' });
    }
    res.json(loans);
  });
});

// Create loan
router.post('/', authenticateToken, (req, res) => {
  const { borrowerName, phone, totalLoan, notes = '' } = req.body;

  if (!borrowerName || !totalLoan) {
    return res.status(400).json({ error: 'Borrower name and loan amount required' });
  }

  db.run(
    `INSERT INTO loans 
     (borrower_name, phone, total_loan, remaining_amount, notes, created_by) 
     VALUES (?, ?, ?, ?, ?, ?)`,
    [borrowerName, phone || '', totalLoan, totalLoan, notes, req.user.id],
    function(err) {
      if (err) {
        return res.status(500).json({ error: 'Failed to create loan' });
      }

      res.json({
        id: this.lastID,
        borrowerName,
        totalLoan,
        message: 'Loan created successfully'
      });
    }
  );
});

// Add payment to loan
router.post('/:id/payment', authenticateToken, (req, res) => {
  const loanId = req.params.id;
  const { amount, notes = '' } = req.body;

  if (!amount || amount <= 0) {
    return res.status(400).json({ error: 'Valid payment amount required' });
  }

  // Get loan details
  db.get(
    'SELECT * FROM loans WHERE id = ?',
    [loanId],
    (err, loan) => {
      if (err) {
        return res.status(500).json({ error: 'Database error' });
      }

      if (!loan) {
        return res.status(404).json({ error: 'Loan not found' });
      }

      if (amount > loan.remaining_amount) {
        return res.status(400).json({ error: 'Payment amount exceeds remaining balance' });
      }

      const newAmountPaid = loan.amount_paid + amount;
      const newRemainingAmount = loan.total_loan - newAmountPaid;

      // Record payment
      db.run(
        `INSERT INTO loan_payments (loan_id, amount, manager_id, notes) 
         VALUES (?, ?, ?, ?)`,
        [loanId, amount, req.user.id, notes],
        function(err) {
          if (err) {
            return res.status(500).json({ error: 'Failed to record payment' });
          }

          // Update loan
          db.run(
            `UPDATE loans 
             SET amount_paid = ?, remaining_amount = ?, updated_at = CURRENT_TIMESTAMP 
             WHERE id = ?`,
            [newAmountPaid, newRemainingAmount, loanId],
            (err) => {
              if (err) {
                return res.status(500).json({ error: 'Failed to update loan' });
              }

              res.json({
                message: 'Payment recorded successfully',
                paymentId: this.lastID,
                newRemainingAmount
              });
            }
          );
        }
      );
    }
  );
});

// Get loan history
router.get('/:id/history', authenticateToken, (req, res) => {
  const loanId = req.params.id;

  const query = `
    SELECT 
      lp.*,
      u.name as manager_name
    FROM loan_payments lp
    JOIN users u ON lp.manager_id = u.id
    WHERE lp.loan_id = ?
    ORDER BY lp.payment_date DESC
  `;

  db.all(query, [loanId], (err, payments) => {
    if (err) {
      return res.status(500).json({ error: 'Database error' });
    }
    res.json(payments);
  });
});

// Get borrower summary
router.get('/borrower/:name', authenticateToken, (req, res) => {
  const borrowerName = req.params.name;

  const query = `
    SELECT 
      l.*,
      u.name as created_by_name,
      (SELECT COUNT(*) FROM loan_payments WHERE loan_id = l.id) as payment_count,
      (SELECT SUM(amount) FROM loan_payments WHERE loan_id = l.id) as total_payments
    FROM loans l
    JOIN users u ON l.created_by = u.id
    WHERE l.borrower_name LIKE ?
    ORDER BY l.created_at DESC
  `;

  db.all(query, [`%${borrowerName}%`], (err, loans) => {
    if (err) {
      return res.status(500).json({ error: 'Database error' });
    }

    const summary = {
      borrowerName,
      loans,
      totalLoans: loans.reduce((sum, loan) => sum + loan.total_loan, 0),
      totalPaid: loans.reduce((sum, loan) => sum + loan.amount_paid, 0),
      totalRemaining: loans.reduce((sum, loan) => sum + loan.remaining_amount, 0)
    };

    res.json(summary);
  });
});

export default router;