import test from 'node:test';
import assert from 'node:assert';
import esmock from 'esmock';

test('generate-text API - should return 500 when database throws an error', async () => {
    // Setup mock environment variables required for initialization
    process.env.FIREBASE_SERVICE_ACCOUNT = JSON.stringify({
        project_id: "test-project",
        private_key: "test-key",
        client_email: "test@example.com"
    });

    // We use esmock to mock the firebase-admin imports since the module caches them globally
    const mockDb = {
        collection: (collectionName) => {
            return {
                doc: (docId) => {
                    return {
                        get: async () => {
                            throw new Error('Database connection failed');
                        }
                    }
                }
            }
        }
    };

    const handler = await esmock('../../api/generate-text.js', {
        'firebase-admin/app': {
            initializeApp: () => ({}),
            cert: () => ({})
        },
        'firebase-admin/firestore': {
            getFirestore: () => mockDb
        }
    });

    // Setup request and response mocks
    const req = {
        method: 'POST',
        body: {
            userId: 'test-user-123',
            mode: 'sentence',
            quantity: 3,
            age: 5,
            phoneme: 'r'
        }
    };

    const res = {
        statusCode: 200,
        _headers: {},
        _body: null,
        setHeader(name, value) {
            this._headers[name] = value;
            return this;
        },
        status(code) {
            this.statusCode = code;
            return this;
        },
        json(data) {
            this._body = data;
            return this;
        },
        end() {
            return this;
        }
    };

    // Execute the handler
    const response = await handler.default(req, res);

    // Verify the response
    assert.strictEqual(res.statusCode, 500);
    assert.strictEqual(res._body.error, 'Erro interno do servidor');
    assert.strictEqual(res._body.details, 'Database connection failed');
});
