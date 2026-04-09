import test from 'node:test';
import assert from 'node:assert';
import crypto from 'crypto';

// Setup mock for Firebase before importing the module
const { generateKeyPairSync } = crypto;
const { privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: {
    type: 'spki',
    format: 'pem'
  },
  privateKeyEncoding: {
    type: 'pkcs8',
    format: 'pem'
  }
});
process.env.FIREBASE_SERVICE_ACCOUNT = JSON.stringify({
  projectId: "test",
  clientEmail: "test@test.com",
  privateKey: privateKey
});

const { pcmToWav } = await import('../api/generate-audio.js');

test('pcmToWav function', async (t) => {
  await t.test('creates correct WAV header structure for 24000Hz (default)', () => {
    // Small sample data: 3 samples
    const pcm16Data = new Int16Array([100, -200, 300]);
    const numChannels = 1;
    const bytesPerSample = 2;
    const sampleRate = 24000;

    const buffer = pcmToWav(pcm16Data);

    // Check total buffer length
    assert.strictEqual(buffer.length, 44 + pcm16Data.length * bytesPerSample, 'Buffer length should be 44 + data length in bytes');

    // Check 'RIFF' chunk descriptor
    assert.strictEqual(buffer.toString('utf8', 0, 4), 'RIFF');
    // Chunk size
    assert.strictEqual(buffer.readUInt32LE(4), 36 + pcm16Data.length * bytesPerSample);
    // Format
    assert.strictEqual(buffer.toString('utf8', 8, 12), 'WAVE');

    // Check 'fmt ' sub-chunk
    assert.strictEqual(buffer.toString('utf8', 12, 16), 'fmt ');
    // Subchunk1Size (16 for PCM)
    assert.strictEqual(buffer.readUInt32LE(16), 16);
    // AudioFormat (1 for PCM)
    assert.strictEqual(buffer.readUInt16LE(20), 1);
    // NumChannels
    assert.strictEqual(buffer.readUInt16LE(22), numChannels);
    // SampleRate
    assert.strictEqual(buffer.readUInt32LE(24), sampleRate);
    // ByteRate
    assert.strictEqual(buffer.readUInt32LE(28), sampleRate * numChannels * bytesPerSample);
    // BlockAlign
    assert.strictEqual(buffer.readUInt16LE(32), numChannels * bytesPerSample);
    // BitsPerSample
    assert.strictEqual(buffer.readUInt16LE(34), 16);

    // Check 'data' sub-chunk
    assert.strictEqual(buffer.toString('utf8', 36, 40), 'data');
    // Subchunk2Size
    assert.strictEqual(buffer.readUInt32LE(40), pcm16Data.length * bytesPerSample);

    // Check data values
    assert.strictEqual(buffer.readInt16LE(44), 100);
    assert.strictEqual(buffer.readInt16LE(46), -200);
    assert.strictEqual(buffer.readInt16LE(48), 300);
  });

  await t.test('creates correct WAV header for custom sample rate', () => {
    const pcm16Data = new Int16Array([500, -500]);
    const customSampleRate = 48000;

    const buffer = pcmToWav(pcm16Data, customSampleRate);

    // Check total buffer length
    assert.strictEqual(buffer.length, 44 + pcm16Data.length * 2);

    // Check 'RIFF' chunk descriptor
    assert.strictEqual(buffer.toString('utf8', 0, 4), 'RIFF');

    // SampleRate should be custom
    assert.strictEqual(buffer.readUInt32LE(24), customSampleRate);

    // ByteRate should be updated based on custom sample rate
    assert.strictEqual(buffer.readUInt32LE(28), customSampleRate * 1 * 2);

    // Check data values
    assert.strictEqual(buffer.readInt16LE(44), 500);
    assert.strictEqual(buffer.readInt16LE(46), -500);
  });

  await t.test('handles empty PCM data', () => {
    const pcm16Data = new Int16Array([]);
    const buffer = pcmToWav(pcm16Data);

    // Check total buffer length is just header length
    assert.strictEqual(buffer.length, 44);

    // Chunk size should just be 36
    assert.strictEqual(buffer.readUInt32LE(4), 36);

    // Subchunk2Size should be 0
    assert.strictEqual(buffer.readUInt32LE(40), 0);
  });
});
