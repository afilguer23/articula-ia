import test from 'node:test';
import assert from 'node:assert';
import { webcrypto } from 'node:crypto';

// Polyfill global crypto for Node.js environment
if (typeof globalThis.crypto === 'undefined') {
    globalThis.crypto = webcrypto;
}

import CryptoHelper from '../crypto.js';

test('CryptoHelper', async (t) => {
    await t.test('encrypt and decrypt work correctly', async () => {
        const plaintext = 'test-secret-key';
        const userEmail = 'user@example.com';

        const encrypted = await CryptoHelper.encrypt(plaintext, userEmail);
        assert.notStrictEqual(encrypted, plaintext);
        assert.ok(CryptoHelper.isEncrypted(encrypted));

        const decrypted = await CryptoHelper.decrypt(encrypted, userEmail);
        assert.strictEqual(decrypted, plaintext);
    });

    await t.test('decrypt handles invalid base64 gracefully', async () => {
        const invalidBase64 = 'not-a-valid-base64-string-@#$%';

        try {
            await CryptoHelper.decrypt(invalidBase64, 'user@example.com');
            assert.fail('Should have thrown an error');
        } catch (e) {
            assert.strictEqual(e.message, 'Falha na descriptografia. Chave pode estar corrompida.');
        }
    });

    await t.test('decrypt handles tampered or incorrect ciphertext gracefully', async () => {
        // A valid base64 string, but invalid ciphertext length
        const invalidData = btoa('1234567890123456'); // 16 bytes

        try {
            await CryptoHelper.decrypt(invalidData, 'user@example.com');
            assert.fail('Should have thrown an error');
        } catch (e) {
            assert.strictEqual(e.message, 'Falha na descriptografia. Chave pode estar corrompida.');
        }
    });

    await t.test('decrypt throws error when incorrect email is used', async () => {
        const plaintext = 'secret-data';
        const originalUser = 'user1@example.com';
        const incorrectUser = 'user2@example.com';

        const encrypted = await CryptoHelper.encrypt(plaintext, originalUser);

        try {
            await CryptoHelper.decrypt(encrypted, incorrectUser);
            assert.fail('Should have thrown an error');
        } catch (e) {
            assert.strictEqual(e.message, 'Falha na descriptografia. Chave pode estar corrompida.');
        }
    });
});
