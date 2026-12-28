// Shared by the local service and browser. A portable ZIP stores raw media,
// whereas legacy JSON expands images and sounds into base64 strings.
export const planLimit = 6 * 1024 * 1024;
export const inlineLimit = 60 * 1024 * 1024;
export const archiveLimit = 96 * 1024 * 1024;
export const mediaLimit = 256 * 1024 * 1024;
export const portableLimit = 384 * 1024 * 1024;
