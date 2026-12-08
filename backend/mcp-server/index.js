import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import fetch from 'node-fetch';

// Create the MCP server
const server = new Server(
  {
    name: 'fairlease-repair-prices',
    version: '1.0.0',
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

// SerpAPI key - you'll need to set this as an environment variable
const SERPAPI_KEY = process.env.SERPAPI_KEY || '';

// Tool definitions
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: 'search_repair_price',
        description: 'Search Google for current repair prices including labor costs for property damage. Returns estimated prices for repairs based on location.',
        inputSchema: {
          type: 'object',
          properties: {
            damageType: {
              type: 'string',
              description: 'Type of damage to repair (e.g., "broken shower glass", "wall hole repair", "carpet stain removal")',
            },
            location: {
              type: 'string',
              description: 'Location/city for local pricing (e.g., "San Francisco, CA")',
            },
            severity: {
              type: 'string',
              enum: ['Minor', 'Moderate', 'Severe'],
              description: 'Severity of the damage',
            },
          },
          required: ['damageType', 'location'],
        },
      },
      {
        name: 'calculate_deposit_refund',
        description: 'Calculate the security deposit refund after deducting repair costs',
        inputSchema: {
          type: 'object',
          properties: {
            securityDeposit: {
              type: 'number',
              description: 'Original security deposit amount in dollars',
            },
            totalRepairCost: {
              type: 'number',
              description: 'Total repair cost in dollars',
            },
          },
          required: ['securityDeposit', 'totalRepairCost'],
        },
      },
      {
        name: 'get_multiple_repair_prices',
        description: 'Get repair prices for multiple damages at once',
        inputSchema: {
          type: 'object',
          properties: {
            damages: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  type: { type: 'string' },
                  location: { type: 'string' },
                  severity: { type: 'string' },
                },
              },
              description: 'Array of damages to price',
            },
            propertyLocation: {
              type: 'string',
              description: 'Property location for local pricing',
            },
          },
          required: ['damages', 'propertyLocation'],
        },
      },
    ],
  };
});

// Average repair costs database (fallback when search fails)
const AVERAGE_REPAIR_COSTS = {
  // Glass repairs
  'glass': { min: 150, max: 400, labor: 100 },
  'shower glass': { min: 200, max: 500, labor: 150 },
  'window': { min: 150, max: 350, labor: 100 },
  'mirror': { min: 100, max: 300, labor: 75 },
  
  // Wall repairs
  'wall': { min: 50, max: 200, labor: 100 },
  'drywall': { min: 75, max: 250, labor: 125 },
  'hole': { min: 50, max: 150, labor: 75 },
  'crack': { min: 50, max: 150, labor: 75 },
  
  // Floor repairs
  'carpet': { min: 100, max: 400, labor: 150 },
  'hardwood': { min: 200, max: 600, labor: 200 },
  'tile': { min: 100, max: 350, labor: 150 },
  'floor': { min: 150, max: 400, labor: 150 },
  
  // Paint
  'paint': { min: 100, max: 300, labor: 150 },
  'scuff': { min: 50, max: 150, labor: 75 },
  'stain': { min: 75, max: 200, labor: 100 },
  
  // Fixtures
  'faucet': { min: 75, max: 200, labor: 100 },
  'toilet': { min: 150, max: 400, labor: 150 },
  'sink': { min: 100, max: 300, labor: 125 },
  'cabinet': { min: 100, max: 400, labor: 150 },
  'door': { min: 100, max: 350, labor: 125 },
  
  // Default
  'default': { min: 100, max: 300, labor: 100 },
};

// Severity multipliers
const SEVERITY_MULTIPLIERS = {
  'Minor': 0.7,
  'Moderate': 1.0,
  'Severe': 1.5,
};

// Search for repair prices using SerpAPI
async function searchRepairPrice(damageType, location, severity = 'Moderate') {
  const searchQuery = `${damageType} repair cost ${location} with labor 2024`;
  
  // If we have a SerpAPI key, use it
  if (SERPAPI_KEY) {
    try {
      const url = `https://serpapi.com/search.json?q=${encodeURIComponent(searchQuery)}&api_key=${SERPAPI_KEY}&num=5`;
      const response = await fetch(url);
      const data = await response.json();
      
      // Parse search results for prices
      const priceInfo = parsePricesFromSearchResults(data);
      if (priceInfo) {
        return priceInfo;
      }
    } catch (error) {
      console.error('SerpAPI search failed:', error);
    }
  }
  
  // Fallback to average costs database
  return getAverageRepairCost(damageType, severity);
}

// Parse prices from search results
function parsePricesFromSearchResults(data) {
  const priceRegex = /\$(\d{1,3}(?:,\d{3})*(?:\.\d{2})?)/g;
  const prices = [];
  
  // Check snippets and titles
  if (data.organic_results) {
    for (const result of data.organic_results) {
      const text = `${result.title || ''} ${result.snippet || ''}`;
      let match;
      while ((match = priceRegex.exec(text)) !== null) {
        const price = parseFloat(match[1].replace(',', ''));
        if (price > 10 && price < 10000) {
          prices.push(price);
        }
      }
    }
  }
  
  if (prices.length >= 2) {
    prices.sort((a, b) => a - b);
    return {
      minPrice: prices[0],
      maxPrice: prices[prices.length - 1],
      averagePrice: Math.round(prices.reduce((a, b) => a + b, 0) / prices.length),
      source: 'Google Search',
    };
  }
  
  return null;
}

// Get average repair cost from database
function getAverageRepairCost(damageType, severity = 'Moderate') {
  const damageTypeLower = damageType.toLowerCase();
  
  // Find matching category
  let costs = AVERAGE_REPAIR_COSTS['default'];
  for (const [key, value] of Object.entries(AVERAGE_REPAIR_COSTS)) {
    if (damageTypeLower.includes(key)) {
      costs = value;
      break;
    }
  }
  
  const multiplier = SEVERITY_MULTIPLIERS[severity] || 1.0;
  const materialMin = Math.round(costs.min * multiplier);
  const materialMax = Math.round(costs.max * multiplier);
  const laborCost = Math.round(costs.labor * multiplier);
  
  return {
    materialCostMin: materialMin,
    materialCostMax: materialMax,
    laborCost: laborCost,
    totalMin: materialMin + laborCost,
    totalMax: materialMax + laborCost,
    averagePrice: Math.round((materialMin + materialMax) / 2 + laborCost),
    source: 'Industry Average Estimates',
  };
}

// Handle tool calls
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;
  
  switch (name) {
    case 'search_repair_price': {
      const { damageType, location, severity } = args;
      const priceInfo = await searchRepairPrice(damageType, location, severity);
      
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              damageType,
              location,
              severity: severity || 'Moderate',
              pricing: priceInfo,
              note: 'Prices include estimated labor costs. Actual prices may vary based on local contractors and material availability.',
            }, null, 2),
          },
        ],
      };
    }
    
    case 'calculate_deposit_refund': {
      const { securityDeposit, totalRepairCost } = args;
      const refundAmount = Math.max(0, securityDeposit - totalRepairCost);
      const deduction = Math.min(securityDeposit, totalRepairCost);
      
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              securityDeposit,
              totalRepairCost,
              deduction,
              refundAmount,
              message: refundAmount > 0 
                ? `After deducting $${deduction.toFixed(2)} for repairs, you will receive a refund of $${refundAmount.toFixed(2)}.`
                : totalRepairCost > securityDeposit
                  ? `The repair costs ($${totalRepairCost.toFixed(2)}) exceed the security deposit ($${securityDeposit.toFixed(2)}). Additional amount owed: $${(totalRepairCost - securityDeposit).toFixed(2)}.`
                  : 'The entire security deposit will be used for repairs. No refund will be issued.',
            }, null, 2),
          },
        ],
      };
    }
    
    case 'get_multiple_repair_prices': {
      const { damages, propertyLocation } = args;
      const results = [];
      let totalMin = 0;
      let totalMax = 0;
      
      for (const damage of damages) {
        const priceInfo = await searchRepairPrice(
          damage.type,
          propertyLocation,
          damage.severity
        );
        
        results.push({
          damage: damage.type,
          location: damage.location,
          severity: damage.severity,
          pricing: priceInfo,
        });
        
        totalMin += priceInfo.totalMin || priceInfo.minPrice || priceInfo.averagePrice;
        totalMax += priceInfo.totalMax || priceInfo.maxPrice || priceInfo.averagePrice;
      }
      
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              damages: results,
              totalEstimate: {
                min: totalMin,
                max: totalMax,
                average: Math.round((totalMin + totalMax) / 2),
              },
              propertyLocation,
              note: 'All prices include estimated labor costs. Getting multiple repairs done together may reduce total labor costs.',
            }, null, 2),
          },
        ],
      };
    }
    
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
});

// Start the server
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('FairLease MCP Server running on stdio');
}

main().catch(console.error);
