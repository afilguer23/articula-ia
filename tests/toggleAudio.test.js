import test from 'node:test';
import assert from 'node:assert';
import fs from 'fs';
import { JSDOM } from 'jsdom';

test('toggleAudio function', async (t) => {
    const scriptContent = fs.readFileSync('app.js', 'utf8');

    const dom = new JSDOM(`<!DOCTYPE html><html><body>
        <div id="loadingScreen" style="opacity: 1; display: block;"></div>
        <button id="micButton"></button>
        <div id="micStatus"></div>
        <div id="resultArea"></div>
        <div id="targetDisplay"></div>
        <button id="btnGen"></button>
        <button id="btnTargetPlay"></button>
        <button id="btnTipPlay"></button>
        <select id="tMode"></select>
        <input id="tAge" value="5" />
        <select id="tVoice"></select>
        <input id="tFree" />
        <input id="tQty" />
        <input id="tPho" />
        <div id="divFreeText"></div>
        <div id="divPho"></div>
        <div id="sidebar"></div>
        <div id="usersList"></div>
        <div id="rankingList"></div>
        <div id="chatWidget" class=""></div>
        <div id="chatHeader"></div>
        <div id="chatBadge"></div>
        <div id="contactsContainer"></div>
        <div id="roomName"></div>
        <div id="roomAvatar"></div>
        <div id="roomEmpty"></div>
        <div id="roomHeader"></div>
        <div id="msgList"></div>
        <div id="roomInput"></div>
        <input id="msgIn" />
        <button id="msgSend"></button>
        <button id="btnSaveReg"></button>
        <button id="btnSaveSelf"></button>
        <button id="btnSaveAdm"></button>
        <button id="adOk"></button>
        <input id="rName" />
        <input id="rEmail" />
        <input id="rAge" />
        <input id="rPin" />
        <input id="rKey" />
        <input id="uEName" />
        <input id="uEAge" />
        <input id="uEPin" />
        <input id="uEKey" />
        <input id="admEName" />
        <input id="admEAge" />
        <input id="admEPin" />
        <input id="admEKey" />
        <input id="adE" />
        <input id="adP" />
        <div id="modalReg"></div>
        <div id="modalEdit"></div>
        <div id="modalEditAdm"></div>
        <div id="modalAdm"></div>
        <div id="viewEmpty"></div>
        <div id="viewDashboard"></div>
        <div id="viewTutor"></div>
        <div id="viewProgress"></div>
        <div id="historyChartContainer"></div>

        <script>
            // We intercept Audio constructor to test interactions
            class MockAudio {
                constructor(url) {
                    this.url = url;
                    this.paused = true;
                    this.onended = null;

                    // Allow tests to access instances
                    window.__mockAudioInstances = window.__mockAudioInstances || [];
                    window.__mockAudioInstances.push(this);
                }
                play() {
                    this.paused = false;
                    return new Promise((resolve, reject) => {
                        if (this.url === 'broken.mp3') {
                            reject(new Error('play failed'));
                        } else {
                            resolve();
                        }
                    });
                }
                pause() {
                    this.paused = true;
                }
            }
            window.Audio = MockAudio;

            window.__warned = false;
            window.__errorLogged = false;
            window.console.warn = () => { window.__warned = true; };
            window.console.error = () => { window.__errorLogged = true; };

            window.firebase = {
                initializeApp: () => {},
                firestore: () => ({
                    collection: () => ({
                        orderBy: () => ({
                            onSnapshot: () => {}
                        })
                    })
                }),
                auth: () => ({
                    signInAnonymously: async () => {}
                })
            };
            window.firebase.firestore.FieldValue = { serverTimestamp: () => Date.now() };

            window.lucide = { createIcons: () => {} };
            window.alert = () => {};
        </script>
    </body></html>`, { runScripts: "dangerously" });

    const window = dom.window;

    // Load app.js code but expose internal state to window for testing
    const modifiedScript = scriptContent + `
        window.getAudioState = () => ({ currentAudio, currentAudioUrl });
        window.triggerToggleAudio = toggleAudio;
    `;

    const scriptElement = window.document.createElement('script');
    scriptElement.textContent = modifiedScript;
    window.document.body.appendChild(scriptElement);

    // Wait for async code in startApp to finish
    await new Promise(resolve => setTimeout(resolve, 100));

    const toggleAudio = window.triggerToggleAudio;
    const getAudioState = window.getAudioState;

    await t.test('warns when url is not provided', () => {
        window.__warned = false;
        toggleAudio();
        assert.ok(window.__warned);
    });

    await t.test('plays audio when no audio is playing', async () => {
        toggleAudio('test.mp3');
        const state = getAudioState();
        assert.ok(state.currentAudio);
        assert.equal(state.currentAudioUrl, 'test.mp3');
        assert.equal(state.currentAudio.paused, false);
    });

    await t.test('pauses audio when the same url is provided and is currently playing', () => {
        // Clear previous test state
        toggleAudio('test2.mp3'); // starts playing
        const audioInstance = getAudioState().currentAudio;
        toggleAudio('test2.mp3'); // should pause
        const state = getAudioState();
        assert.ok(audioInstance.paused, 'Audio instance should have been paused');
        assert.equal(state.currentAudio, null);
        assert.equal(state.currentAudioUrl, null);
    });

    await t.test('pauses and replaces audio when a different url is provided', () => {
        toggleAudio('test3.mp3'); // starts playing
        const firstAudio = getAudioState().currentAudio;
        toggleAudio('test4.mp3'); // replaces and starts playing new one
        const state = getAudioState();

        assert.ok(firstAudio.paused); // original should be paused
        assert.equal(state.currentAudioUrl, 'test4.mp3');
        assert.equal(state.currentAudio.paused, false);
    });

    await t.test('clears currentAudio on onended callback', () => {
        toggleAudio('test5.mp3');
        let state = getAudioState();
        assert.ok(state.currentAudio);

        // Trigger onended
        state.currentAudio.onended();

        state = getAudioState();
        assert.equal(state.currentAudio, null);
        assert.equal(state.currentAudioUrl, null);
    });

    await t.test('handles play error gracefully', async () => {
        window.__errorLogged = false;
        toggleAudio('broken.mp3');

        // Let promises resolve
        await new Promise(resolve => setImmediate(resolve));

        assert.ok(window.__errorLogged);
        const state = getAudioState();
        assert.equal(state.currentAudio, null);
        assert.equal(state.currentAudioUrl, null);
    });
});
