import React, { useState } from 'react';
import { 
  FileText, AlertTriangle, CheckCircle2, 
  ChevronDown, ChevronUp, RefreshCw, Download, 
  Clock, MapPin, TrendingUp, Eye, EyeOff
} from 'lucide-react';

function ComparisonResults({ result, onNewComparison, images }) {
  const [expandedItems, setExpandedItems] = useState({});
  const [showDetails, setShowDetails] = useState(true);

  const toggleExpand = (id) => {
    setExpandedItems(prev => ({
      ...prev,
      [id]: !prev[id]
    }));
  };

  // Extract the comparison data from API response
  const comparison = result?.comparison || {};
  
  // Map API response to display format (no prices)
  const displayResult = {
    comparisonId: `COMP-${Date.now()}`,
    analyzedAt: new Date().toISOString(),
    overallCondition: comparison.overallCondition || 'Unknown',
    summary: comparison.summary || 'Analysis complete.',
    beforeCondition: comparison.beforeCondition || 'Before image analyzed',
    afterCondition: comparison.afterCondition || 'After image analyzed',
    damageCount: comparison.damagesDetected || 0,
    damages: (comparison.damages || []).map((damage, index) => ({
      id: index + 1,
      type: damage.type || 'Unknown Damage',
      location: damage.location || 'Unknown Location',
      severity: damage.severity || 'Unknown',
      description: damage.description || '',
      isNewDamage: damage.isNewDamage
    }))
  };

  // Severity color mapping
  const getSeverityColor = (severity) => {
    switch (severity?.toLowerCase()) {
      case 'severe':
        return 'text-red-400 bg-red-500/10 border-red-500/30';
      case 'moderate':
        return 'text-yellow-400 bg-yellow-500/10 border-yellow-500/30';
      case 'minor':
        return 'text-green-400 bg-green-500/10 border-green-500/30';
      default:
        return 'text-dark-400 bg-dark-800/60 border-dark-700';
    }
  };

  const getSeverityIcon = (severity) => {
    switch (severity?.toLowerCase()) {
      case 'severe':
        return <AlertTriangle className="h-4 w-4" />;
      case 'moderate':
        return <Clock className="h-4 w-4" />;
      case 'minor':
        return <CheckCircle2 className="h-4 w-4" />;
      default:
        return <FileText className="h-4 w-4" />;
    }
  };

  // Get condition color
  const getConditionColor = (condition) => {
    switch (condition?.toLowerCase()) {
      case 'excellent': return 'text-green-400 bg-green-500/20';
      case 'good': return 'text-blue-400 bg-blue-500/20';
      case 'fair': return 'text-yellow-400 bg-yellow-500/20';
      case 'poor': return 'text-orange-600 bg-orange-100';
      case 'severe': return 'text-red-400 bg-red-100';
      default: return 'text-dark-400 bg-dark-700/50';
    }
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header Card */}
      <div className="card">
        <div className="p-6 border-b border-dark-700/50">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h3 className="text-xl font-semibold text-dark-100 flex items-center">
                <FileText className="h-5 w-5 mr-2 text-primary-600" />
                Comparison Report
              </h3>
              <p className="text-sm text-dark-400 mt-1">
                Analysis completed • {new Date(displayResult.analyzedAt).toLocaleDateString()}
              </p>
            </div>
            <div className="flex items-center space-x-3">
              <button 
                onClick={onNewComparison}
                className="btn-secondary flex items-center space-x-2"
              >
                <RefreshCw className="h-4 w-4" />
                <span>New Comparison</span>
              </button>
              <button className="btn-primary flex items-center space-x-2">
                <Download className="h-4 w-4" />
                <span>Export PDF</span>
              </button>
            </div>
          </div>
        </div>

        {/* Image Comparison Preview */}
        {images && (
          <div className="p-6 border-b border-dark-700/50 bg-dark-800/60">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-xs font-medium text-dark-400 mb-2">BEFORE (Move-in)</p>
                <img 
                  src={images.before?.preview} 
                  alt="Before" 
                  className="w-full h-40 object-cover rounded-lg border border-dark-700"
                />
                <p className="text-xs text-dark-400 mt-2 italic">{displayResult.beforeCondition}</p>
              </div>
              <div>
                <p className="text-xs font-medium text-dark-400 mb-2">AFTER (Move-out)</p>
                <img 
                  src={images.after?.preview} 
                  alt="After" 
                  className="w-full h-40 object-cover rounded-lg border border-dark-700"
                />
                <p className="text-xs text-dark-400 mt-2 italic">{displayResult.afterCondition}</p>
              </div>
            </div>
          </div>
        )}

        {/* Overall Condition Badge */}
        <div className="p-6 border-b border-dark-700/50">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-dark-400">Overall Property Condition</span>
            <span className={`px-4 py-2 rounded-full text-sm font-semibold ${getConditionColor(displayResult.overallCondition)}`}>
              {displayResult.overallCondition}
            </span>
          </div>
        </div>

        {/* Summary Stats */}
        <div className="p-6 grid grid-cols-1 md:grid-cols-3 gap-4">
          <StatCard 
            icon={<AlertTriangle className="h-5 w-5 text-orange-500" />}
            label="Total Differences Found"
            value={displayResult.damageCount}
            bgColor="bg-orange-50"
          />
          <StatCard 
            icon={<CheckCircle2 className="h-5 w-5 text-blue-500" />}
            label="Normal Wear & Tear"
            value={displayResult.damages?.filter(d => !d.isNewDamage).length || 0}
            bgColor="bg-blue-500/10"
          />
          <StatCard 
            icon={<AlertTriangle className="h-5 w-5 text-red-500" />}
            label="New Damages"
            value={displayResult.damages?.filter(d => d.isNewDamage).length || 0}
            bgColor="bg-red-500/10"
          />
        </div>
      </div>

      {/* AI Assessment Summary */}
      <div className="card p-6">
        <h4 className="font-semibold text-dark-100 mb-3 flex items-center">
          <TrendingUp className="h-5 w-5 mr-2 text-primary-600" />
          AI Assessment Summary
        </h4>
        <p className="text-dark-300 leading-relaxed">
          {displayResult.summary}
        </p>
      </div>

      {/* Differences Found - Bullet Points */}
      {displayResult.damages?.length > 0 ? (
        <div className="card">
          <div className="p-6 border-b border-dark-700/50">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="font-semibold text-dark-100">Differences Found Between Images</h4>
                <p className="text-sm text-dark-400 mt-1">List of all changes detected between before and after photos</p>
              </div>
              <button
                onClick={() => setShowDetails(!showDetails)}
                className="flex items-center space-x-2 text-sm text-dark-400 hover:text-dark-100"
              >
                {showDetails ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                <span>{showDetails ? 'Hide Details' : 'Show Details'}</span>
              </button>
            </div>
          </div>
          
          <div className="p-6">
            <ul className="space-y-4">
              {displayResult.damages.map((damage) => (
                <li key={damage.id} className="flex items-start space-x-3">
                  <span className={`mt-0.5 inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-xs font-medium border flex-shrink-0 ${getSeverityColor(damage.severity)}`}>
                    {getSeverityIcon(damage.severity)}
                    <span className="capitalize">{damage.severity}</span>
                  </span>
                  
                  <div className="flex-1">
                    <div className="flex items-center space-x-2">
                      <span className="font-medium text-dark-100">{damage.type}</span>
                      {damage.isNewDamage ? (
                        <span className="text-xs bg-red-100 text-red-700 px-2 py-0.5 rounded-full">New Damage</span>
                      ) : (
                        <span className="text-xs bg-blue-500/20 text-blue-400 px-2 py-0.5 rounded-full">Normal Wear</span>
                      )}
                    </div>
                    
                    <p className="text-sm text-dark-400 flex items-center mt-1">
                      <MapPin className="h-3 w-3 mr-1 flex-shrink-0" />
                      {damage.location}
                    </p>
                    
                    {showDetails && damage.description && (
                      <p className="text-sm text-dark-400 mt-2 pl-4 border-l-2 border-dark-700">
                        {damage.description}
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : (
        <div className="card p-8 text-center">
          <CheckCircle2 className="h-16 w-16 text-green-500 mx-auto mb-4" />
          <h4 className="text-xl font-semibold text-dark-100 mb-2">No Differences Detected</h4>
          <p className="text-dark-400">
            The AI analysis found no significant differences between the before and after images.
            The property appears to be in the same condition.
          </p>
        </div>
      )}

      {/* Quick Summary Card */}
      {displayResult.damages?.length > 0 && (
        <div className="card p-6 bg-dark-800/60">
          <h4 className="font-semibold text-dark-100 mb-4">Quick Summary</h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <p className="text-sm font-medium text-dark-400 mb-2">New Damages (Tenant Responsibility):</p>
              {displayResult.damages.filter(d => d.isNewDamage).length > 0 ? (
                <ul className="list-disc list-inside space-y-1">
                  {displayResult.damages.filter(d => d.isNewDamage).map((d, i) => (
                    <li key={i} className="text-sm text-red-700">
                      {d.type} - {d.location}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-green-400">No new damages found</p>
              )}
            </div>
            <div>
              <p className="text-sm font-medium text-dark-400 mb-2">Normal Wear & Tear:</p>
              {displayResult.damages.filter(d => !d.isNewDamage).length > 0 ? (
                <ul className="list-disc list-inside space-y-1">
                  {displayResult.damages.filter(d => !d.isNewDamage).map((d, i) => (
                    <li key={i} className="text-sm text-blue-400">
                      {d.type} - {d.location}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-dark-400">No normal wear items noted</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({ icon, label, value, bgColor }) {
  return (
    <div className={`${bgColor} rounded-xl p-4`}>
      <div className="flex items-center space-x-2 mb-2">
        {icon}
        <span className="text-xs font-medium text-dark-400">{label}</span>
      </div>
      <p className="text-2xl font-bold text-dark-100">{value}</p>
    </div>
  );
}

export default ComparisonResults;
