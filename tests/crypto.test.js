import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';

// Load the browser-focused crypto.js file into a pseudo-CJS context
const __dirname = url.fileURLToPath(new URL('.', import.meta.url));
const cryptoJsCode = fs.readFileSync(path.join(__dirname, '../crypto.js'), 'utf8');

// Use Function to eval the code and extract CryptoHelper
const mockModule = { exports: {} };
const fn = new Function('module', cryptoJsCode + '\nreturn module.exports;');
const CryptoHelper = fn(mockModule);

test('CryptoHelper.isEncrypted', async (t) => {
    await t.test('returns true for valid encrypted string (> 12 bytes decoded)', () => {
        // A valid 13-byte string base64 encoded
        // "abcdefghijklm" in base64 is "YWJjZGVmZ2hpamtsbQ=="
        assert.strictEqual(CryptoHelper.isEncrypted('YWJjZGVmZ2hpamtsbQ=='), true);
    });

    await t.test('returns false for null or undefined', () => {
        assert.strictEqual(CryptoHelper.isEncrypted(null), false);
        assert.strictEqual(CryptoHelper.isEncrypted(undefined), false);
    });

    await t.test('returns false for non-string types', () => {
        assert.strictEqual(CryptoHelper.isEncrypted(123), false);
        assert.strictEqual(CryptoHelper.isEncrypted({}), false);
        assert.strictEqual(CryptoHelper.isEncrypted([]), false);
    });

    await t.test('returns false for invalid base64 string', () => {
        // An invalid base64 string that will throw when atob() is called
        assert.strictEqual(CryptoHelper.isEncrypted('invalid_base64_string!@#$'), false);
        assert.strictEqual(CryptoHelper.isEncrypted('not-base64'), false);
    });

    await t.test('returns false for valid base64 but decoded length <= 12', () => {
        // "123456789012" is 12 bytes -> "MTIzNDU2Nzg5MDEy"
        assert.strictEqual(CryptoHelper.isEncrypted('MTIzNDU2Nzg5MDEy'), false);

        // "abc" is 3 bytes -> "YWJj"
        assert.strictEqual(CryptoHelper.isEncrypted('YWJj'), false);
    });

    await t.test('returns false for empty string', () => {
        assert.strictEqual(CryptoHelper.isEncrypted(''), false);
    });
});
