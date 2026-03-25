/**
 * ====================================
 * MÓDULO DE CRIPTOGRAFIA CLIENT-SIDE
 * ====================================
 * Usa AES-256-GCM com Web Crypto API
 */

const CryptoHelper = {
    /**
     * Gera uma chave de criptografia a partir de uma senha (derivada do email do usuário)
     */
    async deriveKey(password, salt) {
        const encoder = new TextEncoder();
        const passwordBuffer = encoder.encode(password);
        
        // Importar senha como chave
        const baseKey = await crypto.subtle.importKey(
            'raw',
            passwordBuffer,
            'PBKDF2',
            false,
            ['deriveBits', 'deriveKey']
        );
        
        const saltBuffer = salt || encoder.encode('articula-ia-salt-v1'); // Backward compatibility para v1

        // Derivar chave AES-256-GCM
        const key = await crypto.subtle.deriveKey(
            {
                name: 'PBKDF2',
                salt: saltBuffer,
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
    async encrypt(plaintext, userEmail) {
        const encoder = new TextEncoder();
        const data = encoder.encode(plaintext);
        
        // Gerar Salt aleatório (16 bytes)
        const salt = crypto.getRandomValues(new Uint8Array(16));

        // Gerar chave a partir do email do usuário e do novo salt
        const key = await this.deriveKey(userEmail, salt);
        
        // Gerar IV (Initialization Vector) aleatório
        const iv = crypto.getRandomValues(new Uint8Array(12));
        
        // Criptografar
        const ciphertext = await crypto.subtle.encrypt(
            { name: 'AES-GCM', iv },
            key,
            data
        );
        
        // Combinar Salt + IV + ciphertext em Base64
        const combined = new Uint8Array(salt.length + iv.length + ciphertext.byteLength);
        combined.set(salt, 0);
        combined.set(iv, salt.length);
        combined.set(new Uint8Array(ciphertext), salt.length + iv.length);
        
        return "v2:" + btoa(String.fromCharCode(...combined));
    },
    
    /**
     * Descriptografa um texto
     */
    async decrypt(encryptedText, userEmail) {
        try {
            let combined, iv, ciphertext, key;
            
            if (encryptedText.startsWith('v2:')) {
                // Formato v2 (com salt dinâmico)
                const base64Str = encryptedText.substring(3);
                combined = Uint8Array.from(atob(base64Str), c => c.charCodeAt(0));

                // Extrair Salt, IV e ciphertext
                const salt = combined.slice(0, 16);
                iv = combined.slice(16, 28);
                ciphertext = combined.slice(28);

                // Gerar chave com o salt extraído
                key = await this.deriveKey(userEmail, salt);
            } else {
                // Formato v1 (salt fixo)
                combined = Uint8Array.from(atob(encryptedText), c => c.charCodeAt(0));

                // Extrair IV e ciphertext
                iv = combined.slice(0, 12);
                ciphertext = combined.slice(12);

                // Gerar chave com salt fixo (compatibilidade)
                key = await this.deriveKey(userEmail);
            }
            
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
     * Verifica se um texto está criptografado (formato Base64 ou prefixo v2)
     */
    isEncrypted(text) {
        if (!text || typeof text !== 'string') return false;
        
        if (text.startsWith('v2:')) {
            try {
                const base64Str = text.substring(3);
                const decoded = atob(base64Str);
                return decoded.length > 28; // Mínimo: Salt (16 bytes) + IV (12 bytes) + dados
            } catch {
                return false;
            }
        }

        // Verificar se é Base64 válido (v1)
        try {
            const decoded = atob(text);
            return decoded.length > 12; // Mínimo: IV (12 bytes) + dados
        } catch {
            return false;
        }
    }
};

// Exportar para uso global
if (typeof module !== 'undefined' && module.exports) {
    module.exports = CryptoHelper;
}
