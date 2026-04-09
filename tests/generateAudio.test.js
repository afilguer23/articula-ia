import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

// Helper to get current directory in ESM
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Read app.js and extract generateAudio function
const appJsPath = path.join(__dirname, '../app.js');
const appJsCode = fs.readFileSync(appJsPath, 'utf8');

// Use regex to extract generateAudio (needed by test)
const generateAudioMatch = appJsCode.match(/(async function generateAudio\(text, voice\) \{[\s\S]*?^\})/m);
const generateAudioCode = generateAudioMatch ? generateAudioMatch[1] : '';

test('generateAudio error handling', async (t) => {
    await t.test('should throw error when activeU.email is missing', async () => {
        const sandbox = {
            activeU: {},
            VERCEL_API_URL: 'http://localhost:3000',
            fetch: async () => ({}),
            base64ToBlob: () => ({}),
            URL: { createObjectURL: () => '' },
            console: { error: () => {} }
        };
        vm.createContext(sandbox);

        const code = `
            ${generateAudioCode}
            (async () => {
                try {
                    await generateAudio("test text", "test voice");
                    throw new Error("Did not throw");
                } catch (e) {
                    return e;
                }
            })()
        `;

        const result = await vm.runInContext(code, sandbox);
        assert.strictEqual(result.message, "Usuário não autenticado");
    });

    await t.test('should catch and rethrow fetch errors with formatted message', async () => {
        let loggedError;
        const fetchError = new Error("Network connection failed");

        const sandbox = {
            activeU: { email: 'test@example.com' },
            VERCEL_API_URL: 'http://localhost:3000',
            fetch: async () => { throw fetchError; },
            base64ToBlob: () => ({}),
            URL: { createObjectURL: () => '' },
            console: {
                error: (msg, err) => { loggedError = { msg, err }; }
            }
        };
        vm.createContext(sandbox);

        const code = `
            ${generateAudioCode}
            (async () => {
                try {
                    await generateAudio("test text", "test voice");
                    throw new Error("Did not throw");
                } catch (e) {
                    return e;
                }
            })()
        `;

        const result = await vm.runInContext(code, sandbox);

        assert.strictEqual(result.message, "Falha na API TTS: Network connection failed");
        assert.ok(loggedError, "console.error should have been called");
        assert.strictEqual(loggedError.msg, "Erro na geração de áudio (TTS):");
        assert.strictEqual(loggedError.err, fetchError);
    });

    await t.test('should catch API error responses when success is false', async () => {
        const sandbox = {
            activeU: { email: 'test@example.com' },
            VERCEL_API_URL: 'http://localhost:3000',
            fetch: async () => ({
                json: async () => ({ success: false, error: "API Rate Limit Exceeded" })
            }),
            base64ToBlob: () => ({}),
            URL: { createObjectURL: () => '' },
            console: { error: () => {} }
        };
        vm.createContext(sandbox);

        const code = `
            ${generateAudioCode}
            (async () => {
                try {
                    await generateAudio("test text", "test voice");
                    throw new Error("Did not throw");
                } catch (e) {
                    return e;
                }
            })()
        `;

        const result = await vm.runInContext(code, sandbox);
        assert.strictEqual(result.message, "Falha na API TTS: API Rate Limit Exceeded");
    });

    await t.test('should fallback to default error message if e.message is unavailable', async () => {
        const sandbox = {
            activeU: { email: 'test@example.com' },
            VERCEL_API_URL: 'http://localhost:3000',
            fetch: async () => { throw "String error without message property"; },
            base64ToBlob: () => ({}),
            URL: { createObjectURL: () => '' },
            console: { error: () => {} }
        };
        vm.createContext(sandbox);

        const code = `
            ${generateAudioCode}
            (async () => {
                try {
                    await generateAudio("test text", "test voice");
                    throw new Error("Did not throw");
                } catch (e) {
                    return e;
                }
            })()
        `;

        const result = await vm.runInContext(code, sandbox);
        assert.strictEqual(result.message, "Falha na API TTS: Erro desconhecido.");
    });

    await t.test('should successfully generate audio blob url', async () => {
        const sandbox = {
            activeU: { email: 'test@example.com' },
            VERCEL_API_URL: 'http://localhost:3000',
            fetch: async () => ({
                json: async () => ({ success: true, audio: "YmFzZTY0" }) // "base64" encoded
            }),
            base64ToBlob: (base64, mimeType) => ({ base64, mimeType }),
            URL: { createObjectURL: (blob) => `blob:${blob.base64}` },
            console: { error: () => {} }
        };
        vm.createContext(sandbox);

        const code = `
            ${generateAudioCode}
            (async () => {
                return await generateAudio("test text", "test voice");
            })()
        `;

        const result = await vm.runInContext(code, sandbox);
        assert.strictEqual(result, "blob:YmFzZTY0");
    });
});
