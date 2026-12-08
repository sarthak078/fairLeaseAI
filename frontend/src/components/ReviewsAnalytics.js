import React, { useState, useEffect, useCallback } from 'react';
import { 
  Star, Clock, TrendingUp, Users, ArrowLeft, Plus, X, AlertCircle,
  ThumbsUp, ThumbsDown, MessageSquare, Home, User, BarChart3,
  CheckCircle, XCircle, Timer, Award, Loader2, ChevronDown, ChevronUp
} from 'lucide-react';
import { getAllOwners, getReviews, createReview, getAnalytics } from '../utils/api';

// Star Rating Component
const StarRating = ({ rating, onRatingChange, readonly = false, size = 'md' }) => {
  const [hover, setHover] = useState(0);
  const sizeClasses = {
    sm: 'h-4 w-4',
    md: 'h-5 w-5',
    lg: 'h-6 w-6'
  };

  return (
    <div className="flex items-center space-x-1">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          disabled={readonly}
          onClick={() => !readonly && onRatingChange?.(star)}
          onMouseEnter={() => !readonly && setHover(star)}
          onMouseLeave={() => !readonly && setHover(0)}
          className={`transition-colors ${readonly ? 'cursor-default' : 'cursor-pointer'}`}
        >
          <Star
            className={`${sizeClasses[size]} ${
              (hover || rating) >= star
                ? 'text-yellow-400 fill-yellow-400'
                : 'text-gray-300'
            }`}
          />
        </button>
      ))}
    </div>
  );
};

// Progress Bar Component
const ProgressBar = ({ value, max, color = 'primary', label, showValue = true }) => {
  const percentage = max > 0 ? (value / max) * 100 : 0;
  const colorClasses = {
    primary: 'bg-primary-500/100',
    green: 'bg-green-500/100',
    yellow: 'bg-yellow-500/100',
    red: 'bg-red-500/100',
    blue: 'bg-blue-500/100'
  };

  return (
    <div className="w-full">
      {label && (
        <div className="flex justify-between text-xs text-dark-400 mb-1">
          <span>{label}</span>
          {showValue && <span>{value}/{max}</span>}
        </div>
      )}
      <div className="h-2 bg-dark-600/50 rounded-full overflow-hidden">
        <div
          className={`h-full ${colorClasses[color]} transition-all duration-500 rounded-full`}
          style={{ width: `${Math.min(percentage, 100)}%` }}
        />
      </div>
    </div>
  );
};

// Analytics Card Component
const AnalyticsCard = ({ title, value, subtitle, icon: Icon, color, trend }) => {
  const colorClasses = {
    blue: 'bg-blue-500/20 text-blue-400',
    green: 'bg-green-500/20 text-green-400',
    yellow: 'bg-yellow-500/20 text-yellow-400',
    purple: 'bg-purple-100 text-purple-600',
    red: 'bg-red-100 text-red-400',
    primary: 'bg-primary-500/100/20 text-primary-600'
  };

  return (
    <div className="bg-dark-800/80 rounded-xl border border-dark-700 p-4 hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between">
        <div className={`p-2 rounded-lg ${colorClasses[color]}`}>
          <Icon className="h-5 w-5" />
        </div>
        {trend && (
          <span className={`text-xs px-2 py-1 rounded-full ${
            trend > 0 ? 'bg-green-500/20 text-green-400' : 'bg-red-100 text-red-700'
          }`}>
            {trend > 0 ? '+' : ''}{trend}%
          </span>
        )}
      </div>
      <div className="mt-3">
        <p className="text-2xl font-bold text-dark-100">{value}</p>
        <p className="text-sm text-dark-400">{title}</p>
        {subtitle && <p className="text-xs text-dark-500 mt-1">{subtitle}</p>}
      </div>
    </div>
  );
};

// Review Card Component
const ReviewCard = ({ review }) => {
  const [expanded, setExpanded] = useState(false);
  
  const getResponseTimeColor = (hours) => {
    if (hours <= 24) return 'text-green-400 bg-green-500/20';
    if (hours <= 72) return 'text-yellow-400 bg-yellow-500/20';
    return 'text-red-400 bg-red-100';
  };

  const getResponseTimeLabel = (hours) => {
    if (hours < 1) return 'Under 1 hour';
    if (hours < 24) return `${hours} hours`;
    const days = Math.round(hours / 24);
    return `${days} day${days > 1 ? 's' : ''}`;
  };

  return (
    <div className="bg-dark-800/80 rounded-xl border border-dark-700 p-4 hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between">
        <div className="flex items-center space-x-3">
          <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
            review.reviewType === 'owner' ? 'bg-blue-500/20' : 'bg-green-500/20'
          }`}>
            {review.reviewType === 'owner' ? (
              <Home className="h-5 w-5 text-blue-400" />
            ) : (
              <User className="h-5 w-5 text-green-400" />
            )}
          </div>
          <div>
            <h4 className="font-semibold text-dark-100">{review.name}</h4>
            <p className="text-xs text-dark-400">
              {review.reviewType === 'owner' ? 'Property Owner' : 'Tenant'} • {review.propertyName}
            </p>
            {review.propertyLocation && (
              <p className="text-xs text-dark-500 flex items-center mt-0.5">
                <svg className="h-3 w-3 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
                {review.propertyLocation}
              </p>
            )}
          </div>
        </div>
        <div className="text-right">
          <StarRating rating={review.overallRating} readonly size="sm" />
          <p className="text-xs text-dark-500 mt-1">
            {new Date(review.createdAt).toLocaleDateString()}
          </p>
        </div>
      </div>

      {/* Metrics */}
      <div className="mt-4 grid grid-cols-2 gap-3">
        {review.reviewType === 'owner' && review.responseTimeHours !== undefined && (
          <div className={`px-3 py-2 rounded-lg ${getResponseTimeColor(review.responseTimeHours)}`}>
            <div className="flex items-center space-x-1">
              <Timer className="h-4 w-4" />
              <span className="text-xs font-medium">Response Time</span>
            </div>
            <p className="text-sm font-bold mt-1">{getResponseTimeLabel(review.responseTimeHours)}</p>
          </div>
        )}
        
        {review.communicationRating && (
          <div className="px-3 py-2 rounded-lg bg-purple-100 text-purple-600">
            <div className="flex items-center space-x-1">
              <MessageSquare className="h-4 w-4" />
              <span className="text-xs font-medium">Communication</span>
            </div>
            <p className="text-sm font-bold mt-1">{review.communicationRating}/5</p>
          </div>
        )}

        {review.reviewType === 'tenant' && review.behaviorRating && (
          <div className="px-3 py-2 rounded-lg bg-green-500/20 text-green-400">
            <div className="flex items-center space-x-1">
              <ThumbsUp className="h-4 w-4" />
              <span className="text-xs font-medium">Behavior</span>
            </div>
            <p className="text-sm font-bold mt-1">{review.behaviorRating}/5</p>
          </div>
        )}

        {review.reviewType === 'tenant' && review.cleanlinessRating && (
          <div className="px-3 py-2 rounded-lg bg-blue-500/20 text-blue-400">
            <div className="flex items-center space-x-1">
              <CheckCircle className="h-4 w-4" />
              <span className="text-xs font-medium">Cleanliness</span>
            </div>
            <p className="text-sm font-bold mt-1">{review.cleanlinessRating}/5</p>
          </div>
        )}
      </div>

      {/* Comment */}
      {review.comment && (
        <div className="mt-3">
          <p className={`text-sm text-dark-400 ${!expanded && 'line-clamp-2'}`}>
            "{review.comment}"
          </p>
          {review.comment.length > 100 && (
            <button
              onClick={() => setExpanded(!expanded)}
              className="text-xs text-primary-600 hover:text-primary-700 mt-1 flex items-center"
            >
              {expanded ? (
                <>Show less <ChevronUp className="h-3 w-3 ml-1" /></>
              ) : (
                <>Read more <ChevronDown className="h-3 w-3 ml-1" /></>
              )}
            </button>
          )}
        </div>
      )}

      {/* Issues resolved */}
      {review.issuesReported > 0 && (
        <div className="mt-3 pt-3 border-t border-dark-700/50">
          <div className="flex items-center justify-between text-xs">
            <span className="text-dark-400">Issues Resolved</span>
            <span className="font-medium text-dark-300">
              {review.issuesResolved || 0}/{review.issuesReported}
            </span>
          </div>
          <ProgressBar 
            value={review.issuesResolved || 0} 
            max={review.issuesReported}
            color={review.issuesResolved === review.issuesReported ? 'green' : 'yellow'}
            showValue={false}
          />
        </div>
      )}
    </div>
  );
};

// Add Review Modal
const AddReviewModal = ({ isOpen, onClose, owners, onSubmit }) => {
  const [reviewType, setReviewType] = useState('owner');
  const [formData, setFormData] = useState({
    ownerId: '',
    name: '',
    propertyName: '',
    propertyLocation: '',
    overallRating: 0,
    communicationRating: 0,
    responseTimeHours: '',
    behaviorRating: 0,
    cleanlinessRating: 0,
    paymentRating: 0,
    issuesReported: '',
    issuesResolved: '',
    comment: ''
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    
    if (!formData.name || formData.overallRating === 0) {
      setError('Please fill in the name and overall rating');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        ...formData,
        reviewType,
        responseTimeHours: formData.responseTimeHours ? parseInt(formData.responseTimeHours) : null,
        issuesReported: formData.issuesReported ? parseInt(formData.issuesReported) : 0,
        issuesResolved: formData.issuesResolved ? parseInt(formData.issuesResolved) : 0
      });
      onClose();
      setFormData({
        ownerId: '',
        name: '',
        propertyName: '',
        propertyLocation: '',
        overallRating: 0,
        communicationRating: 0,
        responseTimeHours: '',
        behaviorRating: 0,
        cleanlinessRating: 0,
        paymentRating: 0,
        issuesReported: '',
        issuesResolved: '',
        comment: ''
      });
    } catch (err) {
      setError(err.message || 'Failed to submit review');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-dark-800/80 rounded-xl shadow-xl max-w-lg w-full max-h-[90vh] overflow-y-auto">
        <div className="p-4 border-b border-dark-700 flex items-center justify-between sticky top-0 bg-dark-800/80">
          <h3 className="font-semibold text-dark-100 flex items-center">
            <Star className="h-5 w-5 mr-2 text-yellow-500" />
            Add New Review
          </h3>
          <button onClick={onClose} className="p-2 hover:bg-dark-700/50 rounded-full">
            <X className="h-5 w-5 text-dark-400" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-4">
          {error && (
            <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-lg flex items-center space-x-2">
              <AlertCircle className="h-4 w-4 text-red-500" />
              <span className="text-sm text-red-700">{error}</span>
            </div>
          )}

          {/* Review Type Toggle */}
          <div>
            <label className="block text-sm font-medium text-dark-300 mb-2">Review Type</label>
            <div className="flex space-x-2">
              <button
                type="button"
                onClick={() => setReviewType('owner')}
                className={`flex-1 py-2 px-4 rounded-lg border-2 transition-colors flex items-center justify-center space-x-2 ${
                  reviewType === 'owner'
                    ? 'border-blue-500 bg-blue-500/10 text-blue-400'
                    : 'border-dark-700 hover:border-dark-600'
                }`}
              >
                <Home className="h-4 w-4" />
                <span>Owner Review</span>
              </button>
              <button
                type="button"
                onClick={() => setReviewType('tenant')}
                className={`flex-1 py-2 px-4 rounded-lg border-2 transition-colors flex items-center justify-center space-x-2 ${
                  reviewType === 'tenant'
                    ? 'border-green-500 bg-green-500/10 text-green-400'
                    : 'border-dark-700 hover:border-dark-600'
                }`}
              >
                <User className="h-4 w-4" />
                <span>Tenant Review</span>
              </button>
            </div>
          </div>

          {/* Select Owner */}
          <div>
            <label className="block text-sm font-medium text-dark-300 mb-1">
              Select Property Owner
            </label>
            <select
              value={formData.ownerId}
              onChange={(e) => {
                const owner = owners.find(o => o.id === e.target.value);
                setFormData({
                  ...formData,
                  ownerId: e.target.value,
                  propertyName: owner ? owner.name : '',
                  propertyLocation: owner ? (owner.location || '') : ''
                });
              }}
              className="w-full px-3 py-2 border border-dark-600 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
            >
              <option value="">Select an owner...</option>
              {owners.map(owner => (
                <option key={owner.id} value={owner.id}>
                  {owner.name} {owner.location ? `(${owner.location})` : ''}
                </option>
              ))}
            </select>
          </div>

          {/* Property Location */}
          <div>
            <label className="block text-sm font-medium text-dark-300 mb-1">
              Property Location
            </label>
            <input
              type="text"
              value={formData.propertyLocation}
              onChange={(e) => setFormData({ ...formData, propertyLocation: e.target.value })}
              className="w-full px-3 py-2 border border-dark-600 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
              placeholder="e.g., New York, NY or 123 Main St, Seattle"
            />
          </div>

          {/* Name */}
          <div>
            <label className="block text-sm font-medium text-dark-300 mb-1">
              {reviewType === 'owner' ? 'Owner Name' : 'Tenant Name'}
            </label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="w-full px-3 py-2 border border-dark-600 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
              placeholder={reviewType === 'owner' ? 'John Smith (Owner)' : 'Jane Doe (Tenant)'}
            />
          </div>

          {/* Overall Rating */}
          <div>
            <label className="block text-sm font-medium text-dark-300 mb-2">Overall Rating</label>
            <StarRating
              rating={formData.overallRating}
              onRatingChange={(rating) => setFormData({ ...formData, overallRating: rating })}
              size="lg"
            />
          </div>

          {/* Owner-specific fields */}
          {reviewType === 'owner' && (
            <>
              <div>
                <label className="block text-sm font-medium text-dark-300 mb-2">
                  Response Time (to reported issues)
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {[
                    { label: '< 1hr', value: '1' },
                    { label: '1-24hr', value: '12' },
                    { label: '1-3 days', value: '48' },
                    { label: '3+ days', value: '96' }
                  ].map(option => (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setFormData({ ...formData, responseTimeHours: option.value })}
                      className={`py-2 px-3 rounded-lg border text-sm transition-colors ${
                        formData.responseTimeHours === option.value
                          ? 'border-primary-500 bg-primary-500/10 text-primary-700'
                          : 'border-dark-700 hover:border-dark-600'
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-dark-300 mb-1">Issues Reported</label>
                  <input
                    type="number"
                    min="0"
                    value={formData.issuesReported}
                    onChange={(e) => setFormData({ ...formData, issuesReported: e.target.value })}
                    className="w-full px-3 py-2 border border-dark-600 rounded-lg focus:ring-2 focus:ring-primary-500"
                    placeholder="0"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-dark-300 mb-1">Issues Resolved</label>
                  <input
                    type="number"
                    min="0"
                    value={formData.issuesResolved}
                    onChange={(e) => setFormData({ ...formData, issuesResolved: e.target.value })}
                    className="w-full px-3 py-2 border border-dark-600 rounded-lg focus:ring-2 focus:ring-primary-500"
                    placeholder="0"
                  />
                </div>
              </div>
            </>
          )}

          {/* Tenant-specific fields */}
          {reviewType === 'tenant' && (
            <>
              <div>
                <label className="block text-sm font-medium text-dark-300 mb-2">Behavior Rating</label>
                <StarRating
                  rating={formData.behaviorRating}
                  onRatingChange={(rating) => setFormData({ ...formData, behaviorRating: rating })}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-dark-300 mb-2">Cleanliness Rating</label>
                <StarRating
                  rating={formData.cleanlinessRating}
                  onRatingChange={(rating) => setFormData({ ...formData, cleanlinessRating: rating })}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-dark-300 mb-2">Payment Timeliness</label>
                <StarRating
                  rating={formData.paymentRating}
                  onRatingChange={(rating) => setFormData({ ...formData, paymentRating: rating })}
                />
              </div>
            </>
          )}

          {/* Communication Rating (both) */}
          <div>
            <label className="block text-sm font-medium text-dark-300 mb-2">Communication</label>
            <StarRating
              rating={formData.communicationRating}
              onRatingChange={(rating) => setFormData({ ...formData, communicationRating: rating })}
            />
          </div>

          {/* Comment */}
          <div>
            <label className="block text-sm font-medium text-dark-300 mb-1">Comments (Optional)</label>
            <textarea
              value={formData.comment}
              onChange={(e) => setFormData({ ...formData, comment: e.target.value })}
              rows={3}
              className="w-full px-3 py-2 border border-dark-600 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
              placeholder="Share your experience..."
            />
          </div>

          {/* Submit */}
          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 px-4 bg-primary-600 text-white rounded-lg font-semibold hover:bg-primary-700 transition-colors disabled:bg-dark-600 disabled:cursor-not-allowed flex items-center justify-center space-x-2"
          >
            {submitting ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                <span>Submitting...</span>
              </>
            ) : (
              <>
                <CheckCircle className="h-5 w-5" />
                <span>Submit Review</span>
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
};

// Main ReviewsAnalytics Component
function ReviewsAnalytics({ onBack }) {
  const [reviews, setReviews] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [owners, setOwners] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [activeTab, setActiveTab] = useState('all'); // 'all', 'owners', 'tenants'

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [reviewsData, analyticsData, ownersData] = await Promise.all([
        getReviews(),
        getAnalytics(),
        getAllOwners()
      ]);
      setReviews(reviewsData.reviews || []);
      setAnalytics(analyticsData);
      setOwners(ownersData.owners || []);
    } catch (err) {
      console.error('Error fetching data:', err);
      setError('Failed to load reviews data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleSubmitReview = async (reviewData) => {
    await createReview(reviewData);
    fetchData();
  };

  const filteredReviews = reviews.filter(review => {
    if (activeTab === 'all') return true;
    if (activeTab === 'owners') return review.reviewType === 'owner';
    if (activeTab === 'tenants') return review.reviewType === 'tenant';
    return true;
  });

  const ownerReviews = reviews.filter(r => r.reviewType === 'owner');
  const tenantReviews = reviews.filter(r => r.reviewType === 'tenant');

  const avgOwnerRating = ownerReviews.length > 0
    ? (ownerReviews.reduce((sum, r) => sum + r.overallRating, 0) / ownerReviews.length).toFixed(1)
    : '0.0';
  
  const avgTenantRating = tenantReviews.length > 0
    ? (tenantReviews.reduce((sum, r) => sum + r.overallRating, 0) / tenantReviews.length).toFixed(1)
    : '0.0';

  const avgResponseTime = ownerReviews.filter(r => r.responseTimeHours).length > 0
    ? Math.round(ownerReviews.filter(r => r.responseTimeHours).reduce((sum, r) => sum + r.responseTimeHours, 0) / ownerReviews.filter(r => r.responseTimeHours).length)
    : 0;

  const totalIssuesResolved = ownerReviews.reduce((sum, r) => sum + (r.issuesResolved || 0), 0);
  const totalIssuesReported = ownerReviews.reduce((sum, r) => sum + (r.issuesReported || 0), 0);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary-600 mx-auto mb-4" />
          <p className="text-dark-400">Loading reviews...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-4">
          <button
            onClick={onBack}
            className="flex items-center space-x-2 text-dark-400 hover:text-dark-100 transition-colors"
          >
            <ArrowLeft className="h-5 w-5" />
            <span>Back</span>
          </button>
          <div>
            <h2 className="text-2xl font-bold text-dark-100 flex items-center">
              <BarChart3 className="h-7 w-7 mr-2 text-primary-600" />
              Reviews & Analytics
            </h2>
            <p className="text-dark-400 text-sm">Track owner responsiveness and tenant behavior</p>
          </div>
        </div>
        <button
          onClick={() => setShowAddModal(true)}
          className="flex items-center space-x-2 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors"
        >
          <Plus className="h-5 w-5" />
          <span>Add Review</span>
        </button>
      </div>

      {error && (
        <div className="p-4 bg-red-500/10 border border-red-500/30 rounded-lg flex items-center space-x-3">
          <AlertCircle className="h-5 w-5 text-red-500" />
          <span className="text-red-700">{error}</span>
        </div>
      )}

      {/* Analytics Overview */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <AnalyticsCard
          icon={Home}
          title="Avg Owner Rating"
          value={avgOwnerRating}
          subtitle={`${ownerReviews.length} reviews`}
          color="blue"
        />
        <AnalyticsCard
          icon={User}
          title="Avg Tenant Rating"
          value={avgTenantRating}
          subtitle={`${tenantReviews.length} reviews`}
          color="green"
        />
        <AnalyticsCard
          icon={Timer}
          title="Avg Response Time"
          value={avgResponseTime < 24 ? `${avgResponseTime}h` : `${Math.round(avgResponseTime/24)}d`}
          subtitle="To reported issues"
          color="yellow"
        />
        <AnalyticsCard
          icon={CheckCircle}
          title="Issues Resolved"
          value={totalIssuesReported > 0 ? `${Math.round((totalIssuesResolved/totalIssuesReported)*100)}%` : '0%'}
          subtitle={`${totalIssuesResolved}/${totalIssuesReported} total`}
          color="purple"
        />
      </div>

      {/* Rating Distribution */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Owner Performance */}
        <div className="card p-6">
          <h3 className="font-semibold text-dark-100 mb-4 flex items-center">
            <Home className="h-5 w-5 mr-2 text-blue-400" />
            Owner Performance
          </h3>
          <div className="space-y-4">
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-sm text-dark-400">Overall Rating</span>
                <span className="text-sm font-medium">{avgOwnerRating}/5</span>
              </div>
              <div className="flex items-center space-x-2">
                <ProgressBar value={parseFloat(avgOwnerRating)} max={5} color="blue" showValue={false} />
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-sm text-dark-400">Response Rate</span>
                <span className="text-sm font-medium">
                  {totalIssuesReported > 0 ? `${Math.round((totalIssuesResolved/totalIssuesReported)*100)}%` : 'N/A'}
                </span>
              </div>
              <ProgressBar 
                value={totalIssuesResolved} 
                max={totalIssuesReported || 1} 
                color="green" 
                showValue={false}
              />
            </div>
            <div className="pt-3 border-t border-dark-700/50">
              <p className="text-xs text-dark-400">
                Based on {ownerReviews.length} owner review{ownerReviews.length !== 1 ? 's' : ''}
              </p>
            </div>
          </div>
        </div>

        {/* Tenant Behavior */}
        <div className="card p-6">
          <h3 className="font-semibold text-dark-100 mb-4 flex items-center">
            <User className="h-5 w-5 mr-2 text-green-400" />
            Tenant Behavior Summary
          </h3>
          <div className="space-y-4">
            {tenantReviews.length > 0 ? (
              <>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-sm text-dark-400">Behavior</span>
                    <span className="text-sm font-medium">
                      {(tenantReviews.reduce((sum, r) => sum + (r.behaviorRating || 0), 0) / tenantReviews.filter(r => r.behaviorRating).length || 0).toFixed(1)}/5
                    </span>
                  </div>
                  <ProgressBar 
                    value={tenantReviews.reduce((sum, r) => sum + (r.behaviorRating || 0), 0) / tenantReviews.filter(r => r.behaviorRating).length || 0} 
                    max={5} 
                    color="green" 
                    showValue={false}
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-sm text-dark-400">Cleanliness</span>
                    <span className="text-sm font-medium">
                      {(tenantReviews.reduce((sum, r) => sum + (r.cleanlinessRating || 0), 0) / tenantReviews.filter(r => r.cleanlinessRating).length || 0).toFixed(1)}/5
                    </span>
                  </div>
                  <ProgressBar 
                    value={tenantReviews.reduce((sum, r) => sum + (r.cleanlinessRating || 0), 0) / tenantReviews.filter(r => r.cleanlinessRating).length || 0} 
                    max={5} 
                    color="blue" 
                    showValue={false}
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-sm text-dark-400">Payment</span>
                    <span className="text-sm font-medium">
                      {(tenantReviews.reduce((sum, r) => sum + (r.paymentRating || 0), 0) / tenantReviews.filter(r => r.paymentRating).length || 0).toFixed(1)}/5
                    </span>
                  </div>
                  <ProgressBar 
                    value={tenantReviews.reduce((sum, r) => sum + (r.paymentRating || 0), 0) / tenantReviews.filter(r => r.paymentRating).length || 0} 
                    max={5} 
                    color="purple" 
                    showValue={false}
                  />
                </div>
              </>
            ) : (
              <p className="text-dark-400 text-sm text-center py-4">No tenant reviews yet</p>
            )}
            <div className="pt-3 border-t border-dark-700/50">
              <p className="text-xs text-dark-400">
                Based on {tenantReviews.length} tenant review{tenantReviews.length !== 1 ? 's' : ''}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Reviews List */}
      <div className="card">
        <div className="p-4 border-b border-dark-700/50">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-dark-100">Recent Reviews</h3>
            <div className="flex space-x-1 bg-dark-700/50 p-1 rounded-lg">
              {[
                { key: 'all', label: 'All' },
                { key: 'owners', label: 'Owners' },
                { key: 'tenants', label: 'Tenants' }
              ].map(tab => (
                <button
                  key={tab.key}
                  onClick={() => setActiveTab(tab.key)}
                  className={`px-3 py-1.5 text-sm rounded-md transition-colors ${
                    activeTab === tab.key
                      ? 'bg-dark-800/80 text-dark-100 shadow-sm'
                      : 'text-dark-400 hover:text-dark-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>
        
        <div className="p-4">
          {filteredReviews.length === 0 ? (
            <div className="text-center py-12">
              <Star className="h-12 w-12 text-gray-300 mx-auto mb-4" />
              <h4 className="text-dark-400 font-medium mb-2">No reviews yet</h4>
              <p className="text-dark-500 text-sm mb-4">
                Start by adding your first review to track performance
              </p>
              <button
                onClick={() => setShowAddModal(true)}
                className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors text-sm"
              >
                Add First Review
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredReviews.map(review => (
                <ReviewCard key={review.reviewId} review={review} />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Add Review Modal */}
      <AddReviewModal
        isOpen={showAddModal}
        onClose={() => setShowAddModal(false)}
        owners={owners}
        onSubmit={handleSubmitReview}
      />
    </div>
  );
}

export default ReviewsAnalytics;
