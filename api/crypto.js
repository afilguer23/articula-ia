/**
 * ====================================
 * MÓDULO DE CRIPTOGRAFIA SERVER-SIDE
 * ====================================
 * Usa AES-256-GCM com Web Crypto API via Node.js
 */

import { webcrypto as crypto } from 'node:crypto';

// Use a secure server-side master key from environment variables
// Fallback to a hardcoded key ONLY for development if env var is missing
const SERVER_MASTER_KEY = process.env.CRYPTO_MASTER_KEY || 'articula-ia-secure-master-key-v1';

const CryptoHelper = {
    /**
     * Gera uma chave de criptografia a partir da chave mestre do servidor
     */
    async deriveKey() {
        const encoder = new TextEncoder();
        const passwordBuffer = encoder.encode(SERVER_MASTER_KEY);
        
        // Importar senha como chave
        const baseKey = await crypto.subtle.importKey(
            'raw',
            passwordBuffer,
            'PBKDF2',
            false,
            ['deriveBits', 'deriveKey']
        );
        
        // Derivar chave AES-256-GCM
        const key = await crypto.subtle.deriveKey(
            {
                name: 'PBKDF2',
                salt: encoder.encode('articula-ia-salt-v2'), // Salt fixo server-side
                iterations: 100000,
                hash: 'SHA-256'
            },
            baseKey,
            { name: 'AES-GCM', length: 256 },
            false,
            ['encrypt', 'decrypt']
        );
        
        return key;
    },
    
    /**
     * Criptografa um texto (chave API)
     */
    async encrypt(plaintext) {
        if (!plaintext) return plaintext;
        const encoder = new TextEncoder();
        const data = encoder.encode(plaintext);
        
        // Gerar chave a partir da chave mestre
        const key = await this.deriveKey();
        
        // Gerar IV (Initialization Vector) aleatório
        const iv = crypto.getRandomValues(new Uint8Array(12));
        
        // Criptografar
        const ciphertext = await crypto.subtle.encrypt(
            { name: 'AES-GCM', iv },
            key,
            data
        );
        
        // Combinar IV + ciphertext em Base64
        const combined = new Uint8Array(iv.length + ciphertext.byteLength);
        combined.set(iv, 0);
        combined.set(new Uint8Array(ciphertext), iv.length);
        
        // Add a prefix to clearly identify encrypted strings and prevent false positives
        return 'ENC:' + btoa(String.fromCharCode(...combined));
    },
    
    /**
     * Descriptografa um texto
     */
    async decrypt(encryptedString) {
        try {
            // Remove the 'ENC:' prefix
            const encryptedBase64 = encryptedString.replace('ENC:', '');
            // Converter Base64 para Uint8Array
            const combined = Uint8Array.from(atob(encryptedBase64), c => c.charCodeAt(0));
            
            // Extrair IV e ciphertext
            const iv = combined.slice(0, 12);
            const ciphertext = combined.slice(12);
            
            // Gerar chave a partir da chave mestre
            const key = await this.deriveKey();
            
            // Descriptografar
            const plaintext = await crypto.subtle.decrypt(
                { name: 'AES-GCM', iv },
                key,
                ciphertext
            );
            
            // Converter para string
            const decoder = new TextDecoder();
            return decoder.decode(plaintext);
        } catch (e) {
            console.error('Erro ao descriptografar:', e);
            throw new Error('Falha na descriptografia. Chave pode estar corrompida.');
        }
    },
    
    /**
     * Verifica se um texto está criptografado (baseado no prefixo)
     */
    isEncrypted(text) {
        if (!text || typeof text !== 'string') return false;
        return text.startsWith('ENC:');
    }
};

export default CryptoHelper;
