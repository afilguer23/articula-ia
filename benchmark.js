import { JSDOM } from 'jsdom';

const dom = new JSDOM(`<!DOCTYPE html><div id="usersList"></div><div id="rankingList"></div>`);
const document = dom.window.document;
const $ = id => document.getElementById(id);

let localUsers = {};
// Generate 1000 users
for(let i = 0; i < 1000; i++) {
    localUsers[`user${i}@test.com`] = { name: `User ${i}`, xp: Math.floor(Math.random() * 1000), email: `user${i}@test.com` };
}
let activeU = null;
function activate(u) {}

const lucide = { createIcons: () => {} };

function renderListOriginal() {
    const l = $('usersList'); l.innerHTML = '';
    const r = $('rankingList'); r.innerHTML = '';

    let rank = 1;
    const userArray = Object.values(localUsers).sort((a, b) => (b.xp || 0) - (a.xp || 0));

    userArray.forEach(u => {
        // Renderizar Sidebar
        const d = document.createElement('div'); d.className = 'p-3 flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer rounded-xl mb-1 transition-all';
        d.innerHTML = `<div class="w-10 h-10 rounded-lg bg-indigo-100 text-indigo-600 flex items-center justify-center font-bold shadow-sm">${u.name[0]}</div><div class="flex-1"><div class="font-bold text-sm text-slate-900 dark:text-slate-200">${u.name}</div><div class="text-xs opacity-60 flex items-center gap-1"><i data-lucide="star" class="w-3 h-3 text-yellow-500 fill-current"></i> ${u.xp || 0} XP</div></div>`;
        d.onclick = () => activate(u); l.appendChild(d);

        // Renderizar Ranking Simplificado
        let rankColor = 'text-slate-500';
        if (rank === 1) rankColor = 'text-yellow-500';
        else if (rank === 2) rankColor = 'text-slate-400';
        else if (rank === 3) rankColor = 'text-amber-600';

        const rItem = document.createElement('div');
        rItem.className = 'p-3 bg-slate-50 dark:bg-slate-800 rounded-xl flex justify-between items-center border border-slate-200 dark:border-slate-700 shadow-lg cursor-pointer hover:shadow-xl transition-shadow';
        rItem.onclick = () => activate(u);

        rItem.innerHTML = `<span class="font-bold text-lg w-8 ${rankColor}">#${rank++}</span>
                           <div class="flex-1 flex items-center gap-3">
                                <div class="w-10 h-10 rounded-full bg-indigo-500 text-white flex items-center justify-center font-bold text-sm">${u.name[0]}</div>
                                <span class="font-semibold text-slate-900 dark:text-slate-200">${u.name}</span>
                           </div>
                           <span class="font-bold text-emerald-500 shrink-0">${u.xp || 0} XP</span>`;
        r.appendChild(rItem);
    });
    lucide.createIcons();
}

function renderListOptimized() {
    const l = $('usersList'); l.innerHTML = '';
    const r = $('rankingList'); r.innerHTML = '';

    const lFragment = document.createDocumentFragment();
    const rFragment = document.createDocumentFragment();

    let rank = 1;
    const userArray = Object.values(localUsers).sort((a, b) => (b.xp || 0) - (a.xp || 0));

    userArray.forEach(u => {
        // Renderizar Sidebar
        const d = document.createElement('div'); d.className = 'p-3 flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer rounded-xl mb-1 transition-all';
        d.innerHTML = `<div class="w-10 h-10 rounded-lg bg-indigo-100 text-indigo-600 flex items-center justify-center font-bold shadow-sm">${u.name[0]}</div><div class="flex-1"><div class="font-bold text-sm text-slate-900 dark:text-slate-200">${u.name}</div><div class="text-xs opacity-60 flex items-center gap-1"><i data-lucide="star" class="w-3 h-3 text-yellow-500 fill-current"></i> ${u.xp || 0} XP</div></div>`;
        d.onclick = () => activate(u); lFragment.appendChild(d);

        // Renderizar Ranking Simplificado
        let rankColor = 'text-slate-500';
        if (rank === 1) rankColor = 'text-yellow-500';
        else if (rank === 2) rankColor = 'text-slate-400';
        else if (rank === 3) rankColor = 'text-amber-600';

        const rItem = document.createElement('div');
        rItem.className = 'p-3 bg-slate-50 dark:bg-slate-800 rounded-xl flex justify-between items-center border border-slate-200 dark:border-slate-700 shadow-lg cursor-pointer hover:shadow-xl transition-shadow';
        rItem.onclick = () => activate(u);

        rItem.innerHTML = `<span class="font-bold text-lg w-8 ${rankColor}">#${rank++}</span>
                           <div class="flex-1 flex items-center gap-3">
                                <div class="w-10 h-10 rounded-full bg-indigo-500 text-white flex items-center justify-center font-bold text-sm">${u.name[0]}</div>
                                <span class="font-semibold text-slate-900 dark:text-slate-200">${u.name}</span>
                           </div>
                           <span class="font-bold text-emerald-500 shrink-0">${u.xp || 0} XP</span>`;
        rFragment.appendChild(rItem);
    });

    l.appendChild(lFragment);
    r.appendChild(rFragment);

    lucide.createIcons();
}

function runBenchmark(name, fn) {
    const start = performance.now();
    for (let i = 0; i < 100; i++) {
        fn();
    }
    const end = performance.now();
    console.log(`${name}: ${end - start} ms`);
}

runBenchmark('Original', renderListOriginal);
runBenchmark('Optimized', renderListOptimized);
