import { jest } from '@jest/globals';

// Mock env variables BEFORE imports
process.env.FIREBASE_SERVICE_ACCOUNT = JSON.stringify({
    project_id: "test-project",
    client_email: "test@test-project.iam.gserviceaccount.com",
    private_key: "-----BEGIN PRIVATE KEY-----\nMOCK_PRIVATE_KEY_FOR_TESTING\n-----END PRIVATE KEY-----\n"
});

const mockApp = {};
const mockFirestore = {
    collection: jest.fn(() => mockFirestore),
    doc: jest.fn(() => mockFirestore),
    get: jest.fn()
};

jest.unstable_mockModule('firebase-admin/app', () => ({
    initializeApp: jest.fn(() => mockApp),
    cert: jest.fn(() => ({}))
}));

jest.unstable_mockModule('firebase-admin/firestore', () => ({
    getFirestore: jest.fn(() => mockFirestore)
}));

const { default: handler } = await import('../api/generate-text.js');

describe('generate-text API', () => {

    // Helper to create mock Request/Response
    const createMocks = (method = 'POST', body = {}) => {
        const req = {
            method,
            body
        };
        const res = {
            _headers: {},
            _status: 200,
            _json: null,
            _ended: false,
            setHeader(key, value) {
                this._headers[key] = value;
            },
            status(code) {
                this._status = code;
                return this;
            },
            json(data) {
                this._json = data;
                return this;
            },
            end() {
                this._ended = true;
                return this;
            }
        };
        return { req, res };
    };

    afterEach(() => {
        jest.restoreAllMocks();
    });

    test('handles OPTIONS request', async () => {
        const { req, res } = createMocks('OPTIONS');
        await handler(req, res);

        expect(res._status).toBe(200);
        expect(res._ended).toBe(true);
        expect(res._headers['Access-Control-Allow-Origin']).toBe('*');
    });

    test('rejects non-POST/OPTIONS methods', async () => {
        const { req, res } = createMocks('GET');
        await handler(req, res);

        expect(res._status).toBe(405);
        expect(res._json).toEqual({ error: 'Método não permitido' });
    });

    test('returns 400 if userId is missing', async () => {
        const { req, res } = createMocks('POST', {});
        await handler(req, res);

        expect(res._status).toBe(400);
        expect(res._json).toEqual({ error: 'userId é obrigatório' });
    });

    test('returns 404 if user is not found', async () => {
        const { req, res } = createMocks('POST', { userId: 'nonexistent' });

        mockFirestore.get.mockImplementationOnce(async () => ({
            exists: false
        }));

        await handler(req, res);

        expect(res._status).toBe(404);
        expect(res._json).toEqual({ error: 'Usuário não encontrado' });
    });

    test('returns 400 if user has invalid apiKey', async () => {
        const { req, res } = createMocks('POST', { userId: 'user1' });

        mockFirestore.get.mockImplementationOnce(async () => ({
            exists: true,
            data: () => ({ apiKey: 'short' })
        }));

        await handler(req, res);

        expect(res._status).toBe(400);
        expect(res._json).toEqual({ error: 'Chave API inválida' });
    });

    test('returns 500 if Gemini API fails', async () => {
        const { req, res } = createMocks('POST', { userId: 'user1' });

        mockFirestore.get.mockImplementationOnce(async () => ({
            exists: true,
            data: () => ({ apiKey: 'valid_api_key_with_sufficient_length' })
        }));

        const originalFetch = global.fetch;
        global.fetch = jest.fn(async () => ({
            ok: false,
            status: 403,
            json: async () => ({ error: { message: 'Forbidden' } })
        }));

        try {
            await handler(req, res);

            expect(res._status).toBe(403);
            expect(res._json).toEqual({ error: 'Forbidden' });
        } finally {
            global.fetch = originalFetch;
        }
    });

    test('returns generated texts on success (sentence mode)', async () => {
        const { req, res } = createMocks('POST', { userId: 'user1', mode: 'sentence' });

        mockFirestore.get.mockImplementationOnce(async () => ({
            exists: true,
            data: () => ({ apiKey: 'valid_api_key_with_sufficient_length' })
        }));

        const originalFetch = global.fetch;
        let interceptedBody;
        global.fetch = jest.fn(async (url, options) => {
            interceptedBody = JSON.parse(options.body);
            return {
                ok: true,
                json: async () => ({
                    candidates: [{
                        content: {
                            parts: [{
                                text: "* A bola é azul.\nO gato mia.\n\n"
                            }]
                        }
                    }]
                })
            };
        });

        try {
            await handler(req, res);

            expect(res._status).toBe(200);
            expect(res._json.texts).toEqual([' A bola é azul.', 'O gato mia.']);

            // Check if prompt was assembled correctly
            const expectedPromptSnippet = "frases simples para criança 5 anos";
            expect(interceptedBody.contents[0].parts[0].text).toContain(expectedPromptSnippet);
        } finally {
            global.fetch = originalFetch;
        }
    });

    test('returns generated texts on success (word mode)', async () => {
        const { req, res } = createMocks('POST', { userId: 'user1', mode: 'word', quantity: 2, age: 6 });

        mockFirestore.get.mockImplementationOnce(async () => ({
            exists: true,
            data: () => ({ apiKey: 'valid_api_key_with_sufficient_length' })
        }));

        const originalFetch = global.fetch;
        let interceptedBody;
        global.fetch = jest.fn(async (url, options) => {
            interceptedBody = JSON.parse(options.body);
            return {
                ok: true,
                json: async () => ({
                    candidates: [{
                        content: {
                            parts: [{
                                text: "Bola\nGato"
                            }]
                        }
                    }]
                })
            };
        });

        try {
            await handler(req, res);

            expect(res._status).toBe(200);
            expect(res._json.texts).toEqual(['Bola', 'Gato']);

            // Check if prompt was assembled correctly
            const expectedPromptSnippet = "Gere 2 palavras comuns criança 6 anos.";
            expect(interceptedBody.contents[0].parts[0].text).toContain(expectedPromptSnippet);
        } finally {
            global.fetch = originalFetch;
        }
    });

    test('returns generated texts on success (phoneme mode)', async () => {
        const { req, res } = createMocks('POST', { userId: 'user1', mode: 'phoneme', phoneme: 'R', quantity: 2, age: 7 });

        mockFirestore.get.mockImplementationOnce(async () => ({
            exists: true,
            data: () => ({ apiKey: 'valid_api_key_with_sufficient_length' })
        }));

        const originalFetch = global.fetch;
        let interceptedBody;
        global.fetch = jest.fn(async (url, options) => {
            interceptedBody = JSON.parse(options.body);
            return {
                ok: true,
                json: async () => ({
                    candidates: [{
                        content: {
                            parts: [{
                                text: "Rato\nRoda"
                            }]
                        }
                    }]
                })
            };
        });

        try {
            await handler(req, res);

            expect(res._status).toBe(200);
            expect(res._json.texts).toEqual(['Rato', 'Roda']);

            // Check if prompt was assembled correctly
            const expectedPromptSnippet = "Gere 2 palavras com fonema 'R' para criança 7 anos.";
            expect(interceptedBody.contents[0].parts[0].text).toContain(expectedPromptSnippet);
        } finally {
            global.fetch = originalFetch;
        }
    });

    test('handles unexpected errors gracefully', async () => {
        const { req, res } = createMocks('POST', { userId: 'user1' });

        mockFirestore.get.mockImplementationOnce(() => {
            throw new Error('Database down');
        });

        await handler(req, res);

        expect(res._status).toBe(500);
        expect(res._json).toEqual({
            error: 'Erro interno do servidor',
            details: 'Database down'
        });
    });
});