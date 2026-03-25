import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Read app.js
const appJsCode = fs.readFileSync(path.join(__dirname, '../app.js'), 'utf8');

// Extract base64ToBlob and generateAudio using regex
const base64ToBlobMatch = appJsCode.match(/const base64ToBlob = [\s\S]*?;\n};/);
const generateAudioMatch = appJsCode.match(/async function generateAudio\([\s\S]*?^}/m);

if (!base64ToBlobMatch || !generateAudioMatch) {
    throw new Error("Could not extract functions from app.js");
}

const functionsCode = `
${base64ToBlobMatch[0]}
${generateAudioMatch[0]}
`;

// Helper to run tests in an isolated VM context
function setupTestContext(globals = {}) {
    const context = vm.createContext({
        URL: { createObjectURL: () => 'blob:test-url' },
        Blob: class Blob {
            constructor(parts, options) {
                this.parts = parts;
                this.options = options;
            }
        },
        atob: (str) => Buffer.from(str, 'base64').toString('binary'),
        Uint8Array: Uint8Array,
        Array: Array,
        console: console,
        Error: Error,
        VERCEL_API_URL: 'https://test-api.vercel.app/api',
        ...globals
    });

    vm.runInContext(functionsCode, context);
    return context;
}

test('generateAudio function', async (t) => {

    await t.test('throws error if user is not authenticated', async () => {
        const context = setupTestContext({
            activeU: null // No active user
        });

        await assert.rejects(
            async () => await context.generateAudio('test text', 'Voice1'),
            { message: 'Usuário não autenticado' }
        );
    });

    await t.test('throws error if email is missing in activeU', async () => {
        const context = setupTestContext({
            activeU: { name: 'Test' } // Missing email
        });

        await assert.rejects(
            async () => await context.generateAudio('test text', 'Voice1'),
            { message: 'Usuário não autenticado' }
        );
    });

    await t.test('returns blob URL on successful TTS generation', async () => {
        let fetchCalledWith = null;

        const context = setupTestContext({
            activeU: { email: 'test@example.com' },
            fetch: async (url, options) => {
                fetchCalledWith = { url, options };
                return {
                    json: async () => ({
                        success: true,
                        audio: Buffer.from('fake-audio-data').toString('base64')
                    })
                };
            }
        });

        const result = await context.generateAudio('Hello world', 'TestVoice');

        assert.strictEqual(result, 'blob:test-url');
        assert.ok(fetchCalledWith);
        assert.strictEqual(fetchCalledWith.url, 'https://test-api.vercel.app/api/generate-audio');
        assert.strictEqual(fetchCalledWith.options.method, 'POST');

        const body = JSON.parse(fetchCalledWith.options.body);
        assert.deepStrictEqual(body, {
            userId: 'test@example.com',
            text: 'Hello world',
            voice: 'TestVoice'
        });
    });

    await t.test('uses default voice "Kore" if voice is not provided', async () => {
        let fetchCalledWith = null;

        const context = setupTestContext({
            activeU: { email: 'test@example.com' },
            fetch: async (url, options) => {
                fetchCalledWith = { url, options };
                return {
                    json: async () => ({
                        success: true,
                        audio: Buffer.from('fake-audio-data').toString('base64')
                    })
                };
            }
        });

        await context.generateAudio('Hello world');

        const body = JSON.parse(fetchCalledWith.options.body);
        assert.strictEqual(body.voice, 'Kore');
    });

    await t.test('throws error when API returns success: false', async () => {
        const context = setupTestContext({
            activeU: { email: 'test@example.com' },
            fetch: async () => {
                return {
                    json: async () => ({
                        success: false,
                        error: 'Custom API Error message'
                    })
                };
            }
        });

        await assert.rejects(
            async () => await context.generateAudio('test', 'Voice'),
            { message: 'Falha na API TTS: Custom API Error message' }
        );
    });

    await t.test('throws default error when API returns success: false without error message', async () => {
        const context = setupTestContext({
            activeU: { email: 'test@example.com' },
            fetch: async () => {
                return {
                    json: async () => ({
                        success: false
                        // Missing error field
                    })
                };
            }
        });

        await assert.rejects(
            async () => await context.generateAudio('test', 'Voice'),
            { message: 'Falha na API TTS: Falha no TTS' } // Maps to data.error || 'Falha no TTS'
        );
    });

    await t.test('catches and throws fetch network errors', async () => {
        const context = setupTestContext({
            activeU: { email: 'test@example.com' },
            fetch: async () => {
                throw new Error('Network timeout');
            }
        });

        await assert.rejects(
            async () => await context.generateAudio('test', 'Voice'),
            { message: 'Falha na API TTS: Network timeout' }
        );
    });

});
