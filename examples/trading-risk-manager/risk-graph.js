// ========================================
// MCG Risk Management Graph
// ========================================
// NOTE: This is a simplified inline MCG implementation for demo purposes.
// For production use, import the full ManagedCyclicGraph class:
//   import { ManagedCyclicGraph } from '../dist/managed-cyclic-graph-v2.js';
// 
// This simplified version demonstrates core MCG concepts:
// - Nodes: Discrete execution steps (monitor, alert, reduce, escalate)
// - Guards: Conditional edge traversal (risk thresholds)
// - Edges: Directed connections between nodes
// - Context: Shared state (position, P&L, risk metrics)
// - Bounded loops: Max 3 auto-adjustments before escalation
// ========================================

class RiskGraph {
    constructor() {
        this.nodes = new Map();
        this.edges = [];
        this.guards = new Map();
        this.current = null;
        this.ctx = {
            data: {
                position: 0,
                entryPrice: 150,
                currentPrice: 150,
                cash: 100000,
                adjustmentCount: 0,
                maxAdjustments: 3,
                riskLevel: 'safe'
            },
            history: []
        };
    }
    
    guard(id, fn) {
        this.guards.set(id, fn);
        return this;
    }
    
    node(id, fn) {
        this.nodes.set(id, fn);
        return this;
    }
    
    edge(from, to, guardId = 'any') {
        this.edges.push({ from, to, guard: guardId });
        return this;
    }
    
    async run(start) {
        this.current = start;
        while (this.current) {
            this.ctx.history.push(this.current);
            await this.nodes.get(this.current)?.(this.ctx);
            updateUI();
            updateMermaid();
            await sleep(500);
            
            const nextEdges = this.edges.filter(e => e.from === this.current);
            let next = null;
            for (const edge of nextEdges) {
                if (edge.guard === 'any' || this.guards.get(edge.guard)?.(this.ctx)) {
                    next = edge.to;
                    break;
                }
            }
            this.current = next;
        }
    }
}

// ========================================
// Build the Risk Management Graph
// ========================================

const graph = new RiskGraph()
    // Guards
    .guard('any', () => true)
    .guard('isSafe', ctx => ctx.data.riskLevel === 'safe')
    .guard('isWarning', ctx => ctx.data.riskLevel === 'warning')
    .guard('isDanger', ctx => ctx.data.riskLevel === 'danger')
    .guard('isCritical', ctx => ctx.data.riskLevel === 'critical')
    .guard('canAutoAdjust', ctx => ctx.data.adjustmentCount < ctx.data.maxAdjustments)
    .guard('mustEscalate', ctx => ctx.data.adjustmentCount >= ctx.data.maxAdjustments)
    
    // Nodes
    .node('monitor', async (ctx) => {
        const pnl = (ctx.data.currentPrice - ctx.data.entryPrice) * ctx.data.position;
        const exposure = Math.abs(ctx.data.position * ctx.data.currentPrice);
        const maxDrawdown = ctx.data.position !== 0 ? (pnl / (Math.abs(ctx.data.position) * ctx.data.entryPrice)) * 100 : 0;
        
        // Calculate risk level based on multiple factors
        if (maxDrawdown < -20 || exposure > ctx.data.cash * 2) {
            ctx.data.riskLevel = 'critical';
        } else if (maxDrawdown < -10 || exposure > ctx.data.cash * 1.5) {
            ctx.data.riskLevel = 'danger';
        } else if (maxDrawdown < -5 || exposure > ctx.data.cash) {
            ctx.data.riskLevel = 'warning';
        } else {
            ctx.data.riskLevel = 'safe';
        }
        
        addAlert('safe', 'Monitoring', `Risk Level: ${ctx.data.riskLevel.toUpperCase()} | P&L: $${pnl.toFixed(0)}`);
    })
    
    .node('alertTrader', async (ctx) => {
        addAlert('warning', '⚠️ Warning Alert', 'Risk threshold breached - monitoring closely');
        addAction('Alert Sent', 'Trader notified of elevated risk level');
    })
    
    .node('reduceExposure', async (ctx) => {
        ctx.data.adjustmentCount++;
        const reduction = Math.floor(Math.abs(ctx.data.position) * 0.3);
        
        if (ctx.data.position > 0) {
            ctx.data.position -= reduction;
        } else {
            ctx.data.position += reduction;
        }
        
        addAlert('warning', '🔄 Auto-Adjustment', `Reduced position by ${reduction} shares (attempt ${ctx.data.adjustmentCount}/${ctx.data.maxAdjustments})`);
        addAction('Reduce Exposure', `Auto-sold ${reduction} shares to manage risk`);
    })
    
    .node('emergencyExit', async (ctx) => {
        const closedPosition = ctx.data.position;
        addAlert('danger', '🚨 Emergency Exit', `Closing all positions immediately (${Math.abs(closedPosition)} shares)`);
        addAction('Emergency Exit', `Liquidated ${Math.abs(closedPosition)} shares at market`);
        ctx.data.position = 0;
        ctx.data.adjustmentCount = 0;
    })
    
    .node('haltTrading', async (ctx) => {
        addAlert('critical', '🛑 Trading Halted', 'Max auto-adjustments reached - escalating to risk management team');
        addAction('Halt Trading', 'All trading suspended pending manual review');
    })
    
    .node('complete', async (ctx) => {
        addAlert('safe', '✅ Risk Check Complete', 'System stable - continuing monitoring');
    })
    
    // Edges (Flow)
    .edge('monitor', 'complete', 'isSafe')
    .edge('monitor', 'alertTrader', 'isWarning')
    .edge('alertTrader', 'monitor')
    .edge('monitor', 'reduceExposure', 'isDanger')
    .edge('reduceExposure', 'monitor', 'canAutoAdjust')
    .edge('reduceExposure', 'haltTrading', 'mustEscalate')
    .edge('monitor', 'emergencyExit', 'isCritical')
    .edge('emergencyExit', 'complete');

// ========================================
// UI Functions
// ========================================

function addAlert(level, title, detail) {
    const log = document.getElementById('alertLog');
    const item = document.createElement('div');
    item.className = `alert-item alert-${level}`;
    item.innerHTML = `
        <div class="alert-header">${title}</div>
        <div class="alert-detail">${detail}</div>
        <div class="alert-time">${new Date().toLocaleTimeString()}</div>
    `;
    log.insertBefore(item, log.firstChild);
    if (log.children.length > 50) log.removeChild(log.lastChild);
}

function addAction(type, desc) {
    const history = document.getElementById('actionHistory');
    const item = document.createElement('div');
    item.className = 'action-item';
    item.innerHTML = `
        <div class="action-type">${type}</div>
        <div class="action-desc">${desc}</div>
    `;
    history.insertBefore(item, history.firstChild);
    if (history.children.length > 5) history.removeChild(history.lastChild);
}

function updateUI() {
    const ctx = graph.ctx.data;
    
    // Update position info
    document.getElementById('position').textContent = ctx.position + ' shares';
    document.getElementById('currentPrice').textContent = '$' + ctx.currentPrice.toFixed(2);
    document.getElementById('adjustCount').textContent = `${ctx.adjustmentCount} / ${ctx.maxAdjustments}`;
    
    // Update P&L
    const pnl = (ctx.currentPrice - ctx.entryPrice) * ctx.position;
    const pnlEl = document.getElementById('pnl');
    pnlEl.textContent = (pnl >= 0 ? '+' : '') + '$' + pnl.toFixed(0);
    pnlEl.className = 'position-pnl ' + (pnl >= 0 ? 'positive' : 'negative');
    
    // Update metrics
    const exposure = Math.abs(ctx.position * ctx.currentPrice);
    document.getElementById('exposure').textContent = '$' + exposure.toLocaleString();
    
    const drawdown = ctx.position !== 0 ? (pnl / (Math.abs(ctx.position) * ctx.entryPrice)) * 100 : 0;
    document.getElementById('drawdown').textContent = drawdown.toFixed(1) + '%';
    
    const var95 = exposure * 0.15; // 15% VaR
    document.getElementById('var').textContent = '$' + var95.toFixed(0);
    
    const riskScore = Math.abs(drawdown) + (exposure / ctx.cash * 10);
    document.getElementById('riskScore').textContent = riskScore.toFixed(0);
    
    // Update risk meter
    const riskEl = document.getElementById('riskLevel');
    const labelEl = document.getElementById('riskLabel');
    riskEl.className = 'risk-level ' + ctx.riskLevel;
    riskEl.textContent = ctx.riskLevel.toUpperCase();
    
    const labels = {
        safe: 'All systems normal',
        warning: 'Elevated risk - monitoring',
        danger: 'High risk - auto-adjusting',
        critical: 'Critical - emergency procedures'
    };
    labelEl.textContent = labels[ctx.riskLevel];
}

// ========================================
// Trading Actions
// ========================================

async function simulateTrade(type) {
    const ctx = graph.ctx.data;
    const shares = 100;
    
    if (type === 'buy') {
        ctx.position += shares;
        addAction('Buy Order', `Bought ${shares} shares at $${ctx.currentPrice.toFixed(2)}`);
    } else {
        ctx.position -= shares;
        addAction('Sell Order', `Sold ${shares} shares at $${ctx.currentPrice.toFixed(2)}`);
    }
    
    await graph.run('monitor');
}

async function simulateVolatility() {
    const ctx = graph.ctx.data;
    ctx.currentPrice *= 0.75; // 25% crash
    addAction('Market Event', '⚡ Simulated 25% price drop');
    addAlert('danger', 'Market Volatility', 'Significant price movement detected');
    await graph.run('monitor');
}

function resetSystem() {
    graph.ctx.data = {
        position: 0,
        entryPrice: 150,
        currentPrice: 150,
        cash: 100000,
        adjustmentCount: 0,
        maxAdjustments: 3,
        riskLevel: 'safe'
    };
    graph.ctx.history = [];
    document.getElementById('alertLog').innerHTML = '';
    document.getElementById('actionHistory').innerHTML = '<div class="action-item"><div class="action-type">System Initialized</div><div class="action-desc">Risk management system online</div></div>';
    updateUI();
    addAlert('safe', 'System Reset', 'All positions cleared - ready for trading');
}

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

// ========================================
// Dev Panel Functions
// ========================================

window.toggleDev = function() {
    document.getElementById('devPanel').classList.toggle('active');
    updateMermaid();
};

function updateMermaid() {
    let m = `flowchart TD
  START((Start)) --> monitor
  monitor{Monitor Risk}
  alertTrader[Alert Trader]
  reduceExposure[Reduce Exposure<br/>Auto-Adjustment]
  emergencyExit[Emergency Exit<br/>Close All Positions]
  haltTrading[Halt Trading<br/>Escalate to Risk Team]
  complete([Complete])
  
  monitor -->|"safe"| complete
  monitor -->|"warning"| alertTrader
  alertTrader --> monitor
  monitor -->|"danger"| reduceExposure
  reduceExposure -->|"canAutoAdjust<br/>(count < 3)"| monitor
  reduceExposure -->|"mustEscalate<br/>(count >= 3)"| haltTrading
  monitor -->|"critical"| emergencyExit
  emergencyExit --> complete
  
  style ${graph.current || 'monitor'} fill:#ffeb3b,stroke:#f57c00,stroke-width:3px`;
    
    const el = document.getElementById('mermaidGraph');
    el.textContent = m;
    el.removeAttribute('data-processed');
    window.mermaid.init(undefined, el);
}

// ========================================
// Initialize
// ========================================

window.mermaid.initialize({ startOnLoad: false, theme: 'default' });
updateUI();
addAlert('safe', 'System Online', 'Risk management system initialized and ready');