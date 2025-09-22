import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { TableCard } from './TableCard';
import { TableModal } from './TableModal';
import { Clock, Users, DollarSign, TrendingUp } from 'lucide-react';
import toast from 'react-hot-toast';

interface Table {
  id: number;
  name: string;
  type: 'standard' | 'main' | 'room';
  base_price: number;
  hourly_rate: number;
  status: 'free' | 'occupied' | 'booked';
  session_id?: number;
  start_time?: string;
  games_count?: number;
  player_names?: string[];
  elapsed_minutes?: number;
  current_amount?: number;
  game_type?: string;
}

export const Dashboard: React.FC = () => {
  const [tables, setTables] = useState<Table[]>([]);
  const [selectedTable, setSelectedTable] = useState<Table | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchTables();
    const interval = setInterval(fetchTables, 30000); // Refresh every 30 seconds
    return () => clearInterval(interval);
  }, []);

  const fetchTables = async () => {
    try {
      const response = await axios.get('http://localhost:3001/api/tables');
      setTables(response.data);
    } catch (error) {
      toast.error('Failed to fetch tables');
    } finally {
      setLoading(false);
    }
  };

  const handleTableClick = (table: Table) => {
    setSelectedTable(table);
  };

  const closeModal = () => {
    setSelectedTable(null);
    fetchTables(); // Refresh data when modal closes
  };

  // Calculate dashboard stats
  const occupiedTables = tables.filter(t => t.status === 'occupied').length;
  const totalRevenue = tables.reduce((sum, t) => sum + (t.current_amount || 0), 0);
  const totalPlayers = tables.reduce((sum, t) => sum + (t.player_names?.length || 0), 0);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-96">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Dashboard Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-100">
          <div className="flex items-center">
            <div className="p-2 bg-blue-100 rounded-lg">
              <Users className="h-6 w-6 text-blue-600" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">Active Tables</p>
              <p className="text-2xl font-bold text-gray-900">{occupiedTables}/13</p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-100">
          <div className="flex items-center">
            <div className="p-2 bg-green-100 rounded-lg">
              <DollarSign className="h-6 w-6 text-green-600" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">Current Revenue</p>
              <p className="text-2xl font-bold text-gray-900">Rs {totalRevenue}</p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-100">
          <div className="flex items-center">
            <div className="p-2 bg-orange-100 rounded-lg">
              <TrendingUp className="h-6 w-6 text-orange-600" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">Active Players</p>
              <p className="text-2xl font-bold text-gray-900">{totalPlayers}</p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-100">
          <div className="flex items-center">
            <div className="p-2 bg-purple-100 rounded-lg">
              <Clock className="h-6 w-6 text-purple-600" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">Avg Session</p>
              <p className="text-2xl font-bold text-gray-900">
                {occupiedTables > 0 
                  ? Math.round(tables.filter(t => t.elapsed_minutes).reduce((sum, t) => sum + (t.elapsed_minutes || 0), 0) / occupiedTables)
                  : 0} min
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Tables Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
        {tables.map((table) => (
          <TableCard
            key={table.id}
            table={table}
            onClick={() => handleTableClick(table)}
          />
        ))}
      </div>

      {/* Table Modal */}
      {selectedTable && (
        <TableModal
          table={selectedTable}
          onClose={closeModal}
        />
      )}
    </div>
  );
};