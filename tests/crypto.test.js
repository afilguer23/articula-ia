import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Resolve current directory in ESM
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load the exact crypto.js file and evaluate it using vm,
// simulating how it works in a browser or CommonJS, without ESM
const cryptoPath = path.resolve(__dirname, '../crypto.js');
const cryptoCode = fs.readFileSync(cryptoPath, 'utf8');

const sandbox = {
    crypto: globalThis.crypto,
    TextEncoder: globalThis.TextEncoder,
    TextDecoder: globalThis.TextDecoder,
    btoa: globalThis.btoa,
    atob: globalThis.atob,
    Uint8Array: globalThis.Uint8Array,
    String: globalThis.String,
    console: globalThis.console,
    module: { exports: {} }
};

vm.createContext(sandbox);
vm.runInContext(cryptoCode, sandbox);

const CryptoHelper = sandbox.module.exports;

test('CryptoHelper', async (t) => {
    await t.test('encrypt and decrypt should work correctly with valid credentials', async () => {
        const plaintext = 'sk-1234567890abcdef';
        const userEmail = 'test@example.com';

        const encrypted = await CryptoHelper.encrypt(plaintext, userEmail);

        // Assert it's encrypted
        assert.notEqual(encrypted, plaintext);
        assert.ok(CryptoHelper.isEncrypted(encrypted));

        const decrypted = await CryptoHelper.decrypt(encrypted, userEmail);

        assert.equal(decrypted, plaintext);
    });

    await t.test('decrypt should throw an error with incorrect user email', async () => {
        const plaintext = 'sk-1234567890abcdef';
        const userEmail = 'test@example.com';
        const wrongEmail = 'wrong@example.com';

        const encrypted = await CryptoHelper.encrypt(plaintext, userEmail);

        await assert.rejects(
            async () => {
                await CryptoHelper.decrypt(encrypted, wrongEmail);
            },
            {
                name: 'Error',
                message: 'Falha na descriptografia. Chave pode estar corrompida.'
            }
        );
    });

    await t.test('decrypt should throw an error with invalid base64', async () => {
        const invalidBase64 = 'not-base64-!@#$';
        const userEmail = 'test@example.com';

        await assert.rejects(
            async () => {
                await CryptoHelper.decrypt(invalidBase64, userEmail);
            },
            {
                name: 'Error',
                message: 'Falha na descriptografia. Chave pode estar corrompida.'
            }
        );
    });

    await t.test('isEncrypted should return false for invalid or unencrypted strings', () => {
        assert.equal(CryptoHelper.isEncrypted(null), false);
        assert.equal(CryptoHelper.isEncrypted(undefined), false);
        assert.equal(CryptoHelper.isEncrypted(''), false);
        assert.equal(CryptoHelper.isEncrypted('plain text'), false);
        assert.equal(CryptoHelper.isEncrypted('shortb64=='), false);
    });
});
