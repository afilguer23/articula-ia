import test from 'node:test';
import assert from 'node:assert';
import fs from 'fs';
import vm from 'vm';

test('toggleAudio handles play() promise rejection', async () => {
    const code = fs.readFileSync('./app.js', 'utf8');

    let audioPlayCalled = false;
    let audioInstantiated = false;

    class MockAudio {
        constructor(url) {
            audioInstantiated = true;
            this.url = url;
            this.paused = true;
        }

        play() {
            audioPlayCalled = true;
            this.paused = false;
            return Promise.reject(new Error('Mocked play error'));
        }

        pause() {
            this.paused = true;
        }
    }

    const sandbox = {
        document: {
            getElementById: () => ({
                addEventListener: () => {},
                classList: { toggle: () => {}, add: () => {}, remove: () => {}, contains: () => false },
                style: {},
                appendChild: () => {},
                innerText: '',
                innerHTML: '',
            }),
            createElement: () => ({
                className: '',
                innerHTML: '',
                appendChild: () => {},
            }),
            body: {
                classList: { toggle: () => {} }
            },
            querySelectorAll: () => [],
            addEventListener: () => {},
        },
        window: {
            innerWidth: 1024,
            addEventListener: () => {},
            removeEventListener: () => {},
            atob: (s) => Buffer.from(s, 'base64').toString('binary'),
        },
        navigator: {
            mediaDevices: {
                getUserMedia: async () => ({})
            }
        },
        console: {
            log: () => {},
            warn: () => {},
            error: () => {}, // mock to ignore the expected console.error during the test
        },
        Audio: MockAudio,
        URL: {
            createObjectURL: () => 'blob:url'
        },
        Blob: class {},
        Uint8Array: Uint8Array,
        ArrayBuffer: ArrayBuffer,
        DataView: DataView,
        FileReader: class {
            readAsDataURL() {}
        },
        MediaRecorder: class {
            start() {}
            stop() {}
        },
        alert: () => {},
        lucide: {
            createIcons: () => {}
        },
        firebase: {
            initializeApp: () => {},
            firestore: () => ({
                collection: () => ({
                    orderBy: () => ({
                        onSnapshot: () => {},
                        limit: () => ({
                            get: async () => ({ forEach: () => {} }),
                            onSnapshot: () => {},
                        })
                    }),
                    where: () => ({
                        orderBy: () => ({
                            limit: () => ({
                                get: async () => ({ forEach: () => {} }),
                                onSnapshot: () => {},
                            })
                        })
                    }),
                    doc: () => ({
                        set: async () => {},
                        update: async () => {},
                        delete: async () => {},
                        get: async () => ({ exists: false }),
                    }),
                    add: async () => {},
                })
            }),
            auth: () => ({
                signInAnonymously: async () => {},
                signInWithEmailAndPassword: async () => {},
            }),
        },
        setTimeout: setTimeout,
        clearTimeout: clearTimeout,
        fetch: async () => ({ json: async () => ({ success: true }) }),
        route: () => {}, // Mock window.route/route function
    };

    sandbox.firebase.firestore.FieldValue = { serverTimestamp: () => {} };

    // Modify the code so we can capture let currentAudio and currentAudioUrl which are top level file-scoped
    // Also, define callToggleAudio and getAudioState globally in the script.
    const modifiedCode = code + `
        // Create global accessor functions to interact with the file-scoped let variables
        globalThis.getAudioState = () => ({
            currentAudio: currentAudio,
            currentAudioUrl: currentAudioUrl
        });
        globalThis.callToggleAudio = (url) => toggleAudio(url);
    `;

    vm.createContext(sandbox);

    // Execute app.js in the sandbox
    try {
        vm.runInContext(modifiedCode, sandbox);
    } catch (e) {
        console.error("Error running app.js in sandbox:", e);
    }

    // Ensure functions were bound properly to sandbox
    assert.strictEqual(typeof sandbox.callToggleAudio, 'function');

    // Call toggleAudio via the global bridge
    sandbox.callToggleAudio('http://example.com/audio.mp3');

    // Verify audio was instantiated and play() called
    assert.strictEqual(audioInstantiated, true, 'Audio object was not instantiated');
    assert.strictEqual(audioPlayCalled, true, 'play() was not called on the Audio object');

    // toggleAudio executes asynchronously due to .catch() from Promise.reject, wait a bit
    await new Promise(resolve => setTimeout(resolve, 50));

    const state = sandbox.getAudioState();

    // Verify that currentAudio and currentAudioUrl were reset to null
    assert.strictEqual(state.currentAudio, null, 'currentAudio should be reset to null after play rejection');
    assert.strictEqual(state.currentAudioUrl, null, 'currentAudioUrl should be reset to null after play rejection');
});
