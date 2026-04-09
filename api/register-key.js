/**
 * ================================
 * VERCEL EDGE FUNCTION: Registrar Chave API (Encriptada)
 * ================================
 */

import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import CryptoHelper from './crypto.js';

let app;
if (!app) {
    app = initializeApp({
        credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT))
    });
}
const db = getFirestore(app);

export default async function handler(req, res) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    if (req.method === 'OPTIONS') return res.status(200).end();
    if (req.method !== 'POST') return res.status(405).json({ error: 'Método não permitido' });

    try {
        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(401).json({ error: 'Token de autenticação ausente ou inválido' });
        }

        const idToken = authHeader.split('Bearer ')[1];

        let decodedToken;
        try {
            decodedToken = await getAuth(app).verifyIdToken(idToken);
        } catch (error) {
            return res.status(401).json({ error: 'Token inválido', details: error.message });
        }

        const { userId, apiKey } = req.body;
        if (!userId || !apiKey) return res.status(400).json({ error: 'userId e apiKey são obrigatórios' });

        const { projectId } = req.body;
        if (!projectId) return res.status(400).json({ error: 'projectId é obrigatório' });

        const encryptedKey = await CryptoHelper.encrypt(apiKey);

        await db.collection(`artifacts/${projectId}/public/data/profiles_v2`).doc(userId).update({
            apiKey: encryptedKey
        });

        return res.status(200).json({ success: true });
    } catch (error) {
        return res.status(500).json({ error: 'Erro interno', details: error.message });
    }
}
