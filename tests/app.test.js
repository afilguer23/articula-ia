import fs from 'fs';
import vm from 'vm';
import test from 'node:test';
import assert from 'node:assert';

const code = fs.readFileSync('./app.js', 'utf8');

function createTestContext() {
    let callLogs = [];

    const elements = {};
    const getEl = (id) => {
        if (!elements[id]) {
            elements[id] = {
                id,
                classList: {
                    remove: (c) => callLogs.push(`remove class ${c} from ${id}`),
                    add: (c) => callLogs.push(`add class ${c} to ${id}`),
                    toggle: () => {},
                    contains: () => false
                },
                innerText: '',
                className: '',
                value: '5',
                innerHTML: '',
                style: { display: '', opacity: 1 },
                appendChild: () => {},
                querySelectorAll: () => [],
                addEventListener: () => {},
                disabled: false
            };
        }
        return elements[id];
    };

    ['micButton', 'micStatus', 'targetDisplay', 'tAge', 'resultArea', 'scoreText', 'resultFeedback', 'btnTipPlay', 'tVoice', 'tMode'].forEach(getEl);

    // Remove initialization logic that messes with the test context
    const testCode = code
        .replace('startApp();', '')
        .replace(/const loadTimeout = setTimeout\(\(\) => \{[\s\S]*?\}, 5000\);/g, '');

    const sandbox = {
        document: {
            getElementById: getEl,
            createElement: getEl,
            body: getEl('body')
        },
        window: {
            atob: (s) => Buffer.from(s, 'base64').toString('binary'),
            addEventListener: () => {},
            removeEventListener: () => {}
        },
        console: { log: () => {}, error: () => {}, warn: () => {} },
        alert: (msg) => callLogs.push(`alert: ${msg}`),
        setTimeout: (cb, ms) => cb(), // Immediately invoke timeouts to prevent floating async
        clearTimeout: () => {},
        Blob: class Blob {},
        URL: { createObjectURL: () => 'blob:mock-url' },
        fetch: async (url, options) => {
            callLogs.push(`fetch: ${url}`);
            if (url.includes('analyze-speech')) {
                return { json: async () => ({ success: true, score: 85, feedback: 'Ótimo!' }) };
            }
            if (url.includes('generate-audio')) {
                 return { json: async () => ({ success: true, audio: 'mockbase64audio' }) };
            }
            return { json: async () => ({ success: false, error: 'Mock Error' }) };
        },
        firebase: {
            initializeApp: () => {},
            firestore: Object.assign(() => ({
                collection: () => ({
                    doc: () => ({ update: async () => callLogs.push('db.update') }),
                    add: async (data) => callLogs.push(`db.add: ${data.score || 'none'}`)
                })
            }), { FieldValue: { serverTimestamp: () => 'timestamp' } }),
            auth: () => ({ signInAnonymously: async () => {} })
        },
        db: {
            collection: () => ({
                doc: () => ({ update: async () => callLogs.push('db.update') }),
                add: async (data) => callLogs.push(`db.add: ${data.score || 'none'}`)
            })
        },
        lucide: { createIcons: () => {} },
        callLogs
    };

    sandbox.FileReader = class FileReader {
        readAsDataURL() {
            this.result = 'data:audio/webm;base64,mockbase64data';
            setImmediate(() => {
                if (this.onloadend) this.onloadend();
            });
        }
    };

    // Fix undefined 'db' reference in the tests context by manually wiring it inside the VM
    const context = vm.createContext(sandbox);
    vm.runInContext(testCode, context);

    // Explicitly set `db` to mirror the expected firebase API in context
    vm.runInContext(`
        db = firebase.firestore();
    `, context);

    return { sandbox, elements, context, callLogs };
}

test('processUserAudio - success scenario', async () => {
    const { elements, context, callLogs } = createTestContext();

    vm.runInContext(`
        isRecording = true;
        audioChunks = ['chunk1'];
        activeU = { email: 'test@test.com', apiKey: 'valid-api-key', xp: 10, name: 'Test' };
    `, context);
    elements.targetDisplay.innerText = 'Test target text';

    const isRecordingResult = await vm.runInContext(`
        (async () => {
            await processUserAudio();
            return isRecording;
        })()
    `, context);

    assert.strictEqual(isRecordingResult, false);
    assert.ok(callLogs.includes('remove class recording from micButton'));
    assert.strictEqual(elements.micStatus.innerText, 'Toque para gravar');
    assert.strictEqual(elements.scoreText.innerText, 85);
    assert.strictEqual(elements.resultFeedback.innerText, 'Ótimo!');
    assert.ok(callLogs.some(l => l.includes('analyze-speech')));
    assert.ok(callLogs.includes('db.add: 85'));
});

test('processUserAudio - missing API key', async () => {
    const { elements, context, callLogs } = createTestContext();

    vm.runInContext(`
        isRecording = true;
        audioChunks = ['chunk1'];
        activeU = { email: 'test@test.com', apiKey: '', xp: 10, name: 'Test' };
    `, context);

    const isRecordingResult = await vm.runInContext(`
        (async () => {
            await processUserAudio();
            return isRecording;
        })()
    `, context);

    assert.strictEqual(isRecordingResult, false);
    assert.strictEqual(elements.micStatus.innerText, 'Erro: Chave API.');
    assert.ok(callLogs.includes('alert: Chave API não encontrada.'));
});

test('processUserAudio - analysis failure', async () => {
    const { sandbox, elements, context, callLogs } = createTestContext();

    sandbox.fetch = async (url) => {
        if (url.includes('analyze-speech')) {
            return { json: async () => ({ success: false, error: 'Mock Analysis Error' }) };
        }
        return { json: async () => ({ success: true }) };
    };

    vm.runInContext(`
        isRecording = true;
        audioChunks = ['chunk1'];
        activeU = { email: 'test@test.com', apiKey: 'valid-api-key', xp: 10, name: 'Test' };
    `, context);

    const isRecordingResult = await vm.runInContext(`
        (async () => {
            await processUserAudio();
            return isRecording;
        })()
    `, context);

    assert.strictEqual(isRecordingResult, false);
    assert.ok(elements.micStatus.innerText.includes('Erro na análise: Mock Analysis Error'));
    assert.ok(callLogs.includes('add class hidden to resultArea'));
});
