// Rig-side entry for the alive -> native MHR target. The pure mapping lives in
// the kernel standards module so providers can consume it without escaping
// the kernel import boundary.
export * from '../kernel/standards/alive-mhr.js';
