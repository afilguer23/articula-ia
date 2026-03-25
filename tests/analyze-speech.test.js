import { test, describe, mock, beforeEach } from 'node:test';
import assert from 'node:assert';

process.env.FIREBASE_SERVICE_ACCOUNT = JSON.stringify({ project_id: 'test' });

mock.module('firebase-admin/app', {
    namedExports: {
        initializeApp: mock.fn(),
        cert: mock.fn()
    }
});

const mockGet = mock.fn();
const mockDoc = mock.fn(() => ({ get: mockGet }));
const mockCollection = mock.fn(() => ({ doc: mockDoc }));
const mockDb = { collection: mockCollection };

mock.module('firebase-admin/firestore', {
    namedExports: {
        getFirestore: mock.fn(() => mockDb)
    }
});

const handler = (await import('../api/analyze-speech.js')).default;

describe('analyze-speech API error handling', () => {
    let req, res;

    beforeEach(() => {
        req = {
            method: 'POST',
            body: {
                userId: 'test-user',
                audioBase64: 'base64-audio',
                targetText: 'hello world',
                age: 5
            }
        };

        res = {
            status: mock.fn(() => res),
            json: mock.fn(() => res),
            setHeader: mock.fn(),
            end: mock.fn()
        };

        // Reset mocks
        mockGet.mock.resetCalls();
        globalThis.fetch = mock.fn();
    });

    test('should return 500 when Firestore DB read throws an error', async () => {
        const error = new Error('Firestore Error');
        mockGet.mock.mockImplementationOnce(() => { throw error; });

        await handler(req, res);

        assert.strictEqual(res.status.mock.calls[0].arguments[0], 500);
        assert.deepStrictEqual(res.json.mock.calls[0].arguments[0], {
            error: 'Erro interno do servidor',
            details: 'Firestore Error'
        });
    });

    test('should return 500 when fetch call fails', async () => {
        mockGet.mock.mockImplementationOnce(async () => ({
            exists: true,
            data: () => ({ apiKey: 'valid-api-key-with-more-than-20-chars' })
        }));

        globalThis.fetch.mock.mockImplementationOnce(async () => {
            throw new Error('Fetch failed');
        });

        await handler(req, res);

        assert.strictEqual(res.status.mock.calls[0].arguments[0], 500);
        assert.deepStrictEqual(res.json.mock.calls[0].arguments[0], {
            error: 'Erro interno do servidor',
            details: 'Fetch failed'
        });
    });
});
