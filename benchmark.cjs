const { performance } = require('perf_hooks');

// Mock Firestore document
const createMockDoc = (id, email, data) => {
    return {
        id,
        // Simulate data() overhead by parsing JSON or object cloning
        data: () => JSON.parse(JSON.stringify({ email, ...data }))
    };
};

const docs = Array.from({ length: 10000 }).map((_, i) => createMockDoc(`doc_${i}`, `user_${i}@example.com`, { xp: Math.random() * 1000 }));

const runUnoptimized = () => {
    let localUsers = {};
    docs.forEach(doc => localUsers[doc.data().email] = doc.data());
    return localUsers;
};

const runOptimized = () => {
    let localUsers = {};
    docs.forEach(doc => {
        const d = doc.data();
        localUsers[d.email] = d;
    });
    return localUsers;
};

const measure = (fn, name) => {
    const start = performance.now();
    for (let i = 0; i < 10; i++) {
        fn();
    }
    const end = performance.now();
    console.log(`${name}: ${(end - start).toFixed(2)}ms`);
    return end - start;
};

// Warmup
runUnoptimized();
runOptimized();

const unopt = measure(runUnoptimized, 'Unoptimized');
const opt = measure(runOptimized, 'Optimized');

console.log(`Improvement: ${((unopt - opt) / unopt * 100).toFixed(2)}%`);
