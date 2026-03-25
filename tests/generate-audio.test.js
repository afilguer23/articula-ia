import { test, mock, describe, it, beforeEach } from 'node:test';
import assert from 'node:assert';

// Mock process.env.FIREBASE_SERVICE_ACCOUNT before importing the handler
process.env.FIREBASE_SERVICE_ACCOUNT = JSON.stringify({ project_id: 'test-project' });

// Create mock objects for Firebase
const getMock = mock.fn();
const docMock = mock.fn(() => ({ get: getMock }));
const collectionMock = mock.fn(() => ({ doc: docMock }));

const dbMock = {
    collection: collectionMock
};

// Mock firebase-admin/app
mock.module('firebase-admin/app', {
    namedExports: {
        initializeApp: mock.fn(() => ({})),
        cert: mock.fn(() => ({}))
    }
});

// Mock firebase-admin/firestore
mock.module('firebase-admin/firestore', {
    namedExports: {
        getFirestore: mock.fn(() => dbMock)
    }
});

// Import the handler *after* setting up mocks
let handler;

describe('generate-audio API handler', async () => {
    beforeEach(async () => {
        // Reset mocks before each test
        getMock.mock.resetCalls();
        docMock.mock.resetCalls();
        collectionMock.mock.resetCalls();

        // Import handler dynamically if not already imported
        if (!handler) {
            const module = await import('../api/generate-audio.js');
            handler = module.default;
        }
    });

    const createMockResponse = () => {
        const res = {
            headers: {},
            statusCode: 200,
            body: null,
            setHeader: mock.fn((name, value) => { res.headers[name] = value; }),
            status: mock.fn((code) => { res.statusCode = code; return res; }),
            json: mock.fn((data) => { res.body = data; return res; }),
            end: mock.fn(() => res)
        };
        return res;
    };

    it('should return 200 for OPTIONS request with CORS headers', async () => {
        const req = { method: 'OPTIONS' };
        const res = createMockResponse();

        await handler(req, res);

        assert.strictEqual(res.statusCode, 200);
        assert.strictEqual(res.headers['Access-Control-Allow-Origin'], '*');
        assert.strictEqual(res.headers['Access-Control-Allow-Methods'], 'POST, OPTIONS');
        assert.strictEqual(res.end.mock.calls.length, 1);
    });

    it('should return 405 for methods other than POST or OPTIONS', async () => {
        const req = { method: 'GET' };
        const res = createMockResponse();

        await handler(req, res);

        assert.strictEqual(res.statusCode, 405);
        assert.deepStrictEqual(res.body, { error: 'Método não permitido' });
    });

    it('should return 400 if userId or text is missing', async () => {
        const req1 = { method: 'POST', body: { userId: '123' } }; // missing text
        const res1 = createMockResponse();

        await handler(req1, res1);

        assert.strictEqual(res1.statusCode, 400);
        assert.deepStrictEqual(res1.body, { error: 'userId e text são obrigatórios' });

        const req2 = { method: 'POST', body: { text: 'hello' } }; // missing userId
        const res2 = createMockResponse();

        await handler(req2, res2);

        assert.strictEqual(res2.statusCode, 400);
        assert.deepStrictEqual(res2.body, { error: 'userId e text são obrigatórios' });
    });

    it('should return 404 if user is not found in Firestore', async () => {
        const req = { method: 'POST', body: { userId: 'nonexistent', text: 'hello' } };
        const res = createMockResponse();

        // Mock getMock to return a doc that doesn't exist
        getMock.mock.mockImplementationOnce(() => Promise.resolve({ exists: false }));

        await handler(req, res);

        assert.strictEqual(collectionMock.mock.calls[0].arguments[0], 'artifacts/fonoaudiologo-33594/public/data/profiles_v2');
        assert.strictEqual(docMock.mock.calls[0].arguments[0], 'nonexistent');
        assert.strictEqual(res.statusCode, 404);
        assert.deepStrictEqual(res.body, { error: 'Usuário não encontrado' });
    });

    it('should return 400 if user has an invalid API key', async () => {
        const req = { method: 'POST', body: { userId: 'user1', text: 'hello' } };
        const res = createMockResponse();

        getMock.mock.mockImplementationOnce(() => Promise.resolve({
            exists: true,
            data: () => ({ apiKey: 'short' }) // Invalid API key length < 20
        }));

        await handler(req, res);

        assert.strictEqual(res.statusCode, 400);
        assert.deepStrictEqual(res.body, { error: 'Chave API inválida' });
    });

    it('should handle Gemini API error (e.g. 500)', async () => {
        const req = { method: 'POST', body: { userId: 'user1', text: 'hello' } };
        const res = createMockResponse();

        getMock.mock.mockImplementationOnce(() => Promise.resolve({
            exists: true,
            data: () => ({ apiKey: 'valid-api-key-with-enough-length-12345678' })
        }));

        // Mock global fetch to return an error response
        const fetchMock = mock.method(global, 'fetch', async () => {
            return {
                ok: false,
                status: 502,
                json: async () => ({ error: { message: 'Bad Gateway' } })
            };
        });

        await handler(req, res);

        assert.strictEqual(fetchMock.mock.calls.length, 1);
        assert.strictEqual(res.statusCode, 502);
        assert.deepStrictEqual(res.body, { error: 'Bad Gateway' });
    });

    it('should return 500 if the generated audio is empty (no base64)', async () => {
        const req = { method: 'POST', body: { userId: 'user1', text: 'hello' } };
        const res = createMockResponse();

        getMock.mock.mockImplementationOnce(() => Promise.resolve({
            exists: true,
            data: () => ({ apiKey: 'valid-api-key-with-enough-length-12345678' })
        }));

        const fetchMock = mock.method(global, 'fetch', async () => {
            return {
                ok: true,
                json: async () => ({
                    candidates: [{ content: { parts: [{ inlineData: null }] } }] // Missing data
                })
            };
        });

        await handler(req, res);

        assert.strictEqual(res.statusCode, 500);
        assert.deepStrictEqual(res.body, { error: 'Falha ao gerar áudio' });
    });

    it('should return 200 and base64 audioURL on success', async () => {
        const req = { method: 'POST', body: { userId: 'user1', text: 'hello' } };
        const res = createMockResponse();

        getMock.mock.mockImplementationOnce(() => Promise.resolve({
            exists: true,
            data: () => ({ apiKey: 'valid-api-key-with-enough-length-12345678' })
        }));

        // Create dummy base64 PCM 16-bit audio data
        // Let's mock a very short PCM16 buffer: just a few bytes
        const dummyPcm = Buffer.alloc(4); // 2 samples
        const dummyB64 = dummyPcm.toString('base64');

        const fetchMock = mock.method(global, 'fetch', async () => {
            return {
                ok: true,
                json: async () => ({
                    candidates: [{ content: { parts: [{ inlineData: { data: dummyB64 } }] } }]
                })
            };
        });

        await handler(req, res);

        assert.strictEqual(res.statusCode, 200);

        // Ensure that the response contains audioUrl which starts with 'data:audio/wav;base64,'
        assert.ok(res.body.audioUrl.startsWith('data:audio/wav;base64,'));
    });

    it('should return 500 on unexpected server error (exception)', async () => {
        const req = { method: 'POST', body: { userId: 'user1', text: 'hello' } };
        const res = createMockResponse();

        // Make Firestore get throw an error
        getMock.mock.mockImplementationOnce(() => Promise.reject(new Error('Firestore error')));

        await handler(req, res);

        assert.strictEqual(res.statusCode, 500);
        assert.strictEqual(res.body.error, 'Erro interno do servidor');
        assert.strictEqual(res.body.details, 'Firestore error');
    });
});
