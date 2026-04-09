const performance = require('perf_hooks').performance;

// Mock data
const history = Array.from({ length: 1000 }, (_, i) => ({
    score: Math.floor(Math.random() * 100),
    targetText: `Text ${i}`
}));

function renderStringConcat(history) {
    let chartHTML = '<div class="space-y-2">';

    history.forEach((ex, i) => {
        const percent = ex.score || 0;
        let color = 'bg-red-500';
        if (percent >= 80) color = 'bg-emerald-500';
        else if (percent >= 50) color = 'bg-yellow-500';

        chartHTML += `
            <div class="flex items-center gap-3">
                <span class="text-xs text-slate-500 w-8">#${i + 1}</span>
                <div class="flex-1 h-8 bg-slate-100 dark:bg-slate-800 rounded-lg overflow-hidden relative">
                    <div class="${color} h-full transition-all duration-500" style="width: ${percent}%"></div>
                    <span class="absolute inset-0 flex items-center justify-center text-xs font-bold text-slate-900 dark:text-white">${percent}</span>
                </div>
                <span class="text-xs text-slate-400 w-24 truncate">${ex.targetText || ''}</span>
            </div>
        `;
    });

    chartHTML += '</div>';
    return chartHTML;
}

function renderArrayJoin(history) {
    const chartHTMLArray = [];
    chartHTMLArray.push('<div class="space-y-2">');

    for (let i = 0; i < history.length; i++) {
        const ex = history[i];
        const percent = ex.score || 0;
        let color = 'bg-red-500';
        if (percent >= 80) color = 'bg-emerald-500';
        else if (percent >= 50) color = 'bg-yellow-500';

        chartHTMLArray.push(`
            <div class="flex items-center gap-3">
                <span class="text-xs text-slate-500 w-8">#${i + 1}</span>
                <div class="flex-1 h-8 bg-slate-100 dark:bg-slate-800 rounded-lg overflow-hidden relative">
                    <div class="${color} h-full transition-all duration-500" style="width: ${percent}%"></div>
                    <span class="absolute inset-0 flex items-center justify-center text-xs font-bold text-slate-900 dark:text-white">${percent}</span>
                </div>
                <span class="text-xs text-slate-400 w-24 truncate">${ex.targetText || ''}</span>
            </div>
        `);
    }

    chartHTMLArray.push('</div>');
    return chartHTMLArray.join('');
}

function renderMapJoin(history) {
    return [
        '<div class="space-y-2">',
        ...history.map((ex, i) => {
            const percent = ex.score || 0;
            let color = 'bg-red-500';
            if (percent >= 80) color = 'bg-emerald-500';
            else if (percent >= 50) color = 'bg-yellow-500';

            return `
            <div class="flex items-center gap-3">
                <span class="text-xs text-slate-500 w-8">#${i + 1}</span>
                <div class="flex-1 h-8 bg-slate-100 dark:bg-slate-800 rounded-lg overflow-hidden relative">
                    <div class="${color} h-full transition-all duration-500" style="width: ${percent}%"></div>
                    <span class="absolute inset-0 flex items-center justify-center text-xs font-bold text-slate-900 dark:text-white">${percent}</span>
                </div>
                <span class="text-xs text-slate-400 w-24 truncate">${ex.targetText || ''}</span>
            </div>
        `;
        }),
        '</div>'
    ].join('');
}

// Warmup
for (let i = 0; i < 100; i++) {
    renderStringConcat(history);
    renderArrayJoin(history);
    renderMapJoin(history);
}

// Benchmark
const iterations = 10000;

const t0 = performance.now();
for (let i = 0; i < iterations; i++) {
    renderStringConcat(history);
}
const t1 = performance.now();

const t2 = performance.now();
for (let i = 0; i < iterations; i++) {
    renderArrayJoin(history);
}
const t3 = performance.now();

const t4 = performance.now();
for (let i = 0; i < iterations; i++) {
    renderMapJoin(history);
}
const t5 = performance.now();


console.log(`String Concatenation: ${t1 - t0} ms`);
console.log(`Array Join:           ${t3 - t2} ms`);
console.log(`Map Join:             ${t5 - t4} ms`);
