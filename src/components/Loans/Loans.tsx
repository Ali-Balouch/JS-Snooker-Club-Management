import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Plus, DollarSign, User, Phone, Calendar, Search } from 'lucide-react';
import toast from 'react-hot-toast';

interface Loan {
  id: number;
  borrower_name: string;
  phone?: string;
  total_loan: number;
  amount_paid: number;
  remaining_amount: number;
  notes?: string;
  created_by_name: string;
  created_at: string;
  payment_count: number;
}

interface LoanPayment {
  id: number;
  amount: number;
  manager_name: string;
  payment_date: string;
  notes?: string;
}

export const Loans: React.FC = () => {
  const [loans, setLoans] = useState<Loan[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'active' | 'paid'>('active');
  const [showNewLoan, setShowNewLoan] = useState(false);
  const [selectedLoan, setSelectedLoan] = useState<Loan | null>(null);
  const [payments, setPayments] = useState<LoanPayment[]>([]);
  const [newLoan, setNewLoan] = useState({
    borrowerName: '',
    phone: '',
    totalLoan: 0,
    notes: ''
  });
  const [newPayment, setNewPayment] = useState({
    amount: 0,
    notes: ''
  });

  useEffect(() => {
    fetchLoans();
  }, [filter]);

  const fetchLoans = async () => {
    try {
      const response = await axios.get(`http://localhost:3001/api/loans?status=${filter}`);
      setLoans(response.data);
    } catch (error) {
      toast.error('Failed to fetch loans');
    } finally {
      setLoading(false);
    }
  };

  const fetchLoanHistory = async (loanId: number) => {
    try {
      const response = await axios.get(`http://localhost:3001/api/loans/${loanId}/history`);
      setPayments(response.data);
    } catch (error) {
      toast.error('Failed to fetch loan history');
    }
  };

  const handleCreateLoan = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!newLoan.borrowerName || newLoan.totalLoan <= 0) {
      toast.error('Please enter valid borrower name and loan amount');
      return;
    }

    try {
      await axios.post('http://localhost:3001/api/loans', newLoan);
      toast.success('Loan created successfully!');
      setNewLoan({ borrowerName: '', phone: '', totalLoan: 0, notes: '' });
      setShowNewLoan(false);
      fetchLoans();
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to create loan');
    }
  };

  const handleAddPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!selectedLoan || newPayment.amount <= 0) {
      toast.error('Please enter valid payment amount');
      return;
    }

    if (newPayment.amount > selectedLoan.remaining_amount) {
      toast.error('Payment amount cannot exceed remaining balance');
      return;
    }

    try {
      await axios.post(`http://localhost:3001/api/loans/${selectedLoan.id}/payment`, newPayment);
      toast.success('Payment recorded successfully!');
      setNewPayment({ amount: 0, notes: '' });
      setSelectedLoan(null);
      fetchLoans();
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to record payment');
    }
  };

  const formatCurrency = (amount: number) => {
    return `Rs ${amount.toLocaleString()}`;
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Loan Management</h1>
        <button
          onClick={() => setShowNewLoan(true)}
          className="mt-4 md:mt-0 flex items-center space-x-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" />
          <span>New Loan</span>
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="flex space-x-1 bg-gray-100 rounded-lg p-1">
        {[
          { key: 'active', label: 'Active Loans' },
          { key: 'paid', label: 'Paid Loans' },
          { key: 'all', label: 'All Loans' }
        ].map((tab) => (
          <button
            key={tab.key}
            onClick={() => setFilter(tab.key as any)}
            className={`flex-1 px-4 py-2 text-sm font-medium rounded-md transition-colors ${
              filter === tab.key
                ? 'bg-white text-blue-600 shadow-sm'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Loans List */}
      <div className="grid gap-6">
        {loans.length === 0 ? (
          <div className="text-center py-12">
            <DollarSign className="h-12 w-12 text-gray-400 mx-auto mb-4" />
            <p className="text-gray-500">No loans found</p>
          </div>
        ) : (
          loans.map((loan) => (
            <div key={loan.id} className="bg-white rounded-xl shadow-sm p-6 border border-gray-100">
              <div className="flex flex-col md:flex-row md:items-center md:justify-between">
                <div className="flex-1">
                  <div className="flex items-center space-x-3 mb-2">
                    <User className="h-5 w-5 text-gray-400" />
                    <h3 className="text-lg font-semibold text-gray-900">
                      {loan.borrower_name}
                    </h3>
                    {loan.phone && (
                      <div className="flex items-center text-sm text-gray-500">
                        <Phone className="h-4 w-4 mr-1" />
                        {loan.phone}
                      </div>
                    )}
                  </div>
                  
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                    <div>
                      <span className="text-gray-600">Total Loan:</span>
                      <div className="font-semibold text-gray-900">
                        {formatCurrency(loan.total_loan)}
                      </div>
                    </div>
                    <div>
                      <span className="text-gray-600">Amount Paid:</span>
                      <div className="font-semibold text-green-600">
                        {formatCurrency(loan.amount_paid)}
                      </div>
                    </div>
                    <div>
                      <span className="text-gray-600">Remaining:</span>
                      <div className={`font-semibold ${
                        loan.remaining_amount > 0 ? 'text-red-600' : 'text-green-600'
                      }`}>
                        {formatCurrency(loan.remaining_amount)}
                      </div>
                    </div>
                    <div>
                      <span className="text-gray-600">Created:</span>
                      <div className="text-gray-900">
                        {formatDate(loan.created_at)}
                      </div>
                    </div>
                  </div>

                  {loan.notes && (
                    <div className="mt-2 text-sm text-gray-600">
                      <strong>Notes:</strong> {loan.notes}
                    </div>
                  )}

                  <div className="mt-2 text-xs text-gray-500">
                    Created by: {loan.created_by_name} • {loan.payment_count} payments made
                  </div>
                </div>

                <div className="mt-4 md:mt-0 md:ml-6 flex flex-col space-y-2">
                  {loan.remaining_amount > 0 && (
                    <button
                      onClick={() => {
                        setSelectedLoan(loan);
                        fetchLoanHistory(loan.id);
                      }}
                      className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 text-sm"
                    >
                      Add Payment
                    </button>
                  )}
                  <button
                    onClick={() => fetchLoanHistory(loan.id)}
                    className="px-4 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700 text-sm"
                  >
                    View History
                  </button>
                </div>
              </div>

              {/* Progress Bar */}
              <div className="mt-4">
                <div className="flex justify-between text-xs text-gray-600 mb-1">
                  <span>Payment Progress</span>
                  <span>
                    {loan.total_loan > 0 
                      ? Math.round((loan.amount_paid / loan.total_loan) * 100)
                      : 0}%
                  </span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2">
                  <div
                    className={`h-2 rounded-full ${
                      loan.remaining_amount === 0 ? 'bg-green-500' : 'bg-blue-500'
                    }`}
                    style={{
                      width: loan.total_loan > 0 
                        ? `${(loan.amount_paid / loan.total_loan) * 100}%`
                        : '0%'
                    }}
                  ></div>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* New Loan Modal */}
      {showNewLoan && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full">
            <div className="p-6 border-b">
              <h2 className="text-xl font-bold">Create New Loan</h2>
            </div>
            <form onSubmit={handleCreateLoan} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Borrower Name *
                </label>
                <input
                  type="text"
                  required
                  value={newLoan.borrowerName}
                  onChange={(e) => setNewLoan({...newLoan, borrowerName: e.target.value})}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Phone Number
                </label>
                <input
                  type="tel"
                  value={newLoan.phone}
                  onChange={(e) => setNewLoan({...newLoan, phone: e.target.value})}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Loan Amount *
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  value={newLoan.totalLoan || ''}
                  onChange={(e) => setNewLoan({...newLoan, totalLoan: parseInt(e.target.value) || 0})}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Notes
                </label>
                <textarea
                  value={newLoan.notes}
                  onChange={(e) => setNewLoan({...newLoan, notes: e.target.value})}
                  rows={3}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="flex space-x-3 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setShowNewLoan(false);
                    setNewLoan({ borrowerName: '', phone: '', totalLoan: 0, notes: '' });
                  }}
                  className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
                >
                  Create Loan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Payment Modal */}
      {selectedLoan && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full">
            <div className="p-6 border-b">
              <h2 className="text-xl font-bold">Add Payment</h2>
              <p className="text-sm text-gray-600 mt-1">
                {selectedLoan.borrower_name} • Remaining: {formatCurrency(selectedLoan.remaining_amount)}
              </p>
            </div>
            
            <form onSubmit={handleAddPayment} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Payment Amount *
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  max={selectedLoan.remaining_amount}
                  value={newPayment.amount || ''}
                  onChange={(e) => setNewPayment({...newPayment, amount: parseInt(e.target.value) || 0})}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <p className="text-xs text-gray-500 mt-1">
                  Maximum: {formatCurrency(selectedLoan.remaining_amount)}
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Payment Notes
                </label>
                <textarea
                  value={newPayment.notes}
                  onChange={(e) => setNewPayment({...newPayment, notes: e.target.value})}
                  rows={3}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {/* Payment History */}
              {payments.length > 0 && (
                <div>
                  <h4 className="font-medium text-gray-900 mb-2">Recent Payments</h4>
                  <div className="max-h-32 overflow-y-auto border rounded-lg">
                    {payments.slice(0, 5).map((payment) => (
                      <div key={payment.id} className="flex justify-between items-center p-2 border-b last:border-b-0 text-sm">
                        <div>
                          <span className="font-medium">{formatCurrency(payment.amount)}</span>
                          <span className="text-gray-500 ml-2">by {payment.manager_name}</span>
                        </div>
                        <span className="text-gray-500">
                          {formatDate(payment.payment_date)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex space-x-3 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedLoan(null);
                    setNewPayment({ amount: 0, notes: '' });
                    setPayments([]);
                  }}
                  className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700"
                >
                  Record Payment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};