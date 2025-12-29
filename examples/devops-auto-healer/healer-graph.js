// ========================================
// MCG Auto-Healing Graph
// ========================================
// NOTE: This is a simplified inline MCG implementation for demo purposes.
// For production use, import the full ManagedCyclicGraph class:
//   import { ManagedCyclicGraph } from '../dist/managed-cyclic-graph-v2.js';
// 
// This simplified version demonstrates core MCG concepts:
// - Nodes: Discrete execution steps (detect, diagnose, fix, verify)
// - Guards: Conditional edge traversal (issue type, fix success)
// - Edges: Multi-path remediation (5 different fix strategies)
// - Context: Shared state (service health, metrics, fix attempts)
// - Bounded loops: Max 3 fix attempts before escalation
// ========================================

class HealerGraph {
    constructor() {
        this.nodes = new Map();
        this.edges = [];
        this.guards = new Map();
        this.current = null;
        this.ctx = {
            data: {
                issueType: null,
                fixAttempts: 0,
                maxAttempts: 3,
                serviceHealth: 'healthy',
                metrics: {
                    cpu: 25,
                    memory: 40,
                    disk: 60,
                    responseTime: 150
                },
                stats: {
                    incidents: 0,
                    autoFixes: 0,
                    escalations: 0,
                    uptime: 100
                }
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
            await sleep(800);
            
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
// Build the Auto-Healing Graph
// ========================================

const graph = new HealerGraph()
    // Guards
    .guard('any', () => true)
    .guard('isMemoryLeak', ctx => ctx.data.issueType === 'memory')
    .guard('isHighCPU', ctx => ctx.data.issueType === 'cpu')
    .guard('isCrash', ctx => ctx.data.issueType === 'crash')
    .guard('isNetwork', ctx => ctx.data.issueType === 'network')
    .guard('isDiskFull', ctx => ctx.data.issueType === 'disk')
    .guard('isFixed', ctx => ctx.data.serviceHealth === 'healthy')
    .guard('notFixed', ctx => ctx.data.serviceHealth !== 'healthy')
    .guard('canRetry', ctx => ctx.data.fixAttempts < ctx.data.maxAttempts)
    .guard('mustEscalate', ctx => ctx.data.fixAttempts >= ctx.data.maxAttempts)
    
    // Nodes
    .node('detectIssue', async (ctx) => {
        ctx.data.stats.incidents++;
        ctx.data.serviceHealth = 'down';
        updateServiceStatus('down', '❌ Service Down', 'Issue detected');
        addIncident('detect', '🔍 Issue Detected', `${ctx.data.issueType} issue detected`);
        addFix('Issue Detected', `${ctx.data.issueType.toUpperCase()} problem identified`);
    })
    
    .node('diagnose', async (ctx) => {
        updateServiceStatus('healing', '🔧 Diagnosing', 'Analyzing issue...');
        addIncident('diagnose', '📊 Diagnosis', `Analyzing ${ctx.data.issueType} issue`);
    })
    
    .node('fixMemoryLeak', async (ctx) => {
        ctx.data.fixAttempts++;
        updateServiceStatus('healing', '🔧 Healing', `Restarting service (attempt ${ctx.data.fixAttempts})`);
        addIncident('fix', '🔄 Restart Service', `Restarting to clear memory leak (attempt ${ctx.data.fixAttempts}/${ctx.data.maxAttempts})`);
        addFix('Restart Service', `Attempt ${ctx.data.fixAttempts}: Restarting to clear memory`);
        
        // Simulate fix success rate
        if (Math.random() > 0.3) {
            ctx.data.serviceHealth = 'healthy';
            ctx.data.metrics.memory = 40;
        }
    })
    
    .node('fixHighCPU', async (ctx) => {
        ctx.data.fixAttempts++;
        updateServiceStatus('healing', '🔧 Healing', `Scaling resources (attempt ${ctx.data.fixAttempts})`);
        addIncident('fix', '📈 Scale Up', `Adding more CPU resources (attempt ${ctx.data.fixAttempts}/${ctx.data.maxAttempts})`);
        addFix('Scale Resources', `Attempt ${ctx.data.fixAttempts}: Adding CPU capacity`);
        
        if (Math.random() > 0.3) {
            ctx.data.serviceHealth = 'healthy';
            ctx.data.metrics.cpu = 30;
        }
    })
    
    .node('fixCrash', async (ctx) => {
        ctx.data.fixAttempts++;
        updateServiceStatus('healing', '🔧 Healing', `Restarting crashed service (attempt ${ctx.data.fixAttempts})`);
        addIncident('fix', '🚀 Restart', `Restarting crashed service (attempt ${ctx.data.fixAttempts}/${ctx.data.maxAttempts})`);
        addFix('Restart Service', `Attempt ${ctx.data.fixAttempts}: Restarting after crash`);
        
        if (Math.random() > 0.2) {
            ctx.data.serviceHealth = 'healthy';
        }
    })
    
    .node('fixNetwork', async (ctx) => {
        ctx.data.fixAttempts++;
        updateServiceStatus('healing', '🔧 Healing', `Reconfiguring network (attempt ${ctx.data.fixAttempts})`);
        addIncident('fix', '🌐 Network Fix', `Resetting network connections (attempt ${ctx.data.fixAttempts}/${ctx.data.maxAttempts})`);
        addFix('Reset Network', `Attempt ${ctx.data.fixAttempts}: Reconfiguring network`);
        
        if (Math.random() > 0.3) {
            ctx.data.serviceHealth = 'healthy';
            ctx.data.metrics.responseTime = 150;
        }
    })
    
    .node('fixDiskFull', async (ctx) => {
        ctx.data.fixAttempts++;
        updateServiceStatus('healing', '🔧 Healing', `Cleaning disk space (attempt ${ctx.data.fixAttempts})`);
        addIncident('fix', '🗑️ Cleanup', `Removing old logs and temp files (attempt ${ctx.data.fixAttempts}/${ctx.data.maxAttempts})`);
        addFix('Disk Cleanup', `Attempt ${ctx.data.fixAttempts}: Freeing disk space`);
        
        if (Math.random() > 0.2) {
            ctx.data.serviceHealth = 'healthy';
            ctx.data.metrics.disk = 55;
        }
    })
    
    .node('verify', async (ctx) => {
        updateServiceStatus('healing', '✅ Verifying', 'Checking service health...');
        addIncident('verify', '🔍 Health Check', 'Verifying service is healthy');
        
        if (ctx.data.serviceHealth === 'healthy') {
            ctx.data.stats.autoFixes++;
            addIncident('verify', '✅ Verified Healthy', 'Service restored successfully');
        } else {
            addIncident('verify', '⚠️ Still Unhealthy', 'Service not yet recovered');
        }
    })
    
    .node('escalate', async (ctx) => {
        ctx.data.stats.escalations++;
        updateServiceStatus('down', '🚨 Escalated', 'Creating incident ticket...');
        addIncident('escalate', '📨 Incident Created', `Escalated to on-call engineer after ${ctx.data.maxAttempts} failed attempts`);
        addFix('Escalated', `Created incident ticket #INC${Date.now().toString().slice(-6)}`);
    })
    
    .node('complete', async (ctx) => {
        if (ctx.data.serviceHealth === 'healthy') {
            updateServiceStatus('healthy', '✅ Healthy', 'Service fully recovered');
            addIncident('verify', '🎉 Recovery Complete', `Service healed after ${ctx.data.fixAttempts} attempt(s)`);
        }
    })
    
    // Edges (Multi-path remediation flow)
    .edge('detectIssue', 'diagnose')
    .edge('diagnose', 'fixMemoryLeak', 'isMemoryLeak')
    .edge('diagnose', 'fixHighCPU', 'isHighCPU')
    .edge('diagnose', 'fixCrash', 'isCrash')
    .edge('diagnose', 'fixNetwork', 'isNetwork')
    .edge('diagnose', 'fixDiskFull', 'isDiskFull')
    
    .edge('fixMemoryLeak', 'verify')
    .edge('fixHighCPU', 'verify')
    .edge('fixCrash', 'verify')
    .edge('fixNetwork', 'verify')
    .edge('fixDiskFull', 'verify')
    
    .edge('verify', 'complete', 'isFixed')
    .edge('verify', 'diagnose', 'notFixed', 'canRetry')
    .edge('verify', 'escalate', 'notFixed', 'mustEscalate')
    .edge('escalate', 'complete');

// ========================================
// UI Functions
// ========================================

function addIncident(type, title, detail) {
    const log = document.getElementById('incidentLog');
    const item = document.createElement('div');
    item.className = `incident-item incident-${type}`;
    item.innerHTML = `
        <div class="incident-header">${title}</div>
        <div class="incident-detail">${detail}</div>
        <div class="incident-time">${new Date().toLocaleTimeString()}</div>
    `;
    log.insertBefore(item, log.firstChild);
    if (log.children.length > 50) log.removeChild(log.lastChild);
}

function addFix(type, desc) {
    const history = document.getElementById('fixHistory');
    const item = document.createElement('div');
    item.className = 'fix-item';
    item.innerHTML = `
        <div class="fix-type">${type}</div>
        <div class="fix-desc">${desc}</div>
    `;
    history.insertBefore(item, history.firstChild);
    if (history.children.length > 5) history.removeChild(history.lastChild);
}

function updateServiceStatus(type, icon, text) {
    const indicator = document.getElementById('serviceStatus');
    indicator.className = `status-indicator ${type}`;
    indicator.innerHTML = `
        <span class="status-icon">${icon}</span>
        <span class="status-text">${text}</span>
    `;
}

function updateUI() {
    const ctx = graph.ctx.data;
    
    // Update metrics
    document.getElementById('uptime').textContent = ctx.stats.uptime.toFixed(1) + '%';
    document.getElementById('incidents').textContent = ctx.stats.incidents;
    document.getElementById('autoFixes').textContent = ctx.stats.autoFixes;
    document.getElementById('escalations').textContent = ctx.stats.escalations;
    
    // Update health bars
    updateHealthBar('cpu', ctx.metrics.cpu);
    updateHealthBar('memory', ctx.metrics.memory);
    updateHealthBar('disk', ctx.metrics.disk);
    document.getElementById('responseBar').style.width = Math.min(100, (ctx.metrics.responseTime / 1000) * 100) + '%';
    document.getElementById('responseValue').textContent = ctx.metrics.responseTime + 'ms';
}

function updateHealthBar(type, value) {
    const bar = document.getElementById(type + 'Bar');
    const valueEl = document.getElementById(type + 'Value');
    bar.style.width = value + '%';
    valueEl.textContent = value + '%';
    
    // Color based on threshold
    if (value > 80) {
        bar.style.background = 'linear-gradient(90deg, #f44336 0%, #d32f2f 100%)';
    } else if (value > 60) {
        bar.style.background = 'linear-gradient(90deg, #ff9800 0%, #f57c00 100%)';
    }
}

// ========================================
// Issue Simulation
// ========================================

const issueEffects = {
    memory: () => {
        graph.ctx.data.metrics.memory = 95;
        graph.ctx.data.metrics.responseTime = 800;
    },
    cpu: () => {
        graph.ctx.data.metrics.cpu = 98;
        graph.ctx.data.metrics.responseTime = 1200;
    },
    crash: () => {
        graph.ctx.data.metrics.cpu = 0;
        graph.ctx.data.metrics.memory = 0;
        graph.ctx.data.metrics.responseTime = 9999;
    },
    network: () => {
        graph.ctx.data.metrics.responseTime = 5000;
    },
    disk: () => {
        graph.ctx.data.metrics.disk = 98;
        graph.ctx.data.metrics.responseTime = 2000;
    }
};

window.simulateIssue = async function(issueType) {
    graph.ctx.data.issueType = issueType;
    graph.ctx.data.fixAttempts = 0;
    
    // Apply issue effects
    issueEffects[issueType]();
    updateUI();
    
    await graph.run('detectIssue');
};

window.resetSystem = function() {
    graph.ctx.data = {
        issueType: null,
        fixAttempts: 0,
        maxAttempts: 3,
        serviceHealth: 'healthy',
        metrics: {
            cpu: 25,
            memory: 40,
            disk: 60,
            responseTime: 150
        },
        stats: {
            incidents: 0,
            autoFixes: 0,
            escalations: 0,
            uptime: 100
        }
    };
    graph.ctx.history = [];
    
    document.getElementById('incidentLog').innerHTML = '';
    document.getElementById('fixHistory').innerHTML = '<div class="fix-item"><div class="fix-type">System Initialized</div><div class="fix-desc">Auto-healing system online</div></div>';
    
    updateServiceStatus('healthy', '✅ Healthy', 'All systems operational');
    updateUI();
    addIncident('verify', 'System Reset', 'Auto-healing system reinitialized');
};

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
    const escape = (str) => str.replace(/[^a-zA-Z0-9]/g, '_');
    const current = escape(graph.current || 'detectIssue');
    
    let m = `flowchart TD
  START((Start)) --> detectIssue
  detectIssue["Detect Issue"]
  diagnose["Diagnose Problem"]
  fixMemoryLeak["Fix: Restart Service"]
  fixHighCPU["Fix: Scale Resources"]
  fixCrash["Fix: Restart Service"]
  fixNetwork["Fix: Reset Network"]
  fixDiskFull["Fix: Cleanup Disk"]
  verify{"Verify Health"}
  escalate["Escalate to On-Call"]
  complete(["Complete"])
  
  detectIssue --> diagnose
  diagnose -->|"memory leak"| fixMemoryLeak
  diagnose -->|"high CPU"| fixHighCPU
  diagnose -->|"crash"| fixCrash
  diagnose -->|"network"| fixNetwork
  diagnose -->|"disk full"| fixDiskFull
  
  fixMemoryLeak --> verify
  fixHighCPU --> verify
  fixCrash --> verify
  fixNetwork --> verify
  fixDiskFull --> verify
  
  verify -->|"fixed"| complete
  verify -->|"not fixed & can retry"| diagnose
  verify -->|"not fixed & max attempts"| escalate
  escalate --> complete
  
  style ${current} fill:#ffeb3b,stroke:#f57c00,stroke-width:3px`;
    
    const el = document.getElementById('mermaidGraph');
    el.textContent = m;
    el.removeAttribute('data-processed');
    window.mermaid.init(undefined, el);
}

// ========================================
// Initialize
// ========================================

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}

function init() {
    window.mermaid.initialize({ startOnLoad: false, theme: 'default' });
    updateUI();
    addIncident('verify', 'System Online', 'Auto-healing infrastructure ready');
}