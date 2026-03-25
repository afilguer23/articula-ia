import { test, describe, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert';
import esmock from 'esmock';

describe('analyze-speech endpoint', () => {
    let handler;

    // Mock implementations
    let mockGet;
    let mockDoc;
    let mockCollection;

    beforeEach(async () => {
        // Setup env var
        process.env.FIREBASE_SERVICE_ACCOUNT = JSON.stringify({ project_id: 'test' });

        // Reset mocks
        mockGet = mock.fn(async () => ({ exists: true, data: () => ({ apiKey: 'valid-api-key-1234567890' }) }));
        mockDoc = mock.fn(() => ({ get: mockGet }));
        mockCollection = mock.fn(() => ({ doc: mockDoc }));

        // Mock fetch
        mock.method(global, 'fetch', async () => {
            return {
                ok: true,
                status: 200,
                json: async () => ({
                    candidates: [{
                        content: {
                            parts: [{
                                text: '```json\n{"score": 85, "feedback": "Bom trabalho!"}\n```'
                            }]
                        }
                    }]
                })
            };
        });

        // Use esmock to load handler with mocked firebase
        handler = await esmock('../api/analyze-speech.js', {
            'firebase-admin/app': {
                initializeApp: mock.fn(),
                cert: mock.fn(() => ({}))
            },
            'firebase-admin/firestore': {
                getFirestore: mock.fn(() => ({
                    collection: mockCollection
                }))
            }
        });
    });

    afterEach(() => {
        mock.restoreAll();
        delete process.env.FIREBASE_SERVICE_ACCOUNT;
    });

    function createMockRes() {
        const res = {
            headers: {},
            statusCode: null,
            body: null,
            setHeader: mock.fn(function(key, value) { this.headers[key] = value; }),
            status: mock.fn(function(code) { this.statusCode = code; return this; }),
            json: mock.fn(function(data) { this.body = data; return this; }),
            end: mock.fn(function() { return this; })
        };
        return res;
    }

    test('OPTIONS request returns 200 and CORS headers', async () => {
        const req = { method: 'OPTIONS' };
        const res = createMockRes();

        await handler(req, res);

        assert.strictEqual(res.statusCode, 200);
        assert.strictEqual(res.headers['Access-Control-Allow-Origin'], '*');
        assert.strictEqual(res.headers['Access-Control-Allow-Methods'], 'POST, OPTIONS');
        assert.strictEqual(res.headers['Access-Control-Allow-Headers'], 'Content-Type');
        assert.strictEqual(res.end.mock.calls.length, 1);
    });

    test('Non-POST request returns 405', async () => {
        const req = { method: 'GET' };
        const res = createMockRes();

        await handler(req, res);

        assert.strictEqual(res.statusCode, 405);
        assert.deepStrictEqual(res.body, { error: 'Método não permitido' });
    });

    test('Missing input parameters returns 400', async () => {
        const req = { method: 'POST', body: { userId: '123', audioBase64: 'abc' } }; // Missing targetText
        const res = createMockRes();

        await handler(req, res);

        assert.strictEqual(res.statusCode, 400);
        assert.deepStrictEqual(res.body, { error: 'userId, audioBase64 e targetText são obrigatórios' });
    });

    test('User not found in Firestore returns 404', async () => {
        mockGet.mock.mockImplementation(async () => ({ exists: false }));

        const req = { method: 'POST', body: { userId: '123', audioBase64: 'abc', targetText: 'carro' } };
        const res = createMockRes();

        await handler(req, res);

        assert.strictEqual(res.statusCode, 404);
        assert.deepStrictEqual(res.body, { error: 'Usuário não encontrado' });
    });

    test('Invalid API key returns 400', async () => {
        mockGet.mock.mockImplementation(async () => ({ exists: true, data: () => ({ apiKey: 'short' }) }));

        const req = { method: 'POST', body: { userId: '123', audioBase64: 'abc', targetText: 'carro' } };
        const res = createMockRes();

        await handler(req, res);

        assert.strictEqual(res.statusCode, 400);
        assert.deepStrictEqual(res.body, { error: 'Chave API inválida' });
    });

    test('Gemini API error returns correct status and message', async () => {
        mock.method(global, 'fetch', async () => {
            return {
                ok: false,
                status: 403,
                json: async () => ({
                    error: { message: 'Forbidden' }
                })
            };
        });

        const req = { method: 'POST', body: { userId: '123', audioBase64: 'abc', targetText: 'carro' } };
        const res = createMockRes();

        await handler(req, res);

        assert.strictEqual(res.statusCode, 403);
        assert.deepStrictEqual(res.body, { error: 'Forbidden' });
    });

    test('Gemini invalid JSON handled gracefully', async () => {
        mock.method(global, 'fetch', async () => {
            return {
                ok: true,
                status: 200,
                json: async () => ({
                    candidates: [{
                        content: {
                            parts: [{
                                text: 'invalid json'
                            }]
                        }
                    }]
                })
            };
        });

        const req = { method: 'POST', body: { userId: '123', audioBase64: 'abc', targetText: 'carro' } };
        const res = createMockRes();

        await handler(req, res);

        assert.strictEqual(res.statusCode, 200);
        assert.strictEqual(res.body.score, 0);
        assert.strictEqual(res.body.feedback, 'Análise falhou (JSON inválido da IA). Tente novamente.');
    });

    test('Successful analysis returns score and feedback', async () => {
        const req = { method: 'POST', body: { userId: '123', audioBase64: 'abc', targetText: 'carro' } };
        const res = createMockRes();

        await handler(req, res);

        assert.strictEqual(res.statusCode, 200);
        assert.deepStrictEqual(res.body, { score: 85, feedback: 'Bom trabalho!' });
    });
});
