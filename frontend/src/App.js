import React, { useState } from 'react';
import { Home, Shield, Sparkles, Users, ArrowRight, BarChart3, Star, Zap } from 'lucide-react';
import LeaseComparison from './components/LeaseComparison';
import ChatInterface from './components/ChatInterface';
import ComparisonResults from './components/ComparisonResults';
import OwnerManagement from './components/OwnerManagement';
import ReviewsAnalytics from './components/ReviewsAnalytics';
import ResearchAnalytics from './components/ResearchAnalytics';

function App() {
  const [comparisonResult, setComparisonResult] = useState(null);
  const [isComparing, setIsComparing] = useState(false);
  const [uploadedImages, setUploadedImages] = useState({ before: null, after: null });
  const [currentPage, setCurrentPage] = useState('home'); // 'home', 'manage', 'compare', 'reviews', 'research'
  const handleResearchClick = () => {
    setCurrentPage('research');
  };
  const [selectedProperty, setSelectedProperty] = useState(null);

  const handleComparisonComplete = (result) => {
    setComparisonResult(result);
    setIsComparing(false);
  };

  const handleNewComparison = () => {
    setComparisonResult(null);
    setUploadedImages({ before: null, after: null });
    setSelectedProperty(null);
    setCurrentPage('home');
  };

  const handleSelectProperty = (property) => {
    setSelectedProperty(property);
    setCurrentPage('compare');
  };

  const handleManageClick = () => {
    setCurrentPage('manage');
  };

  const handleReviewsClick = () => {
    setCurrentPage('reviews');
  };

  const handleBackToHome = () => {
    setCurrentPage('home');
    setSelectedProperty(null);
  };

  return (
    <div className="min-h-screen bg-dark-950">
      {/* Animated background gradient */}
      <div className="fixed inset-0 bg-gradient-to-br from-dark-950 via-dark-900 to-dark-950 -z-10">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_rgba(6,182,212,0.1),_transparent_50%)]"></div>
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_bottom_left,_rgba(168,85,247,0.1),_transparent_50%)]"></div>
      </div>

      {/* Header */}
      <header className="bg-dark-900/80 backdrop-blur-xl border-b border-dark-700/50 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <button 
              onClick={handleBackToHome}
              className="flex items-center space-x-3 hover:opacity-80 transition-opacity group"
            >
              <div className="bg-gradient-to-br from-primary-500 to-primary-600 p-2 rounded-xl shadow-lg shadow-primary-500/25 group-hover:shadow-primary-500/40 transition-all">
                <Home className="h-6 w-6 text-dark-900" />
              </div>
              <div>
                <h1 className="text-xl font-bold gradient-text">Fair Lease AI</h1>
                <p className="text-xs text-dark-400 hidden sm:block">Property Condition Analysis</p>
              </div>
            </button>
            <div className="flex items-center space-x-2">
              {currentPage === 'home' && (
                <>
                  <button
                    onClick={handleManageClick}
                    className="flex items-center space-x-2 px-4 py-2 bg-gradient-to-r from-primary-500 to-primary-600 text-dark-900 font-semibold rounded-xl hover:from-primary-400 hover:to-primary-500 transition-all shadow-lg shadow-primary-500/25 hover:shadow-primary-500/40 hover:scale-[1.02]"
                  >
                    <Users className="h-4 w-4" />
                    <span className="hidden sm:inline">Manage Properties</span>
                  </button>
                  <button
                    onClick={handleReviewsClick}
                    className="flex items-center space-x-2 px-4 py-2 bg-gradient-to-r from-accent-500 to-accent-600 text-white font-semibold rounded-xl hover:from-accent-400 hover:to-accent-500 transition-all shadow-lg shadow-accent-500/25 hover:shadow-accent-500/40 hover:scale-[1.02]"
                  >
                    <Star className="h-4 w-4" />
                    <span className="hidden sm:inline">Reviews</span>
                  </button>
                  <button
                    onClick={handleResearchClick}
                    className="flex items-center space-x-2 px-4 py-2 bg-gradient-to-r from-purple-500 to-purple-600 text-white font-semibold rounded-xl hover:from-purple-400 hover:to-purple-500 transition-all shadow-lg shadow-purple-500/25 hover:shadow-purple-500/40 hover:scale-[1.02]"
                  >
                    <Sparkles className="h-4 w-4" />
                    <span className="hidden sm:inline">AI Research</span>
                  </button>
                </>
              )}
        {/* Research & AI Analytics Page */}
        {currentPage === 'research' && (
          <ResearchAnalytics />
        )}
              <span className="hidden md:flex items-center text-sm text-dark-300 bg-dark-800/80 border border-dark-700 px-3 py-1.5 rounded-full">
                <Shield className="h-4 w-4 mr-1.5 text-green-500" />
                Secure
              </span>
              <span className="flex items-center text-sm text-primary-300 bg-primary-500/10 border border-primary-500/30 px-3 py-1.5 rounded-full">
                <Sparkles className="h-4 w-4 mr-1.5" />
                AI Powered
              </span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-10">
        
        {/* Home Page */}
        {currentPage === 'home' && !comparisonResult && (
          <>
            {/* Hero Section */}
            <div className="text-center mb-8 lg:mb-12">
              <div className="inline-flex items-center px-4 py-1.5 bg-primary-500/10 border border-primary-500/30 rounded-full text-primary-400 text-sm mb-6">
                <Zap className="h-4 w-4 mr-2" />
                Powered by AWS
              </div>
              <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-dark-100 mb-4">
                Compare Property Conditions
                <span className="gradient-text block sm:inline"> Instantly</span>
              </h2>
              <p className="text-dark-400 max-w-2xl mx-auto text-base sm:text-lg">
                Upload before and after photos to get AI-powered damage assessment, 
                fair repair cost estimates, and detailed comparison reports.
              </p>
            </div>

            {/* Quick Start Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-12">
              <div 
                onClick={handleManageClick}
                className="card-hover p-6 cursor-pointer group"
              >
                <div className="flex items-start space-x-4">
                  <div className="w-14 h-14 bg-gradient-to-br from-primary-500/20 to-primary-600/20 border border-primary-500/30 rounded-xl flex items-center justify-center flex-shrink-0 group-hover:shadow-lg group-hover:shadow-primary-500/20 transition-all">
                    <Users className="h-7 w-7 text-primary-400" />
                  </div>
                  <div className="flex-1">
                    <h3 className="text-lg font-semibold text-dark-100 mb-2 flex items-center">
                      Manage Properties
                      <ArrowRight className="h-5 w-5 ml-2 text-primary-400 opacity-0 group-hover:opacity-100 group-hover:translate-x-1 transition-all" />
                    </h3>
                    <p className="text-dark-400 text-sm">
                      Add owners, floors, and rooms. Organize your properties for easy photo comparison.
                    </p>
                  </div>
                </div>
              </div>
              
              <div 
                onClick={handleReviewsClick}
                className="card-hover p-6 cursor-pointer group"
              >
                <div className="flex items-start space-x-4">
                  <div className="w-14 h-14 bg-gradient-to-br from-accent-500/20 to-accent-600/20 border border-accent-500/30 rounded-xl flex items-center justify-center flex-shrink-0 group-hover:shadow-lg group-hover:shadow-accent-500/20 transition-all">
                    <BarChart3 className="h-7 w-7 text-accent-400" />
                  </div>
                  <div className="flex-1">
                    <h3 className="text-lg font-semibold text-dark-100 mb-2 flex items-center">
                      Reviews & Analytics
                      <ArrowRight className="h-5 w-5 ml-2 text-accent-400 opacity-0 group-hover:opacity-100 group-hover:translate-x-1 transition-all" />
                    </h3>
                    <p className="text-dark-400 text-sm">
                      Track owner response times and tenant behavior. View performance analytics.
                    </p>
                  </div>
                </div>
              </div>
              
              <div className="card p-6 border-dashed border-dark-600">
                <div className="flex items-start space-x-4">
                  <div className="w-14 h-14 bg-dark-700/50 rounded-xl flex items-center justify-center flex-shrink-0">
                    <Sparkles className="h-7 w-7 text-dark-500" />
                  </div>
                  <div className="flex-1">
                    <h3 className="text-lg font-semibold text-dark-400 mb-2">Quick Compare</h3>
                    <p className="text-dark-500 text-sm">
                      First, add a property in Manage Properties, then select a room to compare photos.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Features Section */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
              <FeatureCard
                icon={<Shield className="h-6 w-6" />}
                title="Fair & Unbiased"
                description="AI-powered analysis ensures objective damage assessment without human bias."
                color="primary"
              />
              <FeatureCard
                icon={<Sparkles className="h-6 w-6" />}
                title="Instant Results"
                description="Get comprehensive comparison reports in seconds, not hours."
                color="accent"
              />
              <FeatureCard
                icon={<Home className="h-6 w-6" />}
                title="Cost Estimates"
                description="Receive fair market repair cost estimates based on identified damages."
                color="primary"
              />
            </div>
          </>
        )}

        {/* Owner Management Page */}
        {currentPage === 'manage' && (
          <OwnerManagement 
            onBack={handleBackToHome}
            onSelectProperty={handleSelectProperty}
          />
        )}

        {/* Reviews & Analytics Page */}
        {currentPage === 'reviews' && (
          <ReviewsAnalytics onBack={handleBackToHome} />
        )}

        {/* Comparison Page */}
        {currentPage === 'compare' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-8">
            {/* Left Column - Image Upload or Results */}
            <div className="lg:col-span-2 space-y-6">
              {!comparisonResult ? (
                <LeaseComparison
                  onComparisonComplete={handleComparisonComplete}
                  isComparing={isComparing}
                  setIsComparing={setIsComparing}
                  uploadedImages={uploadedImages}
                  setUploadedImages={setUploadedImages}
                  selectedProperty={selectedProperty}
                  onBack={handleBackToHome}
                />
              ) : (
                <ComparisonResults 
                  result={comparisonResult} 
                  onNewComparison={handleNewComparison}
                  images={uploadedImages}
                />
              )}
            </div>

            {/* Right Column - Chat Interface */}
            <div className="lg:col-span-1">
              <ChatInterface 
                comparisonResult={comparisonResult}
                isEnabled={!!comparisonResult}
                selectedProperty={selectedProperty}
              />
            </div>
          </div>
        )}

        {/* Results Page (when comparison is done) */}
        {comparisonResult && currentPage !== 'compare' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-8">
            <div className="lg:col-span-2 space-y-6">
              <ComparisonResults 
                result={comparisonResult} 
                onNewComparison={handleNewComparison}
                images={uploadedImages}
              />
            </div>
            <div className="lg:col-span-1">
              <ChatInterface 
                comparisonResult={comparisonResult}
                isEnabled={!!comparisonResult}
                selectedProperty={selectedProperty}
              />
            </div>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="bg-dark-900/50 border-t border-dark-800 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <p className="text-center text-sm text-dark-500">
            © 2025 Fair Lease AI. Built by <span className="text-primary-400">Sarthak Pokhrel</span>.
          </p>
        </div>
      </footer>
    </div>
  );
}

function FeatureCard({ icon, title, description, color = 'primary' }) {
  const colorClasses = {
    primary: {
      bg: 'from-primary-500/20 to-primary-600/10',
      border: 'border-primary-500/30',
      icon: 'text-primary-400',
      shadow: 'hover:shadow-primary-500/10'
    },
    accent: {
      bg: 'from-accent-500/20 to-accent-600/10',
      border: 'border-accent-500/30',
      icon: 'text-accent-400',
      shadow: 'hover:shadow-accent-500/10'
    }
  };
  
  const c = colorClasses[color];
  
  return (
    <div className={`card p-6 text-center hover:shadow-xl ${c.shadow} transition-all group`}>
      <div className={`inline-flex items-center justify-center w-14 h-14 bg-gradient-to-br ${c.bg} ${c.border} border rounded-xl mb-4 group-hover:scale-110 transition-transform`}>
        <span className={c.icon}>{icon}</span>
      </div>
      <h3 className="font-semibold text-dark-100 mb-2">{title}</h3>
      <p className="text-sm text-dark-400">{description}</p>
    </div>
  );
}

export default App;
