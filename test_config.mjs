import handler from './api/config.js';

const mockReq = { method: 'GET' };
const headers = {};
let jsonResult = null;
let statusResult = null;

const mockRes = {
  setHeader: (k, v) => { headers[k] = v; },
  status: (s) => {
    statusResult = s;
    return {
      json: (j) => { jsonResult = j; },
      end: () => {}
    };
  }
};

process.env.FIREBASE_API_KEY = 'test_api_key';
process.env.FIREBASE_PROJECT_ID = 'test_project_id';

handler(mockReq, mockRes);

if (statusResult === 200 && jsonResult.apiKey === 'test_api_key' && jsonResult.projectId === 'test_project_id') {
  console.log('✅ handler works');
} else {
  console.log('❌ handler failed', { statusResult, jsonResult });
  process.exit(1);
}
