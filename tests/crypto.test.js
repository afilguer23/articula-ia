import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';

// Polyfill Web Crypto for Node.js if needed
if (typeof globalThis.crypto === 'undefined' || !globalThis.crypto.subtle) {
    const nodeCrypto = await import('node:crypto');
    globalThis.crypto = nodeCrypto.webcrypto;
}

// Read and eval the code to get the object, because it's designed to be loaded via <script> tag primarily,
// and it checks `module.exports` but node 18 type: module might make `module` undefined or act differently.
const cryptoCode = fs.readFileSync(new URL('../crypto.js', import.meta.url), 'utf8');
const scriptCtx = { module: { exports: {} } };
const evalCode = `
(function(module) {
    ${cryptoCode}
})(scriptCtx.module);
`;
eval(evalCode);

const CryptoHelper = scriptCtx.module.exports;

test('CryptoHelper.deriveKey', async (t) => {
    await t.test('should generate a valid AES-GCM CryptoKey object', async () => {
        const key = await CryptoHelper.deriveKey('test_password_123');

        assert.ok(key, 'Key should be generated');
        assert.strictEqual(key.type, 'secret', 'Key type should be secret');
        assert.strictEqual(key.algorithm.name, 'AES-GCM', 'Algorithm should be AES-GCM');
        assert.strictEqual(key.algorithm.length, 256, 'Key length should be 256 bits');
        assert.strictEqual(key.extractable, false, 'Key should not be extractable');
        assert.deepStrictEqual(key.usages, ['encrypt', 'decrypt'], 'Key usages should be encrypt and decrypt');
    });

    await t.test('should be deterministic (same password produces same key material)', async () => {
        const password = 'deterministic_password';

        // Derive two keys with the same password
        const key1 = await CryptoHelper.deriveKey(password);
        const key2 = await CryptoHelper.deriveKey(password);

        // Encrypt with key1 and decrypt with key2
        const encoder = new TextEncoder();
        const data = encoder.encode('secret data');
        const iv = new Uint8Array(12); // Use all zeros for testing determinism

        const ciphertext = await crypto.subtle.encrypt(
            { name: 'AES-GCM', iv },
            key1,
            data
        );

        const decrypted = await crypto.subtle.decrypt(
            { name: 'AES-GCM', iv },
            key2,
            ciphertext
        );

        const decoder = new TextDecoder();
        assert.strictEqual(decoder.decode(decrypted), 'secret data', 'Keys should be identical allowing decryption');
    });

    await t.test('should produce different keys for different passwords', async () => {
        const key1 = await CryptoHelper.deriveKey('password_A');
        const key2 = await CryptoHelper.deriveKey('password_B');

        const encoder = new TextEncoder();
        const data = encoder.encode('secret data');
        const iv = new Uint8Array(12);

        const ciphertext = await crypto.subtle.encrypt(
            { name: 'AES-GCM', iv },
            key1,
            data
        );

        // Trying to decrypt with key2 should fail
        await assert.rejects(
            async () => {
                await crypto.subtle.decrypt(
                    { name: 'AES-GCM', iv },
                    key2,
                    ciphertext
                );
            },
            {
                name: 'OperationError'
            },
            'Should throw OperationError when decrypting with wrong key'
        );
    });

    await t.test('should handle empty password string', async () => {
        const key = await CryptoHelper.deriveKey('');

        assert.ok(key, 'Key should be generated even for empty password');
        assert.strictEqual(key.algorithm.name, 'AES-GCM');
        assert.strictEqual(key.algorithm.length, 256);
    });

    await t.test('should handle special characters and emojis in password', async () => {
        const key = await CryptoHelper.deriveKey('p@ssw0rd! 🌟 ñç');

        assert.ok(key, 'Key should be generated for complex passwords');
        assert.strictEqual(key.algorithm.name, 'AES-GCM');
        assert.strictEqual(key.algorithm.length, 256);
    });
});
