import test from 'node:test';
import assert from 'node:assert';
import fs from 'fs';
import vm from 'vm';

// Load CryptoHelper
const code = fs.readFileSync('crypto.js', 'utf8');
const context = vm.createContext({
    crypto: globalThis.crypto,
    btoa: globalThis.btoa,
    atob: globalThis.atob,
    TextEncoder: globalThis.TextEncoder,
    TextDecoder: globalThis.TextDecoder,
    Uint8Array: globalThis.Uint8Array,
    String: globalThis.String,
    console: { error: () => {} }, // suppress expected error logs during tests
    module: { exports: {} }
});
vm.runInContext(code, context);
const CryptoHelper = context.module.exports;

test('CryptoHelper should encrypt plaintext using AES-GCM and base64 encode it', async () => {
    const plaintext = 'test-api-key-12345';
    const email = 'user@example.com';

    const encrypted = await CryptoHelper.encrypt(plaintext, email);

    // Encrypted string should not be plaintext
    assert.notStrictEqual(encrypted, plaintext);

    // It should be a string (base64)
    assert.strictEqual(typeof encrypted, 'string');

    // It should be valid Base64 and the length should be enough for IV (12 bytes) + auth tag (16 bytes) + plaintext
    const decoded = atob(encrypted);
    assert.ok(decoded.length > 12 + 16, 'Encrypted output is too short to be valid AES-GCM');

    // It should decrypt back to plaintext
    const decrypted = await CryptoHelper.decrypt(encrypted, email);
    assert.strictEqual(decrypted, plaintext, 'Decrypted text should match original plaintext');
});

test('CryptoHelper encrypt should generate different ciphertexts for the same input due to random IV', async () => {
    const plaintext = 'another-secret-value';
    const email = 'test@example.com';

    const encrypted1 = await CryptoHelper.encrypt(plaintext, email);
    const encrypted2 = await CryptoHelper.encrypt(plaintext, email);

    assert.notStrictEqual(encrypted1, encrypted2, 'Successive encryptions should have different IVs and produce different ciphertexts');

    // Both should still decrypt to the same plaintext
    const decrypted1 = await CryptoHelper.decrypt(encrypted1, email);
    const decrypted2 = await CryptoHelper.decrypt(encrypted2, email);

    assert.strictEqual(decrypted1, plaintext);
    assert.strictEqual(decrypted2, plaintext);
});

test('CryptoHelper decrypt should fail with a different userEmail', async () => {
    const plaintext = 'secret-stuff';
    const email1 = 'user1@example.com';
    const email2 = 'user2@example.com';

    const encrypted = await CryptoHelper.encrypt(plaintext, email1);

    // Decrypting with wrong email should throw an error
    await assert.rejects(
        async () => {
            await CryptoHelper.decrypt(encrypted, email2);
        },
        (err) => {
            assert.strictEqual(err.message, 'Falha na descriptografia. Chave pode estar corrompida.');
            return true;
        }
    );
});

test('CryptoHelper isEncrypted should identify valid encrypted strings', async () => {
    const plaintext = 'secret-api-key';
    const email = 'user@example.com';

    const encrypted = await CryptoHelper.encrypt(plaintext, email);
    assert.strictEqual(CryptoHelper.isEncrypted(encrypted), true);
});

test('CryptoHelper isEncrypted should return false for invalid inputs', () => {
    assert.strictEqual(CryptoHelper.isEncrypted(null), false);
    assert.strictEqual(CryptoHelper.isEncrypted(undefined), false);
    assert.strictEqual(CryptoHelper.isEncrypted(123), false);
    assert.strictEqual(CryptoHelper.isEncrypted(''), false);
    assert.strictEqual(CryptoHelper.isEncrypted('not-base64-at-all!!'), false);

    // valid base64 but too short (less than 13 bytes after decode)
    const shortBase64 = btoa('short123456');
    assert.strictEqual(CryptoHelper.isEncrypted(shortBase64), false);
});
