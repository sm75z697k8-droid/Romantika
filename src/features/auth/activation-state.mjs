// Classify URL syntax only; never assert email verification here.
export function initialActivation(hash) {
 if (!hash) return {stage:'missing',proof:''};
 if (!/^#activation=[-A-Za-z0-9_]{32,256}$/.test(hash)) return {stage:'invalid',proof:''};
 return {stage:'verify',proof:hash.slice(12)};
}
