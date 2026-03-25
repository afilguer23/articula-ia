import { describe, it, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert';

process.env.FIREBASE_SERVICE_ACCOUNT = JSON.stringify({
    project_id: "test-project",
    client_email: "test@example.com",
    private_key: "mock-key"
});

describe('analyze-speech endpoint', () => {
    let mockReq;
    let mockRes;
    let mockDbGet;
    let handler;

    beforeEach(async () => {
        mockRes = {
            setHeader: mock.fn(),
            json: mock.fn(),
            end: mock.fn(),
        };
        mockRes.status = mock.fn(() => mockRes);

        global.fetch = mock.fn();

        // Let's not mock console.error tightly by length, let's just spy on it to avoid output noise and assert it was called.
        mock.method(console, 'error', () => {});

        mockDbGet = mock.fn(async () => ({
            exists: true,
            data: () => ({ apiKey: 'valid-api-key-that-is-at-least-20-chars' })
        }));
        const mockDbDoc = mock.fn(() => ({ get: mockDbGet }));
        const mockDbCollection = mock.fn(() => ({ doc: mockDbDoc }));

        mock.module('firebase-admin/app', {
            namedExports: {
                initializeApp: mock.fn(() => ({})),
                cert: mock.fn(() => ({}))
            }
        });

        mock.module('firebase-admin/firestore', {
            namedExports: {
                getFirestore: mock.fn(() => ({
                    collection: mockDbCollection
                }))
            }
        });

        const module = await import('../api/analyze-speech.js');
        handler = module.default;
    });

    afterEach(() => {
        mock.restoreAll();
    });

    it('should return fallback object when Gemini returns malformed JSON', async () => {
        // Arrange
        mockReq = {
            method: 'POST',
            body: {
                userId: 'test-user-id',
                audioBase64: 'fake-audio-base64-data',
                targetText: 'test text'
            }
        };

        const malformedJsonString = '{"score": 90, "feedback": "good"'; // Missing closing brace

        global.fetch.mock.mockImplementationOnce(async () => ({
            ok: true,
            json: async () => ({
                candidates: [
                    {
                        content: {
                            parts: [
                                {
                                    text: `\`\`\`json\n${malformedJsonString}\n\`\`\``
                                }
                            ]
                        }
                    }
                ]
            })
        }));

        // Reset the call count to clear any calls made during module evaluation
        mockDbGet.mock.resetCalls();
        global.fetch.mock.resetCalls();

        // Act
        await handler(mockReq, mockRes);

        // Assert
        assert.strictEqual(mockDbGet.mock.calls.length, 1, 'Firestore get() should be called once');
        assert.strictEqual(global.fetch.mock.calls.length, 1, 'fetch() should be called once');

        assert.strictEqual(mockRes.status.mock.calls.length, 1, 'res.status() should be called once');
        assert.strictEqual(mockRes.status.mock.calls[0].arguments[0], 200, 'res.status() should be 200');

        assert.strictEqual(mockRes.json.mock.calls.length, 1, 'res.json() should be called once');
        assert.deepStrictEqual(mockRes.json.mock.calls[0].arguments[0], {
            score: 0,
            feedback: "Análise falhou (JSON inválido da IA). Tente novamente."
        }, 'res.json() should return fallback object');

        // We know it console.errors the error and the string, so we just check it was called.
        // It might be called multiple times if the global environment does something else, but we mainly care that it logged the error.
        assert.ok(console.error.mock.calls.length >= 1, 'console.error should be called');

        // Find the specific call logging the invalid JSON
        const loggedInvalidJson = console.error.mock.calls.some(call =>
            call.arguments[0] === 'JSON inválido da IA:' &&
            call.arguments[1] === `\`\`\`json\n${malformedJsonString}\n\`\`\``
        );
        assert.ok(loggedInvalidJson, 'Should log the invalid JSON string');
    });
});
