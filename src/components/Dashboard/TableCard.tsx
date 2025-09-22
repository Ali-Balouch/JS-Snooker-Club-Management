import React from 'react';
import { Clock, Users, Play, Square, Crown } from 'lucide-react';

interface Table {
  id: number;
  name: string;
  type: 'standard' | 'main' | 'room';
  status: 'free' | 'occupied' | 'booked';
  player_names?: string[];
  elapsed_minutes?: number;
  current_amount?: number;
  games_count?: number;
  game_type?: string;
}

interface TableCardProps {
  table: Table;
  onClick: () => void;
}

export const TableCard: React.FC<TableCardProps> = ({ table, onClick }) => {
  const getStatusColor = () => {
    switch (table.status) {
      case 'free':
        return 'bg-green-50 border-green-200 text-green-800';
      case 'occupied':
        return 'bg-red-50 border-red-200 text-red-800';
      case 'booked':
        return 'bg-yellow-50 border-yellow-200 text-yellow-800';
      default:
        return 'bg-gray-50 border-gray-200 text-gray-800';
    }
  };

  const getTypeIcon = () => {
    switch (table.type) {
      case 'main':
        return <Crown className="h-5 w-5 text-yellow-600" />;
      case 'room':
        return <Square className="h-5 w-5 text-purple-600" />;
      default:
        return <Play className="h-5 w-5 text-blue-600" />;
    }
  };

  const formatTime = (minutes: number) => {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;
  };

  return (
    <div
      onClick={onClick}
      className={`
        relative p-6 rounded-xl border-2 cursor-pointer transition-all duration-200
        hover:shadow-lg hover:-translate-y-1
        ${getStatusColor()}
        ${table.status === 'free' ? 'hover:border-blue-300' : ''}
      `}
    >
      {/* Table Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center space-x-2">
          {getTypeIcon()}
          <h3 className="font-bold text-lg">{table.name}</h3>
        </div>
        <span className="text-xs font-medium px-2 py-1 rounded-full bg-white/50 capitalize">
          {table.type}
        </span>
      </div>

      {/* Status Badge */}
      <div className="mb-4">
        <span
          className={`
            inline-flex items-center px-3 py-1 rounded-full text-sm font-medium capitalize
            ${table.status === 'free' ? 'bg-green-100 text-green-800' : ''}
            ${table.status === 'occupied' ? 'bg-red-100 text-red-800' : ''}
            ${table.status === 'booked' ? 'bg-yellow-100 text-yellow-800' : ''}
          `}
        >
          {table.status}
        </span>
      </div>

      {/* Session Info */}
      {table.status === 'occupied' && (
        <div className="space-y-3">
          {/* Players */}
          {table.player_names && table.player_names.length > 0 && (
            <div className="flex items-center text-sm">
              <Users className="h-4 w-4 mr-2" />
              <span className="truncate">
                {table.player_names.slice(0, 2).join(', ')}
                {table.player_names.length > 2 && ` +${table.player_names.length - 2}`}
              </span>
            </div>
          )}

          {/* Elapsed Time */}
          {table.elapsed_minutes !== undefined && (
            <div className="flex items-center text-sm">
              <Clock className="h-4 w-4 mr-2" />
              <span>{formatTime(table.elapsed_minutes)}</span>
            </div>
          )}

          {/* Game Info */}
          {table.game_type && (
            <div className="text-sm">
              <span className="capitalize">{table.game_type}</span>
              {table.games_count && table.games_count > 1 && (
                <span className="ml-2 text-xs bg-white/50 px-2 py-1 rounded">
                  Game {table.games_count}
                </span>
              )}
            </div>
          )}

          {/* Current Amount */}
          {table.current_amount !== undefined && (
            <div className="pt-2 border-t border-white/20">
              <div className="text-lg font-bold">
                Rs {table.current_amount}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Free Table Info */}
      {table.status === 'free' && (
        <div className="text-sm text-gray-600">
          <p>Base Price: Rs {table.base_price}</p>
          {table.type === 'room' && (
            <p>Hourly Rate: Rs {table.hourly_rate}/hr</p>
          )}
        </div>
      )}

      {/* Click indicator */}
      <div className="absolute top-4 right-4 opacity-50">
        <div className="w-2 h-2 bg-current rounded-full"></div>
      </div>
    </div>
  );
};