import React, { useState, useEffect, useCallback } from 'react';
import { 
  Users, Plus, Trash2, Building, Home, ChevronRight, 
  AlertCircle, Loader2, Check, ArrowLeft, RefreshCw, Camera,
  User, DollarSign, Edit2, X, Save, MapPin
} from 'lucide-react';
import * as api from '../utils/api';

function OwnerManagement({ onBack, onSelectProperty }) {
  const [owners, setOwners] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedOwner, setSelectedOwner] = useState(null);
  const [selectedFloor, setSelectedFloor] = useState(null);
  
  // Add new item states
  const [showAddOwner, setShowAddOwner] = useState(false);
  const [showAddFloor, setShowAddFloor] = useState(false);
  const [showAddRoom, setShowAddRoom] = useState(false);
  const [newItemName, setNewItemName] = useState('');
  const [newOwnerLocation, setNewOwnerLocation] = useState('');
  const [newTenantName, setNewTenantName] = useState('');
  const [newSecurityDeposit, setNewSecurityDeposit] = useState('');
  const [saving, setSaving] = useState(false);
  
  // Edit room states
  const [editingRoom, setEditingRoom] = useState(null);
  const [editTenantName, setEditTenantName] = useState('');
  const [editSecurityDeposit, setEditSecurityDeposit] = useState('');
  
  // Edit owner states
  const [editingOwner, setEditingOwner] = useState(null);
  const [editOwnerName, setEditOwnerName] = useState('');
  const [editOwnerLocation, setEditOwnerLocation] = useState('');

  // Load owners from API
  const loadOwners = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getOwners();
      setOwners(data.owners || []);
    } catch (err) {
      console.error('Error loading owners:', err);
      setError('Failed to load owners. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOwners();
  }, [loadOwners]);

  // Add new owner
  const handleAddOwner = async () => {
    if (!newItemName.trim()) return;
    
    setSaving(true);
    setError(null);
    try {
      const data = await api.createOwner(newItemName.trim(), newOwnerLocation.trim());
      setOwners(prev => [...prev, data]);
      setNewItemName('');
      setNewOwnerLocation('');
      setShowAddOwner(false);
    } catch (err) {
      console.error('Error adding owner:', err);
      setError('Failed to add owner. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  // Update owner
  const handleUpdateOwner = async (ownerId) => {
    setSaving(true);
    setError(null);
    try {
      await api.updateOwner(ownerId, editOwnerName.trim(), editOwnerLocation.trim());
      setOwners(prev => prev.map(o => 
        o.id === ownerId 
          ? { ...o, name: editOwnerName.trim(), location: editOwnerLocation.trim() }
          : o
      ));
      setEditingOwner(null);
      setEditOwnerName('');
      setEditOwnerLocation('');
    } catch (err) {
      console.error('Error updating owner:', err);
      setError('Failed to update owner. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  // Delete owner
  const handleDeleteOwner = async (ownerId) => {
    if (!window.confirm('Are you sure you want to delete this owner and all their properties?')) return;
    
    try {
      await api.deleteOwner(ownerId);
      setOwners(prev => prev.filter(o => o.id !== ownerId));
      if (selectedOwner?.id === ownerId) {
        setSelectedOwner(null);
        setSelectedFloor(null);
      }
    } catch (err) {
      console.error('Error deleting owner:', err);
      setError('Failed to delete owner. Please try again.');
    }
  };

  // Add new floor
  const handleAddFloor = async () => {
    if (!newItemName.trim() || !selectedOwner) return;
    
    setSaving(true);
    setError(null);
    try {
      const data = await api.createFloor(selectedOwner.id, newItemName.trim());
      
      // Update local state
      setOwners(prev => prev.map(o => 
        o.id === selectedOwner.id 
          ? { ...o, floors: [...(o.floors || []), data] }
          : o
      ));
      
      // Update selected owner
      setSelectedOwner(prev => ({
        ...prev,
        floors: [...(prev.floors || []), data]
      }));
      
      setNewItemName('');
      setShowAddFloor(false);
    } catch (err) {
      console.error('Error adding floor:', err);
      setError('Failed to add floor. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  // Delete floor
  const handleDeleteFloor = async (floorId) => {
    if (!window.confirm('Are you sure you want to delete this floor and all its rooms?')) return;
    if (!selectedOwner) return;
    
    try {
      await api.deleteFloor(selectedOwner.id, floorId);
      
      // Update local state
      setOwners(prev => prev.map(o => 
        o.id === selectedOwner.id 
          ? { ...o, floors: (o.floors || []).filter(f => f.id !== floorId) }
          : o
      ));
      
      // Update selected owner
      setSelectedOwner(prev => ({
        ...prev,
        floors: (prev.floors || []).filter(f => f.id !== floorId)
      }));
      
      if (selectedFloor?.id === floorId) {
        setSelectedFloor(null);
      }
    } catch (err) {
      console.error('Error deleting floor:', err);
      setError('Failed to delete floor. Please try again.');
    }
  };

  // Add new room with tenant info
  const handleAddRoom = async () => {
    if (!newItemName.trim() || !selectedOwner || !selectedFloor) return;
    
    setSaving(true);
    setError(null);
    try {
      const tenantName = newTenantName.trim();
      const securityDeposit = parseFloat(newSecurityDeposit) || 0;
      
      const data = await api.createRoom(
        selectedOwner.id, 
        selectedFloor.id, 
        newItemName.trim(),
        tenantName,
        securityDeposit
      );
      
      // Update local state
      const newRoom = {
        ...data,
        tenantName: tenantName,
        securityDeposit: securityDeposit
      };
      
      setOwners(prev => prev.map(o => 
        o.id === selectedOwner.id 
          ? {
              ...o,
              floors: (o.floors || []).map(f => 
                f.id === selectedFloor.id 
                  ? { ...f, rooms: [...(f.rooms || []), newRoom] }
                  : f
              )
            }
          : o
      ));
      
      // Update selected owner and floor
      setSelectedOwner(prev => ({
        ...prev,
        floors: (prev.floors || []).map(f => 
          f.id === selectedFloor.id 
            ? { ...f, rooms: [...(f.rooms || []), newRoom] }
            : f
        )
      }));
      
      setSelectedFloor(prev => ({
        ...prev,
        rooms: [...(prev.rooms || []), newRoom]
      }));
      
      setNewItemName('');
      setNewTenantName('');
      setNewSecurityDeposit('');
      setShowAddRoom(false);
    } catch (err) {
      console.error('Error adding room:', err);
      setError('Failed to add room. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  // Update room tenant details
  const handleUpdateRoom = async (roomId) => {
    if (!selectedOwner || !selectedFloor) return;
    
    setSaving(true);
    setError(null);
    try {
      const tenantName = editTenantName.trim();
      const securityDeposit = parseFloat(editSecurityDeposit) || 0;
      
      await api.updateRoom(
        selectedOwner.id, 
        selectedFloor.id, 
        roomId,
        tenantName,
        securityDeposit
      );
      
      // Update local state
      const updateRooms = (rooms) => 
        (rooms || []).map(r => 
          r.id === roomId 
            ? { ...r, tenantName, securityDeposit }
            : r
        );
      
      setOwners(prev => prev.map(o => 
        o.id === selectedOwner.id 
          ? {
              ...o,
              floors: (o.floors || []).map(f => 
                f.id === selectedFloor.id 
                  ? { ...f, rooms: updateRooms(f.rooms) }
                  : f
              )
            }
          : o
      ));
      
      setSelectedOwner(prev => ({
        ...prev,
        floors: (prev.floors || []).map(f => 
          f.id === selectedFloor.id 
            ? { ...f, rooms: updateRooms(f.rooms) }
            : f
        )
      }));
      
      setSelectedFloor(prev => ({
        ...prev,
        rooms: updateRooms(prev.rooms)
      }));
      
      setEditingRoom(null);
    } catch (err) {
      console.error('Error updating room:', err);
      setError('Failed to update room. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  // Start editing a room
  const startEditRoom = (room) => {
    setEditingRoom(room.id);
    setEditTenantName(room.tenantName || '');
    setEditSecurityDeposit(room.securityDeposit?.toString() || '');
  };

  // Cancel editing
  const cancelEdit = () => {
    setEditingRoom(null);
    setEditTenantName('');
    setEditSecurityDeposit('');
  };

  // Delete room
  const handleDeleteRoom = async (roomId) => {
    if (!window.confirm('Are you sure you want to delete this room?')) return;
    if (!selectedOwner || !selectedFloor) return;
    
    try {
      await api.deleteRoom(selectedOwner.id, selectedFloor.id, roomId);
      
      // Update local state
      setOwners(prev => prev.map(o => 
        o.id === selectedOwner.id 
          ? {
              ...o,
              floors: (o.floors || []).map(f => 
                f.id === selectedFloor.id 
                  ? { ...f, rooms: (f.rooms || []).filter(r => r.id !== roomId) }
                  : f
              )
            }
          : o
      ));
      
      // Update selected owner and floor
      setSelectedOwner(prev => ({
        ...prev,
        floors: (prev.floors || []).map(f => 
          f.id === selectedFloor.id 
            ? { ...f, rooms: (f.rooms || []).filter(r => r.id !== roomId) }
            : f
        )
      }));
      
      setSelectedFloor(prev => ({
        ...prev,
        rooms: (prev.rooms || []).filter(r => r.id !== roomId)
      }));
    } catch (err) {
      console.error('Error deleting room:', err);
      setError('Failed to delete room. Please try again.');
    }
  };

  // Select a room for comparison
  const handleSelectRoom = (room) => {
    onSelectProperty({
      owner: selectedOwner.name,
      ownerId: selectedOwner.id,
      location: selectedOwner.location || '',
      floor: selectedFloor.name,
      floorId: selectedFloor.id,
      room: room.name,
      roomId: room.id,
      tenantName: room.tenantName,
      securityDeposit: room.securityDeposit
    });
  };

  // Navigate back in the hierarchy
  const handleNavigateBack = () => {
    if (selectedFloor) {
      setSelectedFloor(null);
    } else if (selectedOwner) {
      setSelectedOwner(null);
    } else {
      onBack();
    }
  };

  // Get current breadcrumb
  const getBreadcrumb = () => {
    const parts = ['All Owners'];
    if (selectedOwner) parts.push(selectedOwner.name);
    if (selectedFloor) parts.push(selectedFloor.name);
    return parts;
  };

  // Loading state
  if (loading) {
    return (
      <div className="card p-12 flex flex-col items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary-600 mb-4" />
        <p className="text-dark-400">Loading properties...</p>
      </div>
    );
  }

  return (
    <div className="card">
      {/* Header */}
      <div className="p-6 border-b border-dark-700/50">
        <div className="flex items-center justify-between mb-4">
          <button
            onClick={handleNavigateBack}
            className="flex items-center space-x-2 text-dark-400 hover:text-dark-100 transition-colors"
          >
            <ArrowLeft className="h-5 w-5" />
            <span>Back</span>
          </button>
          
          <button
            onClick={loadOwners}
            className="flex items-center space-x-2 text-dark-400 hover:text-dark-300 transition-colors"
          >
            <RefreshCw className="h-4 w-4" />
            <span className="text-sm">Refresh</span>
          </button>
        </div>

        {/* Breadcrumb */}
        <div className="flex items-center space-x-2 text-sm">
          {getBreadcrumb().map((part, index) => (
            <React.Fragment key={index}>
              {index > 0 && <ChevronRight className="h-4 w-4 text-dark-500" />}
              <span className={index === getBreadcrumb().length - 1 ? 'text-primary-600 font-medium' : 'text-dark-400'}>
                {part}
              </span>
            </React.Fragment>
          ))}
        </div>

        <h2 className="text-xl font-bold text-dark-100 mt-3 flex items-center">
          {!selectedOwner && <Users className="h-6 w-6 mr-2 text-primary-600" />}
          {selectedOwner && !selectedFloor && <Building className="h-6 w-6 mr-2 text-primary-600" />}
          {selectedFloor && <Home className="h-6 w-6 mr-2 text-primary-600" />}
          {!selectedOwner && 'Property Owners'}
          {selectedOwner && !selectedFloor && `${selectedOwner.name}'s Floors`}
          {selectedFloor && `${selectedFloor.name} - Rooms`}
        </h2>
      </div>

      {/* Error Alert */}
      {error && (
        <div className="mx-6 mt-4 p-4 bg-red-500/10 border border-red-500/30 rounded-lg flex items-start space-x-3">
          <AlertCircle className="h-5 w-5 text-red-500 flex-shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="text-sm text-red-400">{error}</p>
          </div>
          <button onClick={() => setError(null)} className="text-red-400 hover:text-red-400">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="p-6">
        {/* Owners List */}
        {!selectedOwner && (
          <>
            {owners.length === 0 ? (
              <div className="text-center py-12">
                <Users className="h-12 w-12 mx-auto text-gray-300 mb-4" />
                <p className="text-dark-400 mb-4">No owners yet. Add your first property owner.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
                {owners.map(owner => (
                  <div
                    key={owner.id}
                    className="border rounded-xl p-4 hover:border-primary-300 hover:bg-primary-500/10/50 transition-all cursor-pointer group"
                    onClick={() => editingOwner !== owner.id && setSelectedOwner(owner)}
                  >
                    {editingOwner === owner.id ? (
                      // Edit mode
                      <div className="space-y-3" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center space-x-2">
                          <User className="h-4 w-4 text-dark-500" />
                          <input
                            type="text"
                            value={editOwnerName}
                            onChange={(e) => setEditOwnerName(e.target.value)}
                            placeholder="Owner name"
                            className="flex-1 px-3 py-1.5 text-sm bg-dark-700 text-dark-100 placeholder-dark-400 border border-dark-600 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                            autoFocus
                          />
                        </div>
                        <div className="flex items-center space-x-2">
                          <MapPin className="h-4 w-4 text-dark-500" />
                          <input
                            type="text"
                            value={editOwnerLocation}
                            onChange={(e) => setEditOwnerLocation(e.target.value)}
                            placeholder="Location (e.g., Seattle, WA)"
                            className="flex-1 px-3 py-1.5 text-sm bg-dark-700 text-dark-100 placeholder-dark-400 border border-dark-600 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                          />
                        </div>
                        <div className="flex justify-end space-x-2">
                          <button
                            onClick={() => { setEditingOwner(null); setEditOwnerName(''); setEditOwnerLocation(''); }}
                            className="px-3 py-1.5 text-sm border border-dark-600 rounded-lg hover:bg-dark-700/50"
                          >
                            Cancel
                          </button>
                          <button
                            onClick={() => handleUpdateOwner(owner.id)}
                            disabled={saving}
                            className="px-3 py-1.5 text-sm bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:bg-dark-600 flex items-center space-x-1"
                          >
                            {saving ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />}
                            <span>Save</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      // Display mode
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-3">
                          <div className="w-10 h-10 bg-primary-500/100/20 rounded-full flex items-center justify-center">
                            <span className="text-xl">🏠</span>
                          </div>
                          <div>
                            <h3 className="font-medium text-dark-100">{owner.name}</h3>
                            {owner.location && (
                              <p className="text-xs text-dark-400 flex items-center">
                                <MapPin className="h-3 w-3 mr-1" />
                                {owner.location}
                              </p>
                            )}
                            <p className="text-xs text-dark-500">
                              {(owner.floors || []).length} floor{(owner.floors || []).length !== 1 ? 's' : ''}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center space-x-1">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingOwner(owner.id);
                              setEditOwnerName(owner.name);
                              setEditOwnerLocation(owner.location || '');
                            }}
                            className="p-2 text-dark-500 hover:text-primary-600 hover:bg-primary-500/10 rounded-lg opacity-0 group-hover:opacity-100 transition-all"
                          >
                            <Edit2 className="h-4 w-4" />
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteOwner(owner.id);
                            }}
                            className="p-2 text-dark-500 hover:text-red-500 hover:bg-red-500/10 rounded-lg opacity-0 group-hover:opacity-100 transition-all"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                          <ChevronRight className="h-5 w-5 text-dark-500 group-hover:text-primary-600" />
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Add Owner Button */}
            {!showAddOwner ? (
              <button
                onClick={() => setShowAddOwner(true)}
                className="w-full border-2 border-dashed border-dark-600 rounded-xl p-4 flex items-center justify-center space-x-2 text-dark-400 hover:border-primary-400 hover:text-primary-600 hover:bg-primary-500/10/50 transition-all"
              >
                <Plus className="h-5 w-5" />
                <span>Add New Owner</span>
              </button>
            ) : (
              <div className="border rounded-xl p-4 bg-dark-800/60">
                <div className="space-y-3">
                  <div className="flex items-center space-x-3">
                    <User className="h-5 w-5 text-dark-500" />
                    <input
                      type="text"
                      value={newItemName}
                      onChange={(e) => setNewItemName(e.target.value)}
                      placeholder="Enter owner name..."
                      className="flex-1 px-4 py-2 bg-dark-700 text-dark-100 placeholder-dark-400 border border-dark-600 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                      autoFocus
                    />
                  </div>
                  <div className="flex items-center space-x-3">
                    <MapPin className="h-5 w-5 text-dark-500" />
                    <input
                      type="text"
                      value={newOwnerLocation}
                      onChange={(e) => setNewOwnerLocation(e.target.value)}
                      placeholder="Location (e.g., Seattle, WA) - for repair pricing"
                      className="flex-1 px-4 py-2 bg-dark-700 text-dark-100 placeholder-dark-400 border border-dark-600 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                      onKeyPress={(e) => e.key === 'Enter' && handleAddOwner()}
                    />
                  </div>
                  <div className="flex justify-end space-x-2">
                    <button
                      onClick={() => { setShowAddOwner(false); setNewItemName(''); setNewOwnerLocation(''); }}
                      className="px-4 py-2 border border-dark-600 rounded-lg hover:bg-dark-700/50"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleAddOwner}
                      disabled={saving || !newItemName.trim()}
                      className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:bg-dark-600 disabled:cursor-not-allowed flex items-center space-x-2"
                    >
                      {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                      <span>Add Owner</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {/* Floors List */}
        {selectedOwner && !selectedFloor && (
          <>
            {(selectedOwner.floors || []).length === 0 ? (
              <div className="text-center py-12">
                <Building className="h-12 w-12 mx-auto text-gray-300 mb-4" />
                <p className="text-dark-400 mb-4">No floors yet. Add your first floor.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
                {(selectedOwner.floors || []).map(floor => {
                  const roomCount = (floor.rooms || []).length;
                  const occupiedCount = (floor.rooms || []).filter(r => r.tenantName).length;
                  const vacantCount = roomCount - occupiedCount;
                  
                  return (
                    <div
                      key={floor.id}
                      className="border rounded-xl p-4 hover:border-primary-300 hover:bg-primary-500/10/50 transition-all cursor-pointer group"
                      onClick={() => setSelectedFloor(floor)}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-3">
                          <div className="w-10 h-10 bg-blue-500/20 rounded-full flex items-center justify-center">
                            <span className="text-xl">🏢</span>
                          </div>
                          <div>
                            <h3 className="font-medium text-dark-100">{floor.name}</h3>
                            <div className="flex items-center space-x-2 text-xs">
                              <span className="text-dark-400">{roomCount} room{roomCount !== 1 ? 's' : ''}</span>
                              {occupiedCount > 0 && (
                                <span className="text-green-400">👤 {occupiedCount}</span>
                              )}
                              {vacantCount > 0 && (
                                <span className="text-orange-500">🚪 {vacantCount}</span>
                              )}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center space-x-2">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteFloor(floor.id);
                            }}
                            className="p-2 text-dark-500 hover:text-red-500 hover:bg-red-500/10 rounded-lg opacity-0 group-hover:opacity-100 transition-all"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                          <ChevronRight className="h-5 w-5 text-dark-500 group-hover:text-primary-600" />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Add Floor Button */}
            {!showAddFloor ? (
              <button
                onClick={() => setShowAddFloor(true)}
                className="w-full border-2 border-dashed border-dark-600 rounded-xl p-4 flex items-center justify-center space-x-2 text-dark-400 hover:border-primary-400 hover:text-primary-600 hover:bg-primary-500/10/50 transition-all"
              >
                <Plus className="h-5 w-5" />
                <span>Add New Floor</span>
              </button>
            ) : (
              <div className="border rounded-xl p-4 bg-dark-800/60">
                <div className="flex items-center space-x-3">
                  <input
                    type="text"
                    value={newItemName}
                    onChange={(e) => setNewItemName(e.target.value)}
                    placeholder="Enter floor name (e.g., Floor 1, Ground Floor)..."
                    className="flex-1 px-4 py-2 bg-dark-700 text-dark-100 placeholder-dark-400 border border-dark-600 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                    autoFocus
                    onKeyPress={(e) => e.key === 'Enter' && handleAddFloor()}
                  />
                  <button
                    onClick={handleAddFloor}
                    disabled={saving || !newItemName.trim()}
                    className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:bg-dark-600 disabled:cursor-not-allowed flex items-center space-x-2"
                  >
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                    <span>Add</span>
                  </button>
                  <button
                    onClick={() => { setShowAddFloor(false); setNewItemName(''); }}
                    className="px-4 py-2 border border-dark-600 rounded-lg hover:bg-dark-700/50"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </>
        )}

        {/* Rooms List */}
        {selectedFloor && (
          <>
            {(selectedFloor.rooms || []).length === 0 ? (
              <div className="text-center py-12">
                <Home className="h-12 w-12 mx-auto text-gray-300 mb-4" />
                <p className="text-dark-400 mb-4">No rooms yet. Add your first room.</p>
              </div>
            ) : (
              <div className="space-y-4 mb-6">
                {(selectedFloor.rooms || []).map(room => {
                  const isVacant = !room.tenantName;
                  const isEditing = editingRoom === room.id;
                  
                  return (
                    <div
                      key={room.id}
                      className={`border rounded-xl p-4 transition-all group ${
                        isVacant 
                          ? 'border-orange-200 bg-orange-50/30' 
                          : 'border-green-500/30 bg-green-500/10/30'
                      }`}
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex items-start space-x-4 flex-1">
                          {/* Room Icon */}
                          <div className={`w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0 ${
                            isVacant ? 'bg-orange-100' : 'bg-green-500/20'
                          }`}>
                            <span className="text-2xl">{isVacant ? '🚪' : '👤'}</span>
                          </div>
                          
                          {/* Room Details */}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center space-x-2 mb-2">
                              <h3 className="font-semibold text-dark-100">{room.name}</h3>
                              <span className={`text-xs px-2 py-0.5 rounded-full ${
                                isVacant 
                                  ? 'bg-orange-100 text-orange-700' 
                                  : 'bg-green-500/20 text-green-400'
                              }`}>
                                {isVacant ? '🏠 Vacant' : '✅ Occupied'}
                              </span>
                            </div>
                            
                            {isEditing ? (
                              /* Edit Mode */
                              <div className="space-y-3">
                                <div className="flex items-center space-x-2">
                                  <User className="h-4 w-4 text-dark-500" />
                                  <input
                                    type="text"
                                    value={editTenantName}
                                    onChange={(e) => setEditTenantName(e.target.value)}
                                    placeholder="Tenant name (leave empty for vacant)"
                                    className="flex-1 px-3 py-1.5 text-sm bg-dark-700 text-dark-100 placeholder-dark-400 border border-dark-600 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                                    autoFocus
                                  />
                                </div>
                                <div className="flex items-center space-x-2">
                                  <DollarSign className="h-4 w-4 text-dark-500" />
                                  <input
                                    type="number"
                                    value={editSecurityDeposit}
                                    onChange={(e) => setEditSecurityDeposit(e.target.value)}
                                    placeholder="Security deposit amount"
                                    className="flex-1 px-3 py-1.5 text-sm bg-dark-700 text-dark-100 placeholder-dark-400 border border-dark-600 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                                  />
                                </div>
                                <div className="flex items-center space-x-2">
                                  <button
                                    onClick={() => handleUpdateRoom(room.id)}
                                    disabled={saving}
                                    className="px-3 py-1.5 bg-primary-600 text-white text-sm rounded-lg hover:bg-primary-700 disabled:bg-dark-600 flex items-center space-x-1"
                                  >
                                    {saving ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />}
                                    <span>Save</span>
                                  </button>
                                  <button
                                    onClick={cancelEdit}
                                    className="px-3 py-1.5 border border-dark-600 text-sm rounded-lg hover:bg-dark-700/50"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </div>
                            ) : (
                              /* View Mode */
                              <div className="space-y-1">
                                <div className="flex items-center space-x-2 text-sm">
                                  <User className="h-4 w-4 text-dark-500" />
                                  <span className={isVacant ? 'text-orange-600 italic' : 'text-dark-300'}>
                                    {isVacant ? 'No tenant - Available for rent' : room.tenantName}
                                  </span>
                                </div>
                                <div className="flex items-center space-x-2 text-sm">
                                  <DollarSign className="h-4 w-4 text-dark-500" />
                                  <span className="text-dark-300">
                                    💰 Security Deposit: {room.securityDeposit > 0 
                                      ? `$${room.securityDeposit.toLocaleString()}` 
                                      : <span className="text-dark-500 italic">Not set</span>
                                    }
                                  </span>
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                        
                        {/* Actions */}
                        {!isEditing && (
                          <div className="flex items-center space-x-2 ml-4">
                            <button
                              onClick={() => startEditRoom(room)}
                              className="p-2 text-dark-500 hover:text-primary-600 hover:bg-primary-500/10 rounded-lg transition-all"
                              title="Edit tenant details"
                            >
                              <Edit2 className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => handleSelectRoom(room)}
                              className="px-3 py-1.5 bg-primary-600 text-white text-sm rounded-lg hover:bg-primary-700 flex items-center space-x-1"
                            >
                              <Camera className="h-4 w-4" />
                              <span>Compare</span>
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteRoom(room.id);
                              }}
                              className="p-2 text-dark-500 hover:text-red-500 hover:bg-red-500/10 rounded-lg opacity-0 group-hover:opacity-100 transition-all"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Add Room Button */}
            {!showAddRoom ? (
              <button
                onClick={() => setShowAddRoom(true)}
                className="w-full border-2 border-dashed border-dark-600 rounded-xl p-4 flex items-center justify-center space-x-2 text-dark-400 hover:border-primary-400 hover:text-primary-600 hover:bg-primary-500/10/50 transition-all"
              >
                <Plus className="h-5 w-5" />
                <span>Add New Room</span>
              </button>
            ) : (
              <div className="border rounded-xl p-4 bg-dark-800/60 space-y-4">
                <h4 className="font-medium text-dark-100 flex items-center">
                  <Home className="h-5 w-5 mr-2 text-primary-600" />
                  Add New Room
                </h4>
                
                <div className="space-y-3">
                  <div>
                    <label className="block text-sm font-medium text-dark-300 mb-1">
                      Room Name *
                    </label>
                    <input
                      type="text"
                      value={newItemName}
                      onChange={(e) => setNewItemName(e.target.value)}
                      placeholder="e.g., Living Room, Kitchen, Bedroom 1..."
                      className="w-full px-4 py-2 bg-dark-700 text-dark-100 placeholder-dark-400 border border-dark-600 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                      autoFocus
                    />
                  </div>
                  
                  <div>
                    <label className="block text-sm font-medium text-dark-300 mb-1">
                      👤 Tenant Name <span className="text-dark-500 font-normal">(optional - leave empty for vacant)</span>
                    </label>
                    <input
                      type="text"
                      value={newTenantName}
                      onChange={(e) => setNewTenantName(e.target.value)}
                      placeholder="e.g., John Doe"
                      className="w-full px-4 py-2 bg-dark-700 text-dark-100 placeholder-dark-400 border border-dark-600 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                    />
                  </div>
                  
                  <div>
                    <label className="block text-sm font-medium text-dark-300 mb-1">
                      💰 Security Deposit <span className="text-dark-500 font-normal">(optional)</span>
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-dark-400">$</span>
                      <input
                        type="number"
                        value={newSecurityDeposit}
                        onChange={(e) => setNewSecurityDeposit(e.target.value)}
                        placeholder="0.00"
                        className="w-full pl-8 pr-4 py-2 bg-dark-700 text-dark-100 placeholder-dark-400 border border-dark-600 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                      />
                    </div>
                  </div>
                </div>
                
                <div className="flex items-center justify-end space-x-3 pt-2">
                  <button
                    onClick={() => { 
                      setShowAddRoom(false); 
                      setNewItemName(''); 
                      setNewTenantName('');
                      setNewSecurityDeposit('');
                    }}
                    className="px-4 py-2 border border-dark-600 rounded-lg hover:bg-dark-700/50"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleAddRoom}
                    disabled={saving || !newItemName.trim()}
                    className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:bg-dark-600 disabled:cursor-not-allowed flex items-center space-x-2"
                  >
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                    <span>Add Room</span>
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default OwnerManagement;
