import { test } from 'node:test';
import assert from 'node:assert';
import crypto from 'node:crypto';

// Provide a valid structure for the mocked service account so firebase-admin initializes
const { privateKey } = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: {
    type: 'pkcs8',
    format: 'pem'
  }
});

process.env.FIREBASE_SERVICE_ACCOUNT = JSON.stringify({
  project_id: 'test',
  private_key: privateKey,
  client_email: 'test@test.iam.gserviceaccount.com'
});

const handler = (await import('../../api/generate-audio.js')).default;

test('generate-audio handler returns 500 on unexpected error', async () => {
  const req = {
    method: 'POST',
    get body() {
      // Simulate an error occurring when trying to read the body properties
      throw new Error('Simulated internal error');
    }
  };

  let statusCode = 0;
  let responseData = null;

  const res = {
    setHeader: () => {},
    status: (code) => {
      statusCode = code;
      return res;
    },
    json: (data) => {
      responseData = data;
    }
  };

  await handler(req, res);

  assert.strictEqual(statusCode, 500);
  assert.strictEqual(responseData.error, 'Erro interno do servidor');
  assert.strictEqual(responseData.details, 'Simulated internal error');
});
