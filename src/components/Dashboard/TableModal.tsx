import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { 
  X, Play, Square, Clock, Users, Plus, ArrowRight, 
  ShoppingCart, Receipt, DollarSign, Percent 
} from 'lucide-react';
import toast from 'react-hot-toast';

interface Table {
  id: number;
  name: string;
  type: 'standard' | 'main' | 'room';
  status: 'free' | 'occupied' | 'booked';
  session_id?: number;
  players?: Array<{ id: number; name: string; phone?: string }>;
  elapsed_minutes?: number;
  current_amount?: number;
  base_amount?: number;
  canteen_total?: number;
  game_type?: string;
}

interface TableModalProps {
  table: Table;
  onClose: () => void;
}

interface Player {
  name: string;
  phone?: string;
}

interface CanteenItem {
  id: number;
  description: string;
  quantity: number;
  unit_price: number;
  total: number;
}

export const TableModal: React.FC<TableModalProps> = ({ table, onClose }) => {
  const [players, setPlayers] = useState<Player[]>([{ name: '', phone: '' }]);
  const [gameType, setGameType] = useState<string>('single');
  const [loading, setLoading] = useState(false);
  const [canteenItems, setCanteenItems] = useState<CanteenItem[]>([]);
  const [newCanteenItem, setNewCanteenItem] = useState({
    description: '',
    quantity: 1,
    unitPrice: 0
  });
  const [paymentData, setPaymentData] = useState({
    discountAmount: 0,
    discountPercent: 0,
    receivedAmount: 0,
    paymentMethod: 'cash',
    accountNumber: '',
    transactionId: ''
  });
  const [showCanteen, setShowCanteen] = useState(false);
  const [showPayment, setShowPayment] = useState(false);
  const [moveToTable, setMoveToTable] = useState<number>(0);

  useEffect(() => {
    if (table.session_id) {
      fetchCanteenItems();
    }
  }, [table.session_id]);

  const fetchCanteenItems = async () => {
    try {
      const response = await axios.get(`http://localhost:3001/api/canteen/session/${table.session_id}`);
      setCanteenItems(response.data);
    } catch (error) {
      console.error('Failed to fetch canteen items');
    }
  };

  const handleStartSession = async () => {
    if (players.some(p => !p.name)) {
      toast.error('Please enter all player names');
      return;
    }

    setLoading(true);
    try {
      await axios.post(`http://localhost:3001/api/tables/${table.id}/start-session`, {
        players: players.filter(p => p.name),
        gameType
      });

      toast.success('Session started successfully!');
      onClose();
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to start session');
    } finally {
      setLoading(false);
    }
  };

  const handleEndSession = async () => {
    if (!table.session_id) return;

    setLoading(true);
    try {
      const finalAmount = (table.base_amount || 0) + (table.canteen_total || 0);
      let discount = paymentData.discountAmount;
      
      if (paymentData.discountPercent > 0) {
        discount = Math.floor((finalAmount * paymentData.discountPercent) / 100);
      }

      const payableAmount = finalAmount - discount;

      await axios.post(`http://localhost:3001/api/sessions/${table.session_id}/end`, {
        discountAmount: discount,
        discountPercent: paymentData.discountPercent,
        receivedAmount: paymentData.receivedAmount || payableAmount,
        paymentMethod: paymentData.paymentMethod,
        paymentDetails: JSON.stringify({
          accountNumber: paymentData.accountNumber,
          transactionId: paymentData.transactionId
        })
      });

      toast.success('Session ended successfully!');
      onClose();
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to end session');
    } finally {
      setLoading(false);
    }
  };

  const handleNextGame = async () => {
    if (!table.session_id) return;

    setLoading(true);
    try {
      await axios.post(`http://localhost:3001/api/sessions/${table.session_id}/next-game`);
      toast.success('Next game started!');
      onClose();
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to start next game');
    } finally {
      setLoading(false);
    }
  };

  const handleAddPlayer = async () => {
    if (!table.session_id) return;

    const newPlayer = players[players.length - 1];
    if (!newPlayer.name) {
      toast.error('Please enter player name');
      return;
    }

    try {
      await axios.post(`http://localhost:3001/api/sessions/${table.session_id}/add-player`, newPlayer);
      toast.success('Player added successfully!');
      setPlayers([...players, { name: '', phone: '' }]);
      onClose();
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to add player');
    }
  };

  const handleMovePlayer = async () => {
    if (!table.session_id || !moveToTable) return;

    setLoading(true);
    try {
      await axios.post(`http://localhost:3001/api/sessions/${table.session_id}/move-players`, {
        toTableId: moveToTable
      });
      toast.success('Players moved successfully!');
      onClose();
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to move players');
    } finally {
      setLoading(false);
    }
  };

  const handleAddCanteenItem = async () => {
    if (!table.session_id || !newCanteenItem.description) return;

    try {
      await axios.post(`http://localhost:3001/api/canteen/session/${table.session_id}`, newCanteenItem);
      toast.success('Canteen item added!');
      setNewCanteenItem({ description: '', quantity: 1, unitPrice: 0 });
      fetchCanteenItems();
      onClose();
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to add canteen item');
    }
  };

  const addPlayer = () => {
    setPlayers([...players, { name: '', phone: '' }]);
  };

  const updatePlayer = (index: number, field: string, value: string) => {
    const updated = [...players];
    updated[index] = { ...updated[index], [field]: value };
    setPlayers(updated);
  };

  const formatTime = (minutes: number) => {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;
  };

  const calculateFinalAmount = () => {
    const baseAmount = (table.base_amount || 0);
    const canteenTotal = (table.canteen_total || 0);
    const subtotal = baseAmount + canteenTotal;
    
    let discount = paymentData.discountAmount;
    if (paymentData.discountPercent > 0) {
      discount = Math.floor((subtotal * paymentData.discountPercent) / 100);
    }
    
    return subtotal - discount;
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-xl shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b">
          <div className="flex items-center space-x-3">
            {table.type === 'room' ? (
              <Square className="h-6 w-6 text-purple-600" />
            ) : (
              <Play className="h-6 w-6 text-blue-600" />
            )}
            <div>
              <h2 className="text-xl font-bold">{table.name}</h2>
              <p className="text-sm text-gray-600 capitalize">
                {table.type} • {table.status}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6">
          {/* Free Table - Start Session */}
          {table.status === 'free' && (
            <div className="space-y-4">
              <h3 className="font-semibold text-lg">Start New Session</h3>
              
              {/* Game Type */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Game Type
                </label>
                <select
                  value={gameType}
                  onChange={(e) => setGameType(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="single">Single</option>
                  <option value="double">Double</option>
                  <option value="century">Century</option>
                  {table.type === 'room' && <option value="hourly">Hourly</option>}
                </select>
              </div>

              {/* Players */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Players
                </label>
                {players.map((player, index) => (
                  <div key={index} className="grid grid-cols-2 gap-3 mb-3">
                    <input
                      type="text"
                      placeholder="Player name"
                      value={player.name}
                      onChange={(e) => updatePlayer(index, 'name', e.target.value)}
                      className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <input
                      type="tel"
                      placeholder="Phone (optional)"
                      value={player.phone}
                      onChange={(e) => updatePlayer(index, 'phone', e.target.value)}
                      className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                ))}
                <button
                  onClick={addPlayer}
                  className="flex items-center space-x-2 text-blue-600 hover:text-blue-700 text-sm"
                >
                  <Plus className="h-4 w-4" />
                  <span>Add Player</span>
                </button>
              </div>

              <button
                onClick={handleStartSession}
                disabled={loading}
                className="w-full bg-blue-600 text-white py-3 rounded-lg hover:bg-blue-700 disabled:opacity-50 flex items-center justify-center space-x-2"
              >
                <Play className="h-5 w-5" />
                <span>{loading ? 'Starting...' : 'Start Session'}</span>
              </button>
            </div>
          )}

          {/* Occupied Table - Session Management */}
          {table.status === 'occupied' && (
            <div className="space-y-6">
              {/* Current Session Info */}
              <div className="bg-gray-50 p-4 rounded-lg">
                <h3 className="font-semibold mb-3">Current Session</h3>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="text-gray-600">Players:</span>
                    <div className="font-medium">
                      {table.players?.map(p => p.name).join(', ')}
                    </div>
                  </div>
                  <div>
                    <span className="text-gray-600">Game Type:</span>
                    <div className="font-medium capitalize">{table.game_type}</div>
                  </div>
                  <div>
                    <span className="text-gray-600">Duration:</span>
                    <div className="font-medium">
                      {table.elapsed_minutes ? formatTime(table.elapsed_minutes) : '0m'}
                    </div>
                  </div>
                  <div>
                    <span className="text-gray-600">Amount:</span>
                    <div className="font-medium text-green-600">
                      Rs {(table.base_amount || 0) + (table.canteen_total || 0)}
                    </div>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={handleNextGame}
                  disabled={loading}
                  className="flex items-center justify-center space-x-2 bg-green-600 text-white py-2 px-4 rounded-lg hover:bg-green-700 disabled:opacity-50"
                >
                  <ArrowRight className="h-4 w-4" />
                  <span>Next Game</span>
                </button>

                <button
                  onClick={() => setShowCanteen(!showCanteen)}
                  className="flex items-center justify-center space-x-2 bg-orange-600 text-white py-2 px-4 rounded-lg hover:bg-orange-700"
                >
                  <ShoppingCart className="h-4 w-4" />
                  <span>Canteen</span>
                </button>

                <button
                  onClick={() => setShowPayment(!showPayment)}
                  className="flex items-center justify-center space-x-2 bg-purple-600 text-white py-2 px-4 rounded-lg hover:bg-purple-700"
                >
                  <Receipt className="h-4 w-4" />
                  <span>End Session</span>
                </button>

                <button
                  onClick={handleAddPlayer}
                  className="flex items-center justify-center space-x-2 bg-blue-600 text-white py-2 px-4 rounded-lg hover:bg-blue-700"
                >
                  <Plus className="h-4 w-4" />
                  <span>Add Player</span>
                </button>
              </div>

              {/* Canteen Section */}
              {showCanteen && (
                <div className="border-t pt-6">
                  <h4 className="font-semibold mb-4">Canteen Items</h4>
                  
                  {/* Existing items */}
                  {canteenItems.length > 0 && (
                    <div className="mb-4">
                      {canteenItems.map(item => (
                        <div key={item.id} className="flex justify-between items-center py-2 border-b">
                          <div>
                            <span className="font-medium">{item.description}</span>
                            <span className="text-sm text-gray-600 ml-2">
                              (Qty: {item.quantity} @ Rs {item.unit_price})
                            </span>
                          </div>
                          <span className="font-semibold">Rs {item.total}</span>
                        </div>
                      ))}
                      <div className="pt-2 font-semibold text-right">
                        Total: Rs {canteenItems.reduce((sum, item) => sum + item.total, 0)}
                      </div>
                    </div>
                  )}

                  {/* Add new item */}
                  <div className="space-y-3">
                    <input
                      type="text"
                      placeholder="Item description"
                      value={newCanteenItem.description}
                      onChange={(e) => setNewCanteenItem({...newCanteenItem, description: e.target.value})}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <div className="grid grid-cols-2 gap-3">
                      <input
                        type="number"
                        placeholder="Quantity"
                        min="1"
                        value={newCanteenItem.quantity}
                        onChange={(e) => setNewCanteenItem({...newCanteenItem, quantity: parseInt(e.target.value) || 1})}
                        className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                      <input
                        type="number"
                        placeholder="Unit price"
                        min="0"
                        value={newCanteenItem.unitPrice}
                        onChange={(e) => setNewCanteenItem({...newCanteenItem, unitPrice: parseInt(e.target.value) || 0})}
                        className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                    <button
                      onClick={handleAddCanteenItem}
                      className="w-full bg-orange-600 text-white py-2 rounded-lg hover:bg-orange-700"
                    >
                      Add Item
                    </button>
                  </div>
                </div>
              )}

              {/* Payment Section */}
              {showPayment && (
                <div className="border-t pt-6">
                  <h4 className="font-semibold mb-4">End Session & Payment</h4>
                  
                  {/* Bill Summary */}
                  <div className="bg-gray-50 p-4 rounded-lg mb-4">
                    <div className="space-y-2 text-sm">
                      <div className="flex justify-between">
                        <span>Base Amount:</span>
                        <span>Rs {table.base_amount || 0}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Canteen Total:</span>
                        <span>Rs {table.canteen_total || 0}</span>
                      </div>
                      <div className="border-t pt-2">
                        <div className="flex justify-between font-semibold">
                          <span>Final Amount:</span>
                          <span>Rs {calculateFinalAmount()}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Discount */}
                  <div className="grid grid-cols-2 gap-3 mb-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Discount (Rs)
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={paymentData.discountAmount}
                        onChange={(e) => setPaymentData({
                          ...paymentData, 
                          discountAmount: parseInt(e.target.value) || 0,
                          discountPercent: 0
                        })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Discount (%)
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        value={paymentData.discountPercent}
                        onChange={(e) => setPaymentData({
                          ...paymentData, 
                          discountPercent: parseFloat(e.target.value) || 0,
                          discountAmount: 0
                        })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                  </div>

                  {/* Payment Method */}
                  <div className="mb-4">
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Payment Method
                    </label>
                    <select
                      value={paymentData.paymentMethod}
                      onChange={(e) => setPaymentData({...paymentData, paymentMethod: e.target.value})}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="cash">Cash</option>
                      <option value="online">Online Transfer</option>
                      <option value="mixed">Mixed</option>
                    </select>
                  </div>

                  {/* Online Payment Details */}
                  {(paymentData.paymentMethod === 'online' || paymentData.paymentMethod === 'mixed') && (
                    <div className="grid grid-cols-2 gap-3 mb-4">
                      <input
                        type="text"
                        placeholder="Account number"
                        value={paymentData.accountNumber}
                        onChange={(e) => setPaymentData({...paymentData, accountNumber: e.target.value})}
                        className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                      <input
                        type="text"
                        placeholder="Transaction ID"
                        value={paymentData.transactionId}
                        onChange={(e) => setPaymentData({...paymentData, transactionId: e.target.value})}
                        className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                  )}

                  {/* Received Amount */}
                  <div className="mb-4">
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Received Amount (Leave empty for full payment)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={paymentData.receivedAmount || ''}
                      onChange={(e) => setPaymentData({...paymentData, receivedAmount: parseInt(e.target.value) || 0})}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>

                  <button
                    onClick={handleEndSession}
                    disabled={loading}
                    className="w-full bg-red-600 text-white py-3 rounded-lg hover:bg-red-700 disabled:opacity-50"
                  >
                    {loading ? 'Processing...' : 'End Session & Record Payment'}
                  </button>
                </div>
              )}

              {/* Move Players */}
              <div className="border-t pt-6">
                <h4 className="font-semibold mb-4">Move Players</h4>
                <div className="flex space-x-3">
                  <select
                    value={moveToTable}
                    onChange={(e) => setMoveToTable(parseInt(e.target.value))}
                    className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value={0}>Select destination table</option>
                    {Array.from({length: 13}, (_, i) => i + 1)
                      .filter(num => num !== table.id)
                      .map(num => (
                        <option key={num} value={num}>Table {num}</option>
                      ))}
                  </select>
                  <button
                    onClick={handleMovePlayer}
                    disabled={!moveToTable || loading}
                    className="px-6 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50"
                  >
                    Move
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};