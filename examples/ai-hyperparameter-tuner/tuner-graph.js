// ========================================
// MCG Hyperparameter Tuning Graph
// ========================================
// NOTE: This is a simplified inline MCG implementation for demo purposes.
// For production use, import the full ManagedCyclicGraph class:
//   import { ManagedCyclicGraph } from '../dist/managed-cyclic-graph-v2.js';
// 
// This simplified version demonstrates core MCG concepts:
// - Nodes: Discrete execution steps
// - Guards: Conditional edge traversal
// - Edges: Directed connections between nodes
// - Context: Shared state across the graph
// - Bounded loops: Max iterations + convergence detection
// ========================================

class TunerGraph {
    constructor() {
        this.nodes = new Map();
        this.edges = [];
        this.guards = new Map();
        this.current = null;
        this.ctx = {
            data: {
                hyperparams: {},
                currentLoss: null,
                previousLoss: null,
                bestLoss: Infinity,
                bestHyperparams: null,
                lossHistory: [],
                iteration: 0,
                maxIterations: 50,
                threshold: 0.5,
                converged: false,
                running: false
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
        console.log('Starting graph at:', start);
        while (this.current) {
            console.log('Current node:', this.current);
            this.ctx.history.push(this.current);
            await this.nodes.get(this.current)?.(this.ctx);
            
            // Check if we should continue after executing the node
            if (!this.ctx.data.running) {
                console.log('Stopping: running flag is false');
                break;
            }
            
            updateUI();
            updateMermaid();
            await sleep(800);
            
            const nextEdges = this.edges.filter(e => e.from === this.current);
            console.log('Next edges:', nextEdges);
            let next = null;
            for (const edge of nextEdges) {
                const guardResult = edge.guard === 'any' || this.guards.get(edge.guard)?.(this.ctx);
                console.log(`Edge to ${edge.to}, guard: ${edge.guard}, result: ${guardResult}`);
                if (guardResult) {
                    next = edge.to;
                    break;
                }
            }
            console.log('Next node:', next);
            this.current = next;
        }
        console.log('Graph execution ended. Running:', this.ctx.data.running);
    }
}

// ========================================
// Build the Hyperparameter Tuning Graph
// ========================================

const graph = new TunerGraph()
    // Guards
    .guard('any', () => true)
    .guard('notConverged', ctx => !ctx.data.converged && ctx.data.iteration < ctx.data.maxIterations)
    .guard('converged', ctx => ctx.data.converged || ctx.data.iteration >= ctx.data.maxIterations)
    
    // Nodes
    .node('initialize', async (ctx) => {
        ctx.data.hyperparams = {
            learningRate: parseFloat(document.getElementById('learningRate').value),
            batchSize: parseInt(document.getElementById('batchSize').value),
            hiddenLayers: parseInt(document.getElementById('hiddenLayers').value),
            dropout: parseFloat(document.getElementById('dropout').value)
        };
        ctx.data.threshold = parseFloat(document.getElementById('threshold').value);
        ctx.data.maxIterations = parseInt(document.getElementById('maxIter').value);
        ctx.data.iteration = 0;
        ctx.data.lossHistory = [];
        ctx.data.bestLoss = Infinity;
        ctx.data.converged = false;
        ctx.data.running = true;
        
        addLog('init', 'Initialization', `Starting with LR=${ctx.data.hyperparams.learningRate}, BS=${ctx.data.hyperparams.batchSize}`);
        updateStatus('training', '🔄 Training', 'Initializing model...');
    })
    
    .node('trainModel', async (ctx) => {
        console.log(ctx.data.iteration);
        ctx.data.iteration++;
        
        // Simulate training (in real scenario, this would train actual model)
        const { learningRate, batchSize, hiddenLayers, dropout } = ctx.data.hyperparams;
        
        // Simulate loss calculation with some randomness
        const baseLoss = 2.0;
        const lrFactor = Math.abs(learningRate - 0.01) * 10;
        const bsFactor = Math.abs(batchSize - 32) / 100;
        const layerFactor = Math.abs(hiddenLayers - 3) * 0.1;
        const dropoutFactor = Math.abs(dropout - 0.3) * 0.5;
        
        // Add convergence behavior
        const iterationFactor = Math.exp(-ctx.data.iteration / 20);
        const noise = (Math.random() - 0.5) * 0.1;
        
        ctx.data.currentLoss = baseLoss - (1.5 * iterationFactor) + lrFactor + bsFactor + layerFactor + dropoutFactor + noise;
        ctx.data.currentLoss = Math.max(0.1, ctx.data.currentLoss); // Minimum loss
        
        ctx.data.lossHistory.push(ctx.data.currentLoss);
        
        addLog('train', `Training Iteration ${ctx.data.iteration}`, `Loss: ${ctx.data.currentLoss.toFixed(4)}`);
        updateStatus('training', '🔄 Training', `Iteration ${ctx.data.iteration}/${ctx.data.maxIterations}`);
    })
    
    .node('evaluate', async (ctx) => {
        const accuracy = Math.max(0, Math.min(100, (1 - ctx.data.currentLoss) * 100));
        
        addLog('eval', 'Evaluation', `Accuracy: ${accuracy.toFixed(2)}% | Loss: ${ctx.data.currentLoss.toFixed(4)}`);
        
        // Track best model
        if (ctx.data.currentLoss < ctx.data.bestLoss) {
            ctx.data.bestLoss = ctx.data.currentLoss;
            ctx.data.bestHyperparams = { ...ctx.data.hyperparams };
            addLog('eval', '✨ New Best Model', `Loss improved to ${ctx.data.bestLoss.toFixed(4)}`);
        }
    })
    
    .node('checkConvergence', async (ctx) => {
        if (ctx.data.previousLoss !== null) {
            const improvement = ((ctx.data.previousLoss - ctx.data.currentLoss) / ctx.data.previousLoss) * 100;
            
            if (Math.abs(improvement) < ctx.data.threshold) {
                ctx.data.converged = true;
                addLog('converge', '✅ Converged', `Improvement ${improvement.toFixed(2)}% < ${ctx.data.threshold}% threshold`);
                updateStatus('converged', '✅ Converged', `Training complete after ${ctx.data.iteration} iterations`);
            } else {
                addLog('eval', 'Checking Convergence', `Improvement: ${improvement.toFixed(2)}% (threshold: ${ctx.data.threshold}%)`);
            }
        }
        
        ctx.data.previousLoss = ctx.data.currentLoss;
    })
    
    .node('adjustHyperparams', async (ctx) => {
        // Adaptive learning rate adjustment
        if (ctx.data.lossHistory.length > 5) {
            const recentLosses = ctx.data.lossHistory.slice(-5);
            const avgRecentLoss = recentLosses.reduce((a, b) => a + b, 0) / recentLosses.length;
            
            if (avgRecentLoss > ctx.data.currentLoss) {
                // Loss is decreasing, slightly increase learning rate
                ctx.data.hyperparams.learningRate *= 1.05;
            } else {
                // Loss is increasing or flat, decrease learning rate
                ctx.data.hyperparams.learningRate *= 0.95;
            }
            
            ctx.data.hyperparams.learningRate = Math.max(0.0001, Math.min(0.1, ctx.data.hyperparams.learningRate));
            
            addLog('adjust', 'Hyperparameter Adjustment', `Learning rate adjusted to ${ctx.data.hyperparams.learningRate.toFixed(5)}`);
        }
    })
    
    .node('complete', async (ctx) => {
        ctx.data.running = false;
        
        if (ctx.data.iteration >= ctx.data.maxIterations) {
            addLog('converge', '⏱️ Max Iterations Reached', `Training stopped at ${ctx.data.maxIterations} iterations`);
            updateStatus('converged', '⏱️ Max Iterations', `Stopped after ${ctx.data.maxIterations} iterations`);
        }
        
        addLog('converge', '🎉 Training Complete', `Best loss: ${ctx.data.bestLoss.toFixed(4)}`);
    })
    
    // Edges (Flow)
    .edge('initialize', 'trainModel')
    .edge('trainModel', 'evaluate')
    .edge('evaluate', 'checkConvergence')
    .edge('checkConvergence', 'adjustHyperparams', 'notConverged')
    .edge('adjustHyperparams', 'trainModel')
    .edge('checkConvergence', 'complete', 'converged');

// ========================================
// Chart Management
// ========================================

let lossChart = null;

function initChart() {
    const canvas = document.getElementById('lossChart');
    lossChart = new Chart(canvas, {
        type: 'line',
        data: {
            labels: [],
            datasets: [{
                label: 'Validation Loss',
                data: [],
                borderColor: '#f44336',
                backgroundColor: 'rgba(244, 67, 54, 0.1)',
                tension: 0.4,
                fill: true
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: true }
            },
            scales: {
                y: {
                    beginAtZero: false,
                    title: { display: true, text: 'Loss' }
                },
                x: {
                    title: { display: true, text: 'Iteration' }
                }
            }
        }
    });
}

function updateChart() {
    if (!lossChart) return;
    
    const ctx = graph.ctx.data;
    lossChart.data.labels = ctx.lossHistory.map((_, i) => i + 1);
    lossChart.data.datasets[0].data = ctx.lossHistory;
    lossChart.update('none');
}

// ========================================
// UI Functions
// ========================================

function addLog(type, title, detail) {
    const log = document.getElementById('trainingLog');
    const item = document.createElement('div');
    item.className = `log-item log-${type}`;
    item.innerHTML = `
        <div class="log-header">${title}</div>
        <div class="log-detail">${detail}</div>
        <div class="log-time">${new Date().toLocaleTimeString()}</div>
    `;
    log.insertBefore(item, log.firstChild);
    if (log.children.length > 50) log.removeChild(log.lastChild);
}

function updateStatus(type, icon, text) {
    const indicator = document.getElementById('statusIndicator');
    indicator.className = `status-indicator ${type}`;
    indicator.innerHTML = `
        <span class="status-icon">${icon}</span>
        <span class="status-text">${text}</span>
    `;
}

function updateUI() {
    const ctx = graph.ctx.data;
    
    // Update metrics
    if (ctx.currentLoss !== null) {
        document.getElementById('valLoss').textContent = ctx.currentLoss.toFixed(4);
        
        if (ctx.previousLoss !== null) {
            const change = ctx.currentLoss - ctx.previousLoss;
            const changeEl = document.getElementById('lossChange');
            changeEl.textContent = (change >= 0 ? '+' : '') + change.toFixed(4);
            changeEl.style.color = change < 0 ? '#4caf50' : '#f44336';
        }
        
        const accuracy = Math.max(0, Math.min(100, (1 - ctx.currentLoss) * 100));
        document.getElementById('accuracy').textContent = accuracy.toFixed(2) + '%';
    }
    
    document.getElementById('iteration').textContent = ctx.iteration;
    document.getElementById('iterInfo').textContent = `of ${ctx.maxIterations}`;
    
    if (ctx.previousLoss !== null && ctx.currentLoss !== null) {
        const improvement = ((ctx.previousLoss - ctx.currentLoss) / ctx.previousLoss) * 100;
        document.getElementById('improvement').textContent = improvement.toFixed(2) + '%';
        document.getElementById('improvementInfo').textContent = `threshold: ${ctx.threshold}%`;
    }
    
    // Update best hyperparameters
    if (ctx.bestHyperparams) {
        const items = document.querySelectorAll('.hyperparam-value');
        items[0].textContent = ctx.bestHyperparams.learningRate.toFixed(5);
        items[1].textContent = ctx.bestHyperparams.batchSize;
        items[2].textContent = ctx.bestHyperparams.hiddenLayers;
        items[3].textContent = ctx.bestHyperparams.dropout.toFixed(2);
    }
    
    updateChart();
}

// ========================================
// Training Control Functions
// ========================================

window.startTraining = async function() {
    if (graph.ctx.data.running) return;
    
    await graph.run('initialize');
};

window.stopTraining = function() {
    graph.ctx.data.running = false;
    addLog('converge', '⏸️ Training Stopped', 'Training paused by user');
    updateStatus('converging', '⏸️ Paused', 'Training stopped');
};

window.resetTraining = function() {
    graph.ctx.data = {
        hyperparams: {},
        currentLoss: null,
        previousLoss: null,
        bestLoss: Infinity,
        bestHyperparams: null,
        lossHistory: [],
        iteration: 0,
        maxIterations: 50,
        threshold: 0.5,
        converged: false,
        running: false
    };
    graph.ctx.history = [];
    
    document.getElementById('trainingLog').innerHTML = '';
    document.getElementById('valLoss').textContent = '-';
    document.getElementById('accuracy').textContent = '-';
    document.getElementById('iteration').textContent = '0';
    document.getElementById('improvement').textContent = '-';
    
    const items = document.querySelectorAll('.hyperparam-value');
    items.forEach(item => item.textContent = '-');
    
    if (lossChart) {
        lossChart.data.labels = [];
        lossChart.data.datasets[0].data = [];
        lossChart.update();
    }
    
    updateStatus('converging', '🔄 Ready', 'Ready to train');
    addLog('init', 'System Reset', 'Training environment reset');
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
    const current = escape(graph.current || 'initialize');
    
    let m = `flowchart TD
  START((Start)) --> initialize
  initialize["Initialize Hyperparameters"]
  trainModel["Train Model"]
  evaluate["Evaluate Performance"]
  checkConvergence{"Check Convergence"}
  adjustHyperparams["Adjust Hyperparameters"]
  complete(["Training Complete"])
  
  initialize --> trainModel
  trainModel --> evaluate
  evaluate --> checkConvergence
  checkConvergence -->|"not converged"| adjustHyperparams
  adjustHyperparams -->|"Loop"| trainModel
  checkConvergence -->|"converged"| complete
  
  style ${current} fill:#ffeb3b,stroke:#f57c00,stroke-width:3px`;
    
    const el = document.getElementById('mermaidGraph');
    el.textContent = m;
    el.removeAttribute('data-processed');
    window.mermaid.init(undefined, el);
}

// ========================================
// Initialize
// ========================================

// Wait for everything to load
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}

function init() {
    window.mermaid.initialize({ startOnLoad: false, theme: 'default' });
    initChart();
    updateStatus('converging', '🔄 Ready', 'Ready to train');
    addLog('init', 'System Online', 'Hyperparameter tuner initialized');
}