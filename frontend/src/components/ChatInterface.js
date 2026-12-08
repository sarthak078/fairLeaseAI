import React, { useState, useRef, useEffect } from 'react';
import { MessageCircle, Send, Bot, User, AlertCircle, Loader2, Lock, DollarSign, Calculator } from 'lucide-react';
import axios from 'axios';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'https://s8uuwko2md.execute-api.us-east-1.amazonaws.com/prod';

function ChatInterface({ comparisonResult, isEnabled, selectedProperty }) {
  const [messages, setMessages] = useState([]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [repairCosts, setRepairCosts] = useState(null);
  const [depositCalculation, setDepositCalculation] = useState(null);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  const comparison = comparisonResult?.comparison || {};
  const damageCount = comparison.damagesDetected || 0;
  const damages = comparison.damages || [];
  const securityDeposit = selectedProperty?.securityDeposit || 0;
  const tenantName = selectedProperty?.tenantName || '';
  const roomName = selectedProperty?.room || '';
  const propertyLocation = selectedProperty?.location || '';

  // Auto-scroll to bottom
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Calculate repair costs when comparison result changes
  useEffect(() => {
    const calculateCosts = async () => {
      if (damages.length > 0 && isEnabled) {
        try {
          const { data } = await axios.post(`${API_BASE_URL}/calculate-repairs`, {
            damages: damages,
            securityDeposit: securityDeposit,
            location: propertyLocation
          });
          setRepairCosts(data.repairCosts);
          setDepositCalculation(data.depositCalculation);
        } catch (err) {
          console.error('Error calculating repairs:', err);
        }
      }
    };
    calculateCosts();
  }, [damages.length, securityDeposit, isEnabled, propertyLocation]);

  // Build welcome message with repair costs
  const buildWelcomeMessage = () => {
    let message = `👋 Hello${tenantName ? ` ${tenantName}` : ''}! I've analyzed the property photos for ${roomName || 'this room'}.\n\n`;
    
    if (damageCount === 0) {
      message += "✅ Great news! No significant damages were detected. Your full security deposit should be refundable.";
    } else {
      message += `🔍 Analysis Complete:\n   • ${damageCount} damage${damageCount > 1 ? 's' : ''} detected\n   • Condition: ${comparison.overallCondition || 'Unknown'}\n\n`;
      
      if (repairCosts) {
        message += `💰 Repair Cost Estimates:\n`;
        const chargeableDamages = repairCosts.repairs?.filter(r => r.isNewDamage) || [];
        chargeableDamages.forEach(repair => {
          if (repair.pricing) {
            message += `   • ${repair.damage}: $${repair.pricing.totalCost.average} (includes $${repair.pricing.laborCost} labor)\n`;
          }
        });
        message += `\n📊 Total Estimated Cost: $${repairCosts.totalEstimate.min} - $${repairCosts.totalEstimate.max}\n`;
      }
      
      if (depositCalculation && securityDeposit > 0) {
        message += `\n🏦 Deposit Calculation:\n`;
        message += `   • Security Deposit: $${depositCalculation.securityDeposit.toFixed(2)}\n`;
        message += `   • Repair Deduction: $${depositCalculation.deduction.toFixed(2)}\n`;
        message += `   ✅ Your Refund: $${depositCalculation.refundAmount.toFixed(2)}\n\n`;
        message += `${depositCalculation.message}`;
      } else if (securityDeposit === 0) {
        message += `\n⚠️ No security deposit on file for this room.`;
      }
    }
    
    message += "\n\n💬 Ask me any questions about the damages, costs, or if you want to dispute any findings!";
    return message;
  };

  // Initialize chat when comparison is done and costs are calculated
  useEffect(() => {
    if (comparisonResult && isEnabled) {
      // Wait for repair costs to be calculated before showing welcome message
      if (damages.length === 0 || repairCosts) {
        const welcomeMessage = {
          id: Date.now(),
          role: 'assistant',
          content: buildWelcomeMessage(),
          timestamp: new Date().toISOString()
        };
        setMessages([welcomeMessage]);
      }
    }
  }, [comparisonResult, isEnabled, repairCosts, depositCalculation]);

  // Send message
  const sendMessage = async () => {
    if (!inputValue.trim() || isLoading || !isEnabled) return;

    const userMessage = {
      id: Date.now(),
      role: 'user',
      content: inputValue.trim(),
      timestamp: new Date().toISOString()
    };

    setMessages(prev => [...prev, userMessage]);
    setInputValue('');
    setIsLoading(true);

    try {
      const { data } = await axios.post(`${API_BASE_URL}/chat`, {
        message: userMessage.content,
        comparisonResult: comparison,
        securityDeposit: securityDeposit,
        tenantName: tenantName,
        roomName: roomName,
        propertyLocation: propertyLocation,
        conversationHistory: messages.slice(-10).map(m => ({
          role: m.role,
          content: m.content
        }))
      });

      const assistantMessage = {
        id: Date.now() + 1,
        role: 'assistant',
        content: data.response,
        timestamp: new Date().toISOString()
      };

      setMessages(prev => [...prev, assistantMessage]);
      
      // Update repair costs if returned
      if (data.repairCosts) {
        setRepairCosts(data.repairCosts);
      }
      if (data.depositRefund) {
        setDepositCalculation(data.depositRefund);
      }
    } catch (error) {
      console.error('Chat error:', error);
      const errorMessage = {
        id: Date.now() + 1,
        role: 'assistant',
        content: 'Sorry, I encountered an error processing your request. Please try again.',
        isError: true,
        timestamp: new Date().toISOString()
      };
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
      inputRef.current?.focus();
    }
  };

  // Handle key press
  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  // Quick action buttons
  const quickActions = [
    "Explain these repair costs",
    "What's considered normal wear?",
    "I disagree with this finding",
    "How is the refund calculated?"
  ];

  return (
    <div className="card h-full flex flex-col" style={{ minHeight: '500px', maxHeight: '700px' }}>
      {/* Header */}
      <div className="p-4 border-b border-dark-700/50 flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <div className="bg-primary-500/100/20 p-2 rounded-lg">
            <MessageCircle className="h-5 w-5 text-primary-600" />
          </div>
          <div>
            <h3 className="font-semibold text-dark-100">Dispute Assistant</h3>
            <p className="text-xs text-dark-400">AI-powered support</p>
          </div>
        </div>
        <div className="flex items-center space-x-2">
          {securityDeposit > 0 && (
            <span className="flex items-center text-xs text-green-400 bg-green-500/10 px-2 py-1 rounded-full">
              <DollarSign className="h-3 w-3 mr-1" />
              {securityDeposit.toFixed(2)}
            </span>
          )}
          {!isEnabled && (
            <span className="flex items-center text-xs text-dark-500">
              <Lock className="h-3 w-3 mr-1" />
              Locked
            </span>
          )}
        </div>
      </div>

      {/* Quick Stats (when enabled) */}
      {isEnabled && repairCosts && damageCount > 0 && (
        <div className="px-4 py-2 bg-gradient-to-r from-blue-50 to-green-50 border-b border-dark-700/50">
          <div className="flex items-center justify-between text-xs">
            <div className="flex items-center space-x-3">
              <span className="flex items-center text-orange-600">
                <AlertCircle className="h-3 w-3 mr-1" />
                {repairCosts.chargeableCount} repairs
              </span>
              <span className="flex items-center text-blue-400">
                <Calculator className="h-3 w-3 mr-1" />
                ${repairCosts.totalEstimate.average}
              </span>
            </div>
            {depositCalculation && (
              <span className="flex items-center text-green-400 font-medium">
                Refund: ${depositCalculation.refundAmount.toFixed(2)}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Chat Area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 scrollbar-thin bg-dark-800/60">
        {!isEnabled ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-6">
            <div className="bg-dark-700/50 p-4 rounded-full mb-4">
              <Lock className="h-8 w-8 text-dark-500" />
            </div>
            <h4 className="font-medium text-dark-300 mb-2">Chat Locked</h4>
            <p className="text-sm text-dark-400">
              Upload and compare property images to unlock the dispute assistant.
            </p>
          </div>
        ) : messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-6">
            <div className="bg-primary-500/100/20 p-4 rounded-full mb-4 animate-pulse-slow">
              <Bot className="h-8 w-8 text-primary-600" />
            </div>
            <h4 className="font-medium text-dark-300 mb-2">AI Assistant Ready</h4>
            <p className="text-sm text-dark-400">
              {damages.length > 0 ? 'Calculating repair costs and deposit refund...' : 'Ask questions about the comparison results or dispute findings.'}
            </p>
          </div>
        ) : (
          <>
            {messages.map((message) => (
              <MessageBubble key={message.id} message={message} />
            ))}
            
            {isLoading && (
              <div className="flex items-start space-x-3 animate-fadeIn">
                <div className="bg-primary-500/100/20 p-2 rounded-full">
                  <Bot className="h-4 w-4 text-primary-600" />
                </div>
                <div className="bg-dark-800/80 border border-dark-700 rounded-2xl rounded-tl-none px-4 py-3">
                  <div className="flex items-center space-x-2">
                    <Loader2 className="h-4 w-4 animate-spin text-primary-600" />
                    <span className="text-sm text-dark-400">Thinking...</span>
                  </div>
                </div>
              </div>
            )}
            
            <div ref={messagesEndRef} />
          </>
        )}
      </div>

      {/* Quick Actions */}
      {isEnabled && messages.length > 0 && !isLoading && (
        <div className="px-4 py-2 border-t border-dark-700/50 bg-dark-800/80">
          <div className="flex flex-wrap gap-2">
            {quickActions.map((action, index) => (
              <button
                key={index}
                onClick={() => setInputValue(action)}
                className="text-xs px-3 py-1.5 bg-dark-700/50 hover:bg-dark-600/50 text-dark-400 rounded-full transition-colors"
              >
                {action}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Input Area */}
      <div className="p-4 border-t border-dark-700/50 bg-dark-800/80">
        <div className="flex items-end space-x-3">
          <div className="flex-1 relative">
            <textarea
              ref={inputRef}
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyPress={handleKeyPress}
              placeholder={isEnabled ? "Type your question or dispute..." : "Complete comparison first"}
              disabled={!isEnabled || isLoading}
              rows={1}
              className="input-field resize-none pr-4 min-h-[44px] max-h-[120px] disabled:bg-dark-700/50 disabled:cursor-not-allowed"
              style={{ overflow: 'auto' }}
            />
          </div>
          <button
            onClick={sendMessage}
            disabled={!inputValue.trim() || isLoading || !isEnabled}
            className="btn-primary p-3 rounded-xl disabled:opacity-50"
          >
            <Send className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  );
}

function MessageBubble({ message }) {
  const isUser = message.role === 'user';
  const isError = message.isError;

  return (
    <div className={`flex items-start space-x-3 animate-fadeIn ${isUser ? 'flex-row-reverse space-x-reverse' : ''}`}>
      <div className={`p-2 rounded-full flex-shrink-0 ${
        isUser ? 'bg-dark-600/50' : isError ? 'bg-red-100' : 'bg-primary-500/100/20'
      }`}>
        {isUser ? (
          <User className="h-4 w-4 text-dark-400" />
        ) : isError ? (
          <AlertCircle className="h-4 w-4 text-red-400" />
        ) : (
          <Bot className="h-4 w-4 text-primary-600" />
        )}
      </div>
      
      <div className={`
        max-w-[80%] px-4 py-3 rounded-2xl
        ${isUser 
          ? 'bg-primary-600 text-white rounded-tr-none' 
          : isError 
            ? 'bg-red-500/10 border border-red-500/30 text-red-300 rounded-tl-none'
            : 'bg-dark-800/80 border border-dark-700 text-dark-200 rounded-tl-none'
        }
      `}>
        <p className="text-sm whitespace-pre-wrap">{message.content}</p>
        <p className={`text-xs mt-1 ${isUser ? 'text-primary-200' : 'text-dark-500'}`}>
          {new Date(message.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </p>
      </div>
    </div>
  );
}

export default ChatInterface;
